// Danh sách proxy dùng chung: lưu SQLite, mật khẩu mã hóa bằng kho. CHỈ CLAUDE sửa file này.
// Giao diện chỉ nhận cờ hasPassword, và mật khẩu khi người dùng bấm nút mắt; main đọc để đăng nhập
// proxy, kiểm tra và xuất file (phải nhập PIN).
import { randomUUID } from 'node:crypto'
import type { DatabaseSync } from 'node:sqlite'
import { NotFoundError } from '../shared/ipc-contract'
import {
  parseProxyLine,
  proxyKey,
  redactProxyLine,
  redactRawLine,
  splitProxyLines,
  type ParsedProxy,
} from '../shared/proxies'
import type {
  ProxyCheckResult,
  ProxyImportDecisions,
  ProxyImportPreview,
  ProxyImportResult,
  ProxyImportRow,
  ProxyInput,
  ProxyProtocol,
  ProxyServer,
} from '../shared/types'
import { ValidationError } from '../shared/validation'
import type { Vault } from './vault'

/** Gắn bản mã mật khẩu với đúng proxy (id không bao giờ cấp lại). */
export const proxyAad = (id: number): string => `proxy:${id}:password`

/** Lượt nhập chờ người dùng quyết định dòng trùng: giữ 10 phút. */
export const IMPORT_TTL_MS = 10 * 60_000

/** Proxy kèm mật khẩu chữ thường: chỉ dùng trong main. */
export interface ProxyWithSecret {
  id: number
  name: string
  protocol: ProxyProtocol
  host: string
  port: number
  username: string
  password: string
}

const COLUMNS = `p.id, p.name, p.protocol, p.host, p.port, p.username, p.password_enc IS NOT NULL AS has_password,
  p.notes, p.status, p.exit_ip, p.latency_ms, p.checked_at, p.updated_at, p.expires_on,
  (SELECT COUNT(*) FROM accounts a WHERE a.proxy_id = p.id AND a.deleted_at IS NULL) AS account_count`

function mapProxy(row: Record<string, unknown>): ProxyServer {
  const status = row.status === 'ok' || row.status === 'bad' ? row.status : 'unknown'
  return {
    id: Number(row.id),
    name: String(row.name),
    protocol: row.protocol as ProxyProtocol,
    host: String(row.host),
    port: Number(row.port),
    username: typeof row.username === 'string' ? row.username : '',
    hasPassword: Number(row.has_password) === 1,
    notes: typeof row.notes === 'string' ? row.notes : '',
    status,
    exitIp: (row.exit_ip as string | null) ?? null,
    latencyMs: row.latency_ms === null ? null : Number(row.latency_ms),
    checkedAt: (row.checked_at as string | null) ?? null,
    expiresOn: (row.expires_on as string | null) ?? null,
    accountCount: Number(row.account_count ?? 0),
    updatedAt: String(row.updated_at),
  }
}

interface PendingImport {
  expiresAt: number
  rows: Array<{
    line: number
    proxy: ParsedProxy | null
    existingId: number | null
    dupOfLine: number | null
  }>
}

export class ProxyStore {
  private readonly imports = new Map<string, PendingImport>()

  constructor(
    private readonly db: DatabaseSync,
    private readonly vault: Pick<Vault, 'encrypt' | 'decrypt'>,
    private readonly now: () => number = Date.now,
  ) {}

  list(): ProxyServer[] {
    return this.db
      .prepare(`SELECT ${COLUMNS} FROM proxies p ORDER BY p.id`)
      .all()
      .map((r) => mapProxy(r))
  }

  get(id: number): ProxyServer {
    const row = this.db.prepare(`SELECT ${COLUMNS} FROM proxies p WHERE p.id = ?`).get(id)
    if (!row) throw new NotFoundError(`proxy ${id} not found`)
    return mapProxy(row)
  }

  private findIdByKey(p: {
    protocol: ProxyProtocol
    host: string
    port: number
    username: string
  }) {
    const row = this.db
      .prepare(
        'SELECT id FROM proxies WHERE protocol = ? AND host = ? AND port = ? AND username = ?',
      )
      .get(p.protocol, p.host, p.port, p.username)
    return row ? Number(row.id) : null
  }

  private stamp(): string {
    return new Date(this.now()).toISOString()
  }

  /** Ném ValidationError nếu đã có proxy cùng giao thức, host, cổng, tên đăng nhập. */
  create(input: ProxyInput): ProxyServer {
    if (this.findIdByKey(input) !== null)
      throw new ValidationError('host', 'a proxy with the same address and username already exists')
    const result = this.db
      .prepare(
        `INSERT INTO proxies (name, protocol, host, port, username, notes, expires_on, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.name,
        input.protocol,
        input.host,
        input.port,
        input.username,
        input.notes,
        input.expiresOn ?? null,
        this.stamp(),
      )
    const id = Number(result.lastInsertRowid)
    if (input.password) this.setPassword(id, input.password)
    return this.get(id)
  }

  /** Đổi địa chỉ hoặc tên đăng nhập thì xóa kết quả kiểm tra cũ. */
  update(id: number, input: ProxyInput): ProxyServer {
    const before = this.get(id)
    const other = this.findIdByKey(input)
    if (other !== null && other !== id)
      throw new ValidationError('host', 'a proxy with the same address and username already exists')
    const moved =
      before.protocol !== input.protocol ||
      before.host !== input.host ||
      before.port !== input.port ||
      before.username !== input.username
    this.db
      .prepare(
        `UPDATE proxies SET name = ?, protocol = ?, host = ?, port = ?, username = ?, notes = ?,
         expires_on = ?, updated_at = ?${moved ? ", status = 'unknown', exit_ip = NULL, latency_ms = NULL, checked_at = NULL" : ''}
         WHERE id = ?`,
      )
      .run(
        input.name,
        input.protocol,
        input.host,
        input.port,
        input.username,
        input.notes,
        input.expiresOn === undefined ? before.expiresOn : input.expiresOn,
        this.stamp(),
        id,
      )
    if (input.password !== undefined) this.setPassword(id, input.password)
    return this.get(id)
  }

  private setPassword(id: number, password: string | null): void {
    const blob = password ? this.vault.encrypt(password, proxyAad(id)) : null
    this.db.prepare('UPDATE proxies SET password_enc = ? WHERE id = ?').run(blob, id)
  }

  /** Id các tài khoản (chưa xóa) đang dùng proxy. */
  accountIds(id: number): number[] {
    return this.db
      .prepare('SELECT id FROM accounts WHERE proxy_id = ? AND deleted_at IS NULL ORDER BY id')
      .all(id)
      .map((r) => Number(r.id))
  }

  /** Xóa proxy; tài khoản đang dùng (kể cả trong Thùng rác) về "không dùng proxy". Trả id tài khoản bị đổi. */
  remove(ids: number[]): number[] {
    const changed: number[] = []
    this.db.exec('BEGIN')
    try {
      for (const id of ids) {
        changed.push(...this.accountIds(id))
        this.db.prepare('UPDATE accounts SET proxy_id = NULL WHERE proxy_id = ?').run(id)
        this.db.prepare('DELETE FROM proxies WHERE id = ?').run(id)
      }
      this.db.exec('COMMIT')
    } catch (err) {
      this.db.exec('ROLLBACK')
      throw err
    }
    return changed
  }

  /** Proxy kèm mật khẩu (main dùng để đăng nhập proxy). Ném LockedError nếu kho đang khóa. */
  withSecret(id: number): ProxyWithSecret | null {
    const row = this.db
      .prepare(
        'SELECT id, name, protocol, host, port, username, password_enc FROM proxies WHERE id = ?',
      )
      .get(id)
    if (!row) return null
    const blob = row.password_enc
    return {
      id: Number(row.id),
      name: String(row.name),
      protocol: row.protocol as ProxyProtocol,
      host: String(row.host),
      port: Number(row.port),
      username: typeof row.username === 'string' ? row.username : '',
      password: typeof blob === 'string' ? this.vault.decrypt(blob, proxyAad(Number(row.id))) : '',
    }
  }

  /** Proxy (cấu hình, không mật khẩu) của tài khoản; null nếu không dùng. */
  forAccount(accountId: number): ProxyServer | null {
    const row = this.db.prepare('SELECT proxy_id FROM accounts WHERE id = ?').get(accountId)
    const proxyId = row?.proxy_id
    if (proxyId === null || proxyId === undefined) return null
    try {
      return this.get(Number(proxyId))
    } catch {
      return null
    }
  }

  recordCheck(id: number, result: ProxyCheckResult): ProxyServer {
    this.db
      .prepare(
        'UPDATE proxies SET status = ?, exit_ip = ?, latency_ms = ?, checked_at = ? WHERE id = ?',
      )
      .run(result.ok ? 'ok' : 'bad', result.exitIp, result.latencyMs, this.stamp(), id)
    return this.get(id)
  }

  /** Tab của tài khoản không kết nối được proxy: đánh dấu proxy lỗi (không đổi IP, độ trễ cũ). */
  markBad(id: number): void {
    this.db
      .prepare("UPDATE proxies SET status = 'bad', checked_at = ? WHERE id = ?")
      .run(this.stamp(), id)
  }

  /** Mọi proxy dạng dòng để xuất file (có mật khẩu). */
  exportAll(): ParsedProxy[] {
    return this.list().map((p) => {
      const s = this.withSecret(p.id)!
      return {
        name: p.name,
        protocol: p.protocol,
        host: p.host,
        port: p.port,
        username: p.username,
        password: s.password,
      }
    })
  }

  private sweepImports(): void {
    const now = this.now()
    for (const [token, pending] of this.imports)
      if (pending.expiresAt <= now) this.imports.delete(token)
  }

  /**
   * Đọc chữ dán/file, chưa ghi gì. Dòng trùng proxy đã có, hoặc trùng dòng trước trong cùng lượt,
   * thì `duplicate`; giao diện hỏi ghi đè rồi gọi `commitImport`.
   */
  previewImport(text: string): ProxyImportPreview {
    this.sweepImports()
    const lines = splitProxyLines(text)
    const pending: PendingImport = { expiresAt: this.now() + IMPORT_TTL_MS, rows: [] }
    const rows: ProxyImportRow[] = []
    const seen = new Map<string, number>()
    for (const { line, text: raw } of lines) {
      const parsed = parseProxyLine(raw)
      if (!parsed.ok) {
        rows.push({ line, text: redactRawLine(raw), status: 'invalid', error: parsed.error })
        pending.rows.push({ line, proxy: null, existingId: null, dupOfLine: null })
        continue
      }
      const p = parsed.proxy
      const key = proxyKey(p)
      const existingId = this.findIdByKey(p)
      const dupOfLine = seen.get(key) ?? null
      const incoming = {
        name: p.name,
        protocol: p.protocol,
        host: p.host,
        port: p.port,
        username: p.username,
      }
      const row: ProxyImportRow = {
        line,
        text: redactProxyLine(p),
        status: existingId !== null || dupOfLine !== null ? 'duplicate' : 'new',
        incoming,
      }
      if (existingId !== null) row.existing = { id: existingId, name: this.get(existingId).name }
      else if (dupOfLine !== null) {
        const first = pending.rows.find((r) => r.line === dupOfLine)!.proxy!
        row.existing = { id: null, name: first.name }
      }
      seen.set(key, line)
      rows.push(row)
      pending.rows.push({ line, proxy: p, existingId, dupOfLine })
    }
    const token = randomUUID()
    this.imports.set(token, pending)
    return { token, rows }
  }

  /** Ghi lượt nhập. Dòng trùng: `overwrite` thì ghi đè tên, mật khẩu; không có hoặc `skip` thì bỏ qua. */
  commitImport(
    token: string,
    decisions: ProxyImportDecisions,
    onOverwrite?: (id: number) => void,
  ): ProxyImportResult {
    this.sweepImports()
    const pending = this.imports.get(token)
    if (!pending) throw new NotFoundError('import expired')
    this.imports.delete(token)
    const result: ProxyImportResult = { added: 0, overwritten: 0, skipped: 0, invalid: 0 }
    this.db.exec('BEGIN')
    try {
      for (const row of pending.rows) {
        const p = row.proxy
        if (!p) {
          result.invalid++
          continue
        }
        const duplicate = row.existingId !== null || row.dupOfLine !== null
        if (duplicate && decisions[row.line] !== 'overwrite') {
          result.skipped++
          continue
        }
        // Dòng trùng dòng trước trong lượt: dòng trước đã được thêm (hoặc ghi đè) rồi.
        const targetId = this.findIdByKey(p)
        if (targetId === null) {
          this.create({ ...p, notes: '', password: p.password || null })
          result.added++
        } else {
          this.db
            .prepare('UPDATE proxies SET name = ?, updated_at = ? WHERE id = ?')
            .run(p.name, this.stamp(), targetId)
          this.setPassword(targetId, p.password || null)
          onOverwrite?.(targetId)
          result.overwritten++
        }
      }
      this.db.exec('COMMIT')
    } catch (err) {
      this.db.exec('ROLLBACK')
      throw err
    }
    return result
  }
}
