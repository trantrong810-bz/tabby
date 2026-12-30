// Nhập tài khoản từ CSV / bảng dán từ Excel (docs/plans/nhap-tai-khoan.md). CHỈ CLAUDE sửa file này:
// giữ mật khẩu chữ thường của phiên nhập trong bộ nhớ main tới khi hộp nhập đóng. Giao diện chỉ
// nhận bản xem trước (không mật khẩu); giá trị cookie chỉ gửi khi mở hộp xem cookie của một dòng.
// Không ghi log giá trị cookie hay mật khẩu. MCP không có tool nào ở đây.
import {
  buildErrorRowsTsv,
  buildImportSampleCsv,
  clearDuplicate,
  duplicateKeys,
  markDuplicates,
  parseImportRows,
  replaceRowCookies,
  toPreviewRow,
  type ExistingAccountSignals,
  type ParsedImportRow,
} from '../shared/account-import'
import { cookieId, formatCookies, MAX_IMPORT_COOKIES } from '../shared/cookies'
import { NotFoundError } from '../shared/ipc-contract'
import { ValidationError } from '../shared/validation'
import type { AccountImportController } from './ipc/types'
import type {
  Account,
  AccountImportCookie,
  AccountImportCookieEdit,
  AccountImportPreview,
  AccountImportRowResult,
  AccountType,
  CookieExportFormat,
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
  copyCookieText(text: string): Promise<void>
  /** Hộp chọn file cookie; null nếu hủy. */
  readCookieFile(): Promise<CookieRecord[] | null>
  /** Hộp lưu file, rồi `read` và ghi; null nếu hủy. */
  saveCookieFile(
    name: string,
    format: CookieExportFormat,
    read: () => Promise<{ text: string; count: number }>,
  ): Promise<number | null>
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
  /** Tín hiệu so trùng của tài khoản đã có, đọc lúc xem trước. */
  existing: ExistingAccountSignals[]
  /** Lần xóa cookie gần nhất, để hoàn tác. */
  removed: { index: number; cookies: AccountImportCookie[] } | null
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
    const existing = await existingSignals(typeIds)
    markDuplicates(rows, types, existing)
    // Một phiên một lúc: xem trước file mới thì bỏ phiên cũ.
    sessions.clear()
    const sessionId = deps.newSessionId()
    sessions.set(sessionId, {
      rows: new Map(rows.map((r) => [r.index, r])),
      done: new Map(),
      touched: now(),
      existing,
      removed: null,
    })
    return { sessionId, rows: rows.map(toPreviewRow) }
  }

  /** Dòng còn sửa được: đã nhập rồi thì cookie nằm ở tài khoản, sửa ở đây không còn tác dụng. */
  const editableRow = (s: ImportSession, index: number): ParsedImportRow => {
    const r = row(s, index)
    if (s.done.has(index)) throw new ValidationError('index', 'row is already imported')
    return r
  }

  /** Thay cookie của dòng, kiểm tra lại dòng và so trùng lại cả file. */
  const applyCookies = (
    s: ImportSession,
    r: ParsedImportRow,
    cookies: AccountImportCookie[],
  ): AccountImportCookieEdit => {
    if (cookies.length > MAX_IMPORT_COOKIES)
      throw new ValidationError('cookies', 'has too many cookies')
    replaceRowCookies(r, cookies)
    const rows = [...s.rows.values()]
    // Dòng đã nhập giữ kết quả và đứng trước: dòng sửa sau trùng với nó, không phải ngược lại.
    const done = rows.filter((x) => s.done.has(x.index))
    const rest = rows.filter((x) => !s.done.has(x.index))
    rest.forEach(clearDuplicate)
    markDuplicates([...done, ...rest], deps.listTypes(), s.existing)
    return { cookies: r.cookies, rows: rows.map(toPreviewRow) }
  }

  const nextId = (cookies: AccountImportCookie[], s: ImportSession): number =>
    Math.max(0, ...cookies.map((c) => c.id), ...(s.removed?.cookies ?? []).map((c) => c.id)) + 1

  const addCookies = (
    sessionId: string,
    index: number,
    records: CookieRecord[],
  ): AccountImportCookieEdit & { imported: number } => {
    const s = session(sessionId)
    const r = editableRow(s, index)
    // Trùng trong chính phần nhập vào: cookie sau thắng, như khi trình duyệt đặt lần lượt.
    const fresh = new Map(records.map((c) => [cookieId(c), c]))
    const kept = r.cookies.filter((c) => c.error !== undefined || !fresh.has(cookieId(c)))
    const first = nextId(r.cookies, s)
    const added = [...fresh.values()].map((c, i) => ({ ...c, id: first + i }))
    return { ...applyCookies(s, r, [...kept, ...added]), imported: added.length }
  }

  const pickCookies = (
    r: ParsedImportRow,
    ids: number[],
    format: CookieExportFormat,
  ): { text: string; count: number } => {
    const wanted = new Set(ids)
    const picked = r.cookies.filter((c) => wanted.has(c.id))
    return { text: formatCookies(picked, format), count: picked.length }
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

    saveCookie(sessionId, index, cookie, id) {
      const s = session(sessionId)
      const r = editableRow(s, index)
      if (id !== null && !r.cookies.some((c) => c.id === id))
        throw new NotFoundError(`cookie ${id}`)
      const saved: AccountImportCookie = { ...cookie, id: id ?? nextId(r.cookies, s) }
      // Trùng một cookie đúng khác của dòng: thay cookie đó, như khi trình duyệt đặt cookie.
      const others = r.cookies.filter(
        (c) => c.id === id || c.error !== undefined || cookieId(c) !== cookieId(saved),
      )
      return applyCookies(
        s,
        r,
        id === null ? [...others, saved] : others.map((c) => (c.id === id ? saved : c)),
      )
    },

    removeCookies(sessionId, index, ids) {
      const s = session(sessionId)
      const r = editableRow(s, index)
      const gone = new Set(ids)
      s.removed = { index, cookies: r.cookies.filter((c) => gone.has(c.id)) }
      return applyCookies(
        s,
        r,
        r.cookies.filter((c) => !gone.has(c.id)),
      )
    },

    undoRemoveCookies(sessionId, index) {
      const s = session(sessionId)
      const r = editableRow(s, index)
      const back = s.removed?.index === index ? s.removed.cookies : []
      s.removed = null
      const ids = new Set(back.filter((c) => c.error === undefined).map(cookieId))
      // Mã tăng dần theo thứ tự trong file: cookie về đúng chỗ cũ.
      const all = [
        ...r.cookies.filter((c) => c.error !== undefined || !ids.has(cookieId(c))),
        ...back,
      ].sort((a, b) => a.id - b.id)
      return applyCookies(s, r, all)
    },

    addCookies,

    async addCookiesFile(sessionId, index) {
      editableRow(session(sessionId), index)
      const records = await deps.readCookieFile()
      return records === null ? null : addCookies(sessionId, index, records)
    },

    async exportCookiesText(sessionId, index, ids, format) {
      const { text, count } = pickCookies(row(session(sessionId), index), ids, format)
      await deps.copyCookieText(text)
      return count
    },

    exportCookiesFile(sessionId, index, ids, format) {
      const r = row(session(sessionId), index)
      return deps.saveCookieFile(`tabby-cookies-row-${index}`, format, () =>
        Promise.resolve(pickCookies(r, ids, format)),
      )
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
          nickname: r.nickname,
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
