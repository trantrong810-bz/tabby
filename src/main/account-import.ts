// Nhập tài khoản từ CSV / bảng dán từ Excel (docs/plans/nhap-tai-khoan.md). CHỈ CLAUDE sửa file này:
// giữ mật khẩu chữ thường của phiên nhập trong bộ nhớ main tới khi hộp nhập đóng. Giao diện chỉ
// nhận bản xem trước (không mật khẩu); giá trị cookie chỉ gửi khi mở hộp xem cookie của một dòng.
// Không ghi log giá trị cookie hay mật khẩu. MCP không có tool nào ở đây.
import {
  buildErrorRowsTsv,
  buildImportSampleCsv,
  duplicateKeys,
  markDuplicates,
  parseImportRows,
  toPreviewRow,
  type ExistingAccountSignals,
  type ParsedImportRow,
} from '../shared/account-import'
import { NotFoundError } from '../shared/ipc-contract'
import type { AccountImportController } from './ipc'
import type {
  Account,
  AccountImportPreview,
  AccountImportRowResult,
  AccountType,
  CookieImportResult,
  CookieRecord,
  NewAccount,
} from '../shared/types'

/** Phiên không dùng quá chừng này thì main tự xóa (mật khẩu không nằm mãi trong bộ nhớ). */
export const IMPORT_SESSION_TTL_MS = 30 * 60 * 1000

export interface AccountImportDeps {
  listTypes(): AccountType[]
  listAccounts(): Account[]
  /** Cookie trong phiên của tài khoản (partition). */
  readCookies(uid: string): Promise<Array<{ name: string; value: string; domain: string }>>
  createAccount(input: NewAccount): Account
  /** Lưu mật khẩu mã hóa như mật khẩu nhập tay. */
  setPassword(accountId: number, password: string): void
  /** Hủy tài khoản vừa tạo khi lưu mật khẩu lỗi (chưa có cookie nào). */
  discardAccount(accountId: number): void
  importCookies(uid: string, records: CookieRecord[]): Promise<CookieImportResult>
  /** Hộp chọn file + kiểm tra cỡ; null nếu hủy. */
  readImportFile(): Promise<string | null>
  /** Hộp lưu file; false nếu hủy. */
  saveSampleFile(text: string): Promise<boolean>
  writeClipboard(text: string): Promise<void>
  language(): 'vi' | 'en'
  newSessionId(): string
  /** Dữ liệu tài khoản đổi: giao diện tải lại. */
  changed(): void
  now?(): number
}

interface ImportSession {
  rows: Map<number, ParsedImportRow>
  done: Map<number, AccountImportRowResult>
  touched: number
}

export interface AccountImporter extends AccountImportController {
  /** Xóa mọi phiên (khi khóa app). */
  discardAll(): void
}

export function createAccountImporter(deps: AccountImportDeps): AccountImporter {
  const sessions = new Map<string, ImportSession>()
  const now = (): number => (deps.now ? deps.now() : Date.now())

  const sweep = (): void => {
    for (const [id, s] of sessions)
      if (now() - s.touched > IMPORT_SESSION_TTL_MS) sessions.delete(id)
  }

  const session = (sessionId: string): ImportSession => {
    sweep()
    const s = sessions.get(sessionId)
    if (!s) throw new NotFoundError('import session expired')
    s.touched = now()
    return s
  }

  const row = (s: ImportSession, index: number): ParsedImportRow => {
    const r = s.rows.get(index)
    if (!r) throw new NotFoundError(`import row ${index}`)
    return r
  }

  /** Tín hiệu so trùng của tài khoản đã có, chỉ các loại có trong file. */
  const existingSignals = async (typeIds: Set<number>): Promise<ExistingAccountSignals[]> => {
    const accounts = deps.listAccounts().filter((a) => typeIds.has(a.typeId))
    return Promise.all(
      accounts.map(async (a) => ({
        accountId: a.id,
        typeId: a.typeId,
        username: a.username,
        cookies: await deps.readCookies(a.uid).catch(() => []),
      })),
    )
  }

  const preview = async (text: string): Promise<AccountImportPreview> => {
    const types = deps.listTypes()
    const rows = parseImportRows(text, types)
    const typeIds = new Set(
      rows.filter((r) => r.status === 'valid' && r.typeId !== null).map((r) => r.typeId!),
    )
    markDuplicates(rows, types, await existingSignals(typeIds))
    // Một phiên một lúc: xem trước file mới thì bỏ phiên cũ.
    sessions.clear()
    const sessionId = deps.newSessionId()
    sessions.set(sessionId, {
      rows: new Map(rows.map((r) => [r.index, r])),
      done: new Map(),
      touched: now(),
    })
    return { sessionId, rows: rows.map(toPreviewRow) }
  }

  return {
    previewText: (text) => preview(text),

    async previewFile() {
      const text = await deps.readImportFile()
      return text === null ? null : preview(text)
    },

    cookies(sessionId, index) {
      return row(session(sessionId), index).cookies
    },

    async importRow(sessionId, index) {
      const s = session(sessionId)
      const previous = s.done.get(index)
      if (previous) return previous
      const r = row(s, index)
      if (r.status !== 'valid' || r.typeId === null) return { ok: false, reason: 'failed' }
      const type = deps.listTypes().find((t) => t.id === r.typeId)
      if (!type) return { ok: false, reason: 'failed' }
      // Tài khoản có thể đã thêm sau lúc xem trước: so lại tên đăng nhập (rẻ, không đọc cookie).
      const userKey = duplicateKeys(type, r.username, [])[0]
      if (userKey) {
        const same = deps
          .listAccounts()
          .find((a) => a.typeId === type.id && duplicateKeys(type, a.username, [])[0] === userKey)
        if (same) {
          const result: AccountImportRowResult = {
            ok: false,
            reason: 'duplicate',
            duplicateOfAccount: same.id,
          }
          s.done.set(index, result)
          return result
        }
      }
      let account: Account
      try {
        account = deps.createAccount({
          typeId: type.id,
          label: r.label,
          username: r.username === '' ? null : r.username,
          notes: r.notes,
          tags: [],
        })
      } catch {
        return { ok: false, reason: 'failed' }
      }
      if (r.password !== '') {
        try {
          deps.setPassword(account.id, r.password)
        } catch {
          deps.discardAccount(account.id)
          deps.changed()
          return { ok: false, reason: 'failed' }
        }
      }
      let cookiesFailed = 0
      if (r.records.length > 0) {
        const res = await deps
          .importCookies(account.uid, r.records)
          .catch(() => ({ imported: 0, failed: r.records.length }))
        cookiesFailed = res.failed
      }
      // Đã lưu xong: bỏ mật khẩu khỏi bộ nhớ của phiên.
      r.password = ''
      const result: AccountImportRowResult = { ok: true, accountId: account.id, cookiesFailed }
      s.done.set(index, result)
      deps.changed()
      return result
    },

    async copyErrors(sessionId, reasons) {
      const s = session(sessionId)
      const bad = [...s.rows.values()].filter((r) => r.status === 'error')
      if (bad.length === 0) return 0
      await deps.writeClipboard(buildErrorRowsTsv(bad, reasons, deps.language()))
      return bad.length
    },

    saveSample() {
      return deps.saveSampleFile(buildImportSampleCsv(deps.listTypes(), deps.language()))
    },

    discard(sessionId) {
      sessions.delete(sessionId)
    },

    discardAll() {
      sessions.clear()
    },
  }
}
