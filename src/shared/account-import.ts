// Nhập tài khoản từ CSV hoặc bảng dán từ Excel (chủ dự án chốt 2026-12-22, docs/plans/nhap-tai-khoan.md).
// CHỈ CLAUDE sửa file này: đọc file người dùng đưa vào, có mật khẩu và giá trị cookie. Mọi hàm ở đây
// thuần (không đọc đĩa, không mạng); main gọi, giao diện không bao giờ nhận mật khẩu.
import type {
  AccountImportCookie,
  AccountImportError,
  AccountImportRow,
  AccountType,
  CookieRecord,
  CookieSameSite,
} from './types'
import {
  belongsToSite,
  cookieSiteOf,
  MAX_IMPORT_COOKIES,
  toCookieJson,
  validateCookieRecord,
} from './cookies'
import { MAX_ACCOUNT_PASSWORD, MAX_NOTES, ValidationError } from './validation'

/** Cả file / chữ dán: tối đa 20 MB, 5000 dòng dữ liệu. */
export const MAX_IMPORT_FILE_BYTES = 20 * 1024 * 1024
export const MAX_IMPORT_ROWS = 5000
/** Cột Cookies của một dòng: tối đa 2 MB (như hộp Cookie trên tab). */
export const MAX_ROW_COOKIE_CHARS = 2 * 1024 * 1024
const MAX_LABEL = 100
const MAX_USERNAME = 200
const MAX_STT = 50
const MAX_TYPE_NAME = 100

/** Thứ tự cột (đọc theo thứ tự, không theo chữ tiêu đề). Cột thứ 8 trở đi bị bỏ qua. */
export const IMPORT_COLUMN_COUNT = 7

/** Tiêu đề cột của file mẫu và "Chép dòng lỗi" (cột cuối "Lỗi" chỉ có ở dòng lỗi chép ra). */
export const IMPORT_HEADERS = {
  vi: [
    'Stt',
    'Tên gợi nhớ (không bắt buộc)',
    'Loại',
    'Tên đăng nhập',
    'Mật khẩu',
    'Ghi chú',
    'Cookies (JSON)',
  ],
  en: ['No.', 'Nickname (optional)', 'Type', 'Username', 'Password', 'Notes', 'Cookies (JSON)'],
} as const
const ERROR_HEADER = { vi: 'Lỗi', en: 'Error' } as const
const EXAMPLE_WORD = { vi: 'Ví dụ', en: 'Example' } as const

/**
 * Tên cookie phiên đăng nhập hay gặp. Hai dòng cùng loại có cùng giá trị một cookie này (thuộc tên
 * miền trang chủ loại) là hai bản chép của cùng một lần đăng nhập. Không bắt được hai lần đăng nhập
 * riêng của cùng tài khoản (việc của cookie nhận dạng hoặc tên đăng nhập).
 */
export const SESSION_COOKIE_NAMES: readonly string[] = [
  'xs', // Facebook
  'SID', // Google (Gmail, YouTube, Gemini)
  '__Secure-1PSID',
  '__Secure-3PSID',
  '__Secure-next-auth.session-token', // ChatGPT
  'sessionKey', // Claude
  'sessionid',
  'session',
  'connect.sid',
  '_session_id',
]
/** Giá trị cookie phiên ngắn hơn chừng này thì không so (tránh trùng nhầm giá trị như "1"). */
const MIN_SESSION_VALUE = 16

/** Một dòng đã đọc, giữ trong main. Có mật khẩu và cookie: không gửi nguyên sang giao diện. */
export interface ParsedImportRow extends AccountImportRow {
  password: string
  /** Bảy ô gốc (đã bỏ cột thừa), để "Chép dòng lỗi". */
  cells: string[]
  /** Cookie đúng, để nạp vào phiên tài khoản. */
  records: CookieRecord[]
  /** Mọi cookie (cả cookie sai), cho hộp xem cookie. */
  cookies: AccountImportCookie[]
}

/** Tín hiệu so trùng của một tài khoản đã có trong app (main đọc từ dữ liệu và phiên). */
export interface ExistingAccountSignals {
  accountId: number
  typeId: number
  username: string | null
  /** Cookie của phiên tài khoản (chỉ cần tên, giá trị, tên miền). */
  cookies: ReadonlyArray<{ name: string; value: string; domain: string }>
}

// ---------------------------------------------------------------------------------------------
// Đọc bảng

/** Dấu phân cách: Tab (dán từ Excel), `;` (CSV của Excel máy tiếng Việt) hoặc `,`. */
export function detectDelimiter(text: string): '\t' | ';' | ',' {
  const counts = { '\t': 0, ';': 0, ',': 0 }
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!
    if (ch === '"') quoted = !quoted
    else if (!quoted && (ch === '\n' || ch === '\r')) {
      if (counts['\t'] + counts[';'] + counts[','] > 0) break
    } else if (!quoted && (ch === '\t' || ch === ';' || ch === ',')) counts[ch]++
  }
  if (counts['\t'] > 0) return '\t'
  return counts[';'] > counts[','] ? ';' : ','
}

/**
 * Đọc CSV/TSV theo RFC 4180: ô trong ngoặc kép được chứa dấu phân cách, xuống dòng và `""` (một
 * dấu ngoặc kép). Bỏ BOM đầu file. Trả mọi dòng, kể cả dòng trống.
 */
export function parseDelimited(text: string, delimiter = detectDelimiter(text)): string[][] {
  const body = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  let i = 0
  while (i < body.length) {
    const ch = body[i]!
    if (quoted) {
      if (ch === '"') {
        if (body[i + 1] === '"') {
          cell += '"'
          i += 2
          continue
        }
        quoted = false
      } else cell += ch
      i++
      continue
    }
    if (ch === '"' && cell === '') quoted = true
    else if (ch === delimiter) {
      row.push(cell)
      cell = ''
    } else if (ch === '\r' || ch === '\n') {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
      if (ch === '\r' && body[i + 1] === '\n') i++
    } else cell += ch
    i++
  }
  if (cell !== '' || row.length > 0) {
    row.push(cell)
    rows.push(row)
  }
  return rows
}

const STT_HEADERS = new Set(['stt', 'số thứ tự', 'so thu tu', 'no.', 'no', '#', 'number'])
const TYPE_HEADERS = new Set(['loại', 'loai', 'loại tài khoản', 'type', 'account type'])

/**
 * Dòng đầu là tiêu đề khi ô Stt là chữ tiêu đề (Stt, No., #…) hoặc ô Loại là "Loại"/"Type". Không chỉ
 * dựa vào "Stt không phải số": Stt kiểu "A1" thì dòng dữ liệu đầu sẽ bị bỏ mất mà không báo.
 */
function isHeaderRow(cells: readonly string[]): boolean {
  const stt = (cells[0] ?? '').trim().toLocaleLowerCase()
  if (/^\d+$/.test(stt)) return false
  const type = (cells[2] ?? '').trim().toLocaleLowerCase()
  return (
    STT_HEADERS.has(stt) ||
    TYPE_HEADERS.has(type) ||
    IMPORT_HEADERS.vi[0].toLocaleLowerCase() === stt ||
    IMPORT_HEADERS.en[0].toLocaleLowerCase() === stt
  )
}

/**
 * Các dòng dữ liệu: bỏ dòng trống, bỏ dòng tiêu đề (`isHeaderRow`), cắt về 7 cột.
 * Ném ValidationError khi quá dài hoặc quá nhiều dòng.
 */
export function readImportTable(text: unknown): string[][] {
  if (typeof text !== 'string') throw new ValidationError('text', 'must be a string')
  if (new TextEncoder().encode(text).length > MAX_IMPORT_FILE_BYTES)
    throw new ValidationError('text', 'must be at most 20 MB')
  const rows = parseDelimited(text)
    .filter((r) => r.some((c) => c.trim() !== ''))
    .map((r) => {
      const cells = r.slice(0, IMPORT_COLUMN_COUNT)
      while (cells.length < IMPORT_COLUMN_COUNT) cells.push('')
      return cells
    })
  if (rows.length > 0 && isHeaderRow(rows[0]!)) rows.shift()
  if (rows.length === 0) throw new ValidationError('text', 'has no rows')
  if (rows.length > MAX_IMPORT_ROWS)
    throw new ValidationError('text', `must have at most ${MAX_IMPORT_ROWS} rows`)
  return rows
}

// ---------------------------------------------------------------------------------------------
// Cookie của một dòng

function asText(v: unknown): string {
  return typeof v === 'string'
    ? v
    : typeof v === 'number' || typeof v === 'boolean'
      ? String(v)
      : ''
}

const SAME_SITES: readonly CookieSameSite[] = ['unspecified', 'no_restriction', 'lax', 'strict']

/** Cookie như trong file, để hiện và sửa được cả khi sai. */
function rawCookie(item: unknown): CookieRecord {
  const o = typeof item === 'object' && item !== null ? (item as Record<string, unknown>) : {}
  const exp = typeof o.expirationDate === 'number' ? o.expirationDate : undefined
  const domain = asText(o.domain)
  return {
    name: asText(o.name),
    value: asText(o.value),
    domain,
    hostOnly: typeof o.hostOnly === 'boolean' ? o.hostOnly : !domain.startsWith('.'),
    path: asText(o.path) || '/',
    secure: o.secure === true,
    httpOnly: o.httpOnly === true,
    sameSite: SAME_SITES.find((v) => v === o.sameSite) ?? 'unspecified',
    session: o.session === true || exp === undefined,
    ...(exp === undefined ? {} : { expirationDate: exp }),
  }
}

export interface ImportCookiesResult {
  records: CookieRecord[]
  cookies: AccountImportCookie[]
  error?: AccountImportError
  /** Số cookie sai (khi `error` = badCookies). */
  badCount?: number
}

/** Cột Cookies: JSON kiểu Cookie-Editor / EditThisCookie (mảng hoặc một đối tượng). */
export function parseImportCookies(text: string): ImportCookiesResult {
  if (text.length > MAX_ROW_COOKIE_CHARS)
    return { records: [], cookies: [], error: 'cookiesTooLong' }
  let value: unknown
  try {
    value = JSON.parse(text.trim())
  } catch {
    return { records: [], cookies: [], error: 'badCookieJson' }
  }
  if (typeof value !== 'object' || value === null)
    return { records: [], cookies: [], error: 'badCookieJson' }
  const items = Array.isArray(value) ? value : [value]
  if (items.length === 0) return { records: [], cookies: [], error: 'noCookies' }
  if (items.length > MAX_IMPORT_COOKIES)
    return { records: [], cookies: [], error: 'tooManyCookies' }
  const records: CookieRecord[] = []
  const cookies: AccountImportCookie[] = []
  let badCount = 0
  for (const item of items) {
    try {
      const o = (typeof item === 'object' && item !== null ? item : {}) as Record<string, unknown>
      if (typeof item !== 'object' || item === null || Array.isArray(item))
        throw new ValidationError('cookie', 'must be an object')
      const r = validateCookieRecord({
        name: o.name,
        value: o.value,
        domain: o.domain,
        hostOnly: o.hostOnly,
        path: o.path,
        secure: o.secure,
        httpOnly: o.httpOnly,
        sameSite: o.sameSite,
        session: o.session,
        expirationDate: o.expirationDate,
      })
      records.push(r)
      cookies.push({ ...r, id: cookies.length + 1 })
    } catch (err) {
      badCount++
      cookies.push({
        ...rawCookie(item),
        id: cookies.length + 1,
        error: err instanceof Error ? err.message : 'invalid',
      })
    }
  }
  if (badCount > 0) return { records, cookies, error: 'badCookies', badCount }
  return { records, cookies }
}

// ---------------------------------------------------------------------------------------------
// Kiểm tra dòng

function findType(types: readonly AccountType[], name: string): AccountType | undefined {
  const key = name.trim().toLocaleLowerCase()
  return types.find((t) => t.name.trim().toLocaleLowerCase() === key)
}

/**
 * Đọc và kiểm tra mọi dòng. Chưa so trùng (xem `markDuplicates`). Dòng sai có `status: 'error'` và
 * mã lỗi đầu tiên gặp, theo thứ tự cột.
 */
export function parseImportRows(text: unknown, types: readonly AccountType[]): ParsedImportRow[] {
  return readImportTable(text).map((cells, i) => {
    const [
      stt = '',
      label = '',
      typeName = '',
      username = '',
      password = '',
      notes = '',
      raw = '',
    ] = cells
    const type = findType(types, typeName)
    const cookieText = raw.trim()
    const parsed: ImportCookiesResult =
      cookieText === '' ? { records: [], cookies: [] } : parseImportCookies(cookieText)
    const row: ParsedImportRow = {
      index: i + 1,
      stt: stt.trim(),
      nickname: label.trim(),
      typeName: typeName.trim(),
      typeId: type?.id ?? null,
      username: username.trim(),
      hasPassword: password.trim() !== '',
      notes: notes.replace(/\r\n?/g, '\n').trim(),
      cookieCount: parsed.cookies.length,
      status: 'valid',
      noDuplicateCheck: false,
      password: password.trim() === '' ? '' : password,
      cells,
      records: parsed.records,
      cookies: parsed.cookies,
    }
    return checkRow(row, parsed)
  })
}

/**
 * Kiểm tra một dòng từ đầu (bỏ kết quả lần trước, kể cả so trùng). `cookies` = lỗi của cột Cookies.
 */
function checkRow(
  row: ParsedImportRow,
  cookies: Pick<ImportCookiesResult, 'error' | 'badCount'>,
): ParsedImportRow {
  row.status = 'valid'
  row.noDuplicateCheck = false
  delete row.error
  delete row.errorDetail
  delete row.duplicateOfAccount
  delete row.duplicateOfStt
  const fail = (error: AccountImportError, detail?: string): ParsedImportRow => {
    row.status = 'error'
    row.error = error
    if (detail !== undefined) row.errorDetail = detail
    return row
  }
  if (row.stt === '') return fail('missingStt')
  if (row.stt.length > MAX_STT) return fail('badField', 'stt')
  if (row.nickname.length > MAX_LABEL) return fail('badField', 'nickname')
  if (row.typeName === '') return fail('missingType')
  if (row.typeName.length > MAX_TYPE_NAME || row.typeId === null) return fail('unknownType')
  if (row.username.length > MAX_USERNAME) return fail('badField', 'username')
  if (row.password.length > MAX_ACCOUNT_PASSWORD) return fail('badField', 'password')
  if (row.notes.length > MAX_NOTES) return fail('badField', 'notes')
  if (cookies.error)
    return fail(
      cookies.error,
      cookies.badCount === undefined ? undefined : String(cookies.badCount),
    )
  if (row.cookies.length === 0 && (row.username === '' || !row.hasPassword))
    return fail('missingLogin')
  return row
}

/**
 * Thay cookie của một dòng chưa nhập (người dùng thêm, sửa, xóa trong hộp Cookie của dòng) rồi kiểm
 * tra lại dòng. Ô Cookies gốc đổi theo để "Chép dòng lỗi" chép đúng dữ liệu đang thấy.
 */
export function replaceRowCookies(row: ParsedImportRow, cookies: AccountImportCookie[]): void {
  row.cookies = cookies
  row.cookieCount = cookies.length
  row.records = cookies.filter((c) => c.error === undefined).map(toRecord)
  row.cells = [...row.cells.slice(0, 6), cookies.length === 0 ? '' : toCookieJson(cookies)]
  const badCount = cookies.length - row.records.length
  checkRow(row, badCount > 0 ? { error: 'badCookies', badCount } : {})
}

function toRecord(cookie: AccountImportCookie): CookieRecord {
  const record: Partial<AccountImportCookie> = { ...cookie }
  delete record.id
  delete record.error
  return record as CookieRecord
}

// ---------------------------------------------------------------------------------------------
// So trùng (chỉ trên máy, không gửi gì ra ngoài)

/**
 * Khóa so trùng theo thứ tự ưu tiên: tên đăng nhập (không phân biệt hoa thường), cookie nhận dạng
 * của loại, cookie phiên. Chỉ xét cookie thuộc tên miền trang chủ loại (kể cả tên miền con).
 */
export function duplicateKeys(
  type: Pick<AccountType, 'id' | 'homeUrl' | 'identityCookie'>,
  username: string | null,
  cookies: ReadonlyArray<{ name: string; value: string; domain: string }>,
): string[] {
  const keys: string[] = []
  const user = (username ?? '').trim().toLocaleLowerCase()
  if (user !== '') keys.push(`${type.id}|u|${user}`)
  let site = ''
  try {
    site = cookieSiteOf(type.homeUrl)
  } catch {
    return keys
  }
  const own = cookies.filter((c) => belongsToSite(c.domain, site))
  if (type.identityCookie !== '') {
    for (const c of own)
      if (c.name === type.identityCookie && c.value !== '') keys.push(`${type.id}|i|${c.value}`)
  }
  for (const c of own)
    if (SESSION_COOKIE_NAMES.includes(c.name) && c.value.length >= MIN_SESSION_VALUE)
      keys.push(`${type.id}|s|${c.name}=${c.value}`)
  return [...new Set(keys)]
}

/**
 * Đánh dấu dòng trùng: so với tài khoản đã có trước, rồi với các dòng hợp lệ đứng trước trong file.
 * Dòng trùng có `status: 'duplicate'`. Dòng hợp lệ không có khóa nào được `noDuplicateCheck`.
 */
export function markDuplicates(
  rows: ParsedImportRow[],
  types: readonly AccountType[],
  existing: readonly ExistingAccountSignals[],
): ParsedImportRow[] {
  const byId = new Map(types.map((t) => [t.id, t]))
  const seen = new Map<string, { account?: number; stt?: string }>()
  for (const acc of existing) {
    const type = byId.get(acc.typeId)
    if (!type) continue
    for (const key of duplicateKeys(type, acc.username, acc.cookies))
      if (!seen.has(key)) seen.set(key, { account: acc.accountId })
  }
  for (const row of rows) {
    if (row.status !== 'valid' || row.typeId === null) continue
    const type = byId.get(row.typeId)
    if (!type) continue
    const keys = duplicateKeys(type, row.username, row.records)
    row.noDuplicateCheck = keys.length === 0
    const hit = keys.map((k) => seen.get(k)).find((v) => v !== undefined)
    if (hit) {
      row.status = 'duplicate'
      if (hit.account !== undefined) row.duplicateOfAccount = hit.account
      else if (hit.stt !== undefined) row.duplicateOfStt = hit.stt
      continue
    }
    for (const key of keys) seen.set(key, { stt: row.stt })
  }
  return rows
}

/** Bỏ kết quả so trùng cũ của một dòng, để so lại sau khi cookie của dòng nào đó đổi. */
export function clearDuplicate(row: ParsedImportRow): void {
  if (row.status === 'duplicate') row.status = 'valid'
  delete row.duplicateOfAccount
  delete row.duplicateOfStt
}

/** Bản gửi giao diện: bỏ mật khẩu, ô gốc và cookie. */
export function toPreviewRow(row: ParsedImportRow): AccountImportRow {
  return {
    index: row.index,
    stt: row.stt,
    nickname: row.nickname,
    typeName: row.typeName,
    typeId: row.typeId,
    username: row.username,
    hasPassword: row.hasPassword,
    notes: row.notes,
    cookieCount: row.cookieCount,
    status: row.status,
    noDuplicateCheck: row.noDuplicateCheck,
    ...(row.error === undefined ? {} : { error: row.error }),
    ...(row.errorDetail === undefined ? {} : { errorDetail: row.errorDetail }),
    ...(row.duplicateOfAccount === undefined ? {} : { duplicateOfAccount: row.duplicateOfAccount }),
    ...(row.duplicateOfStt === undefined ? {} : { duplicateOfStt: row.duplicateOfStt }),
  }
}

// ---------------------------------------------------------------------------------------------
// File mẫu, chép dòng lỗi

export function csvCell(value: string): string {
  return /[",;\r\n\t]/.test(value) || value !== value.trim()
    ? `"${value.replace(/"/g, '""')}"`
    : value
}

/** Một dòng TSV (dán vào Excel): ô có Tab, xuống dòng hay ngoặc kép thì để trong ngoặc kép. */
function tsvCell(value: string): string {
  return /["\t\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}

/**
 * File mẫu: dòng tiêu đề và một dòng ví dụ cho mỗi loại đang có, cookie giả mang tên miền trang chủ
 * loại (không đăng nhập được gì). Dòng đầu để trống Tên gợi nhớ để thấy cột này không bắt buộc.
 * Có BOM để Excel đọc đúng tiếng Việt; phân cách bằng dấu phẩy.
 */
export function buildImportSampleCsv(
  types: ReadonlyArray<Pick<AccountType, 'name' | 'homeUrl'>>,
  lang: 'vi' | 'en',
): string {
  const lines = [IMPORT_HEADERS[lang].map(csvCell).join(',')]
  types.forEach((type, i) => {
    let domain = 'example.com'
    try {
      domain = cookieSiteOf(type.homeUrl)
    } catch {
      // trang chủ sai: giữ example.com
    }
    const cookie = JSON.stringify([
      {
        domain: `.${domain}`,
        name: 'tabby_sample',
        value: 'fake-cookie-value',
        path: '/',
        secure: true,
        httpOnly: false,
        session: true,
      },
    ])
    const cells = [
      String(i + 1),
      i === 0 ? '' : `${EXAMPLE_WORD[lang]} ${type.name}`,
      type.name,
      '',
      '',
      '',
      cookie,
    ]
    lines.push(cells.map(csvCell).join(','))
  })
  return `\uFEFF${lines.join('\r\n')}\r\n`
}

/**
 * "Chép dòng lỗi": tiêu đề + các dòng gốc (kể cả mật khẩu, để sửa rồi dán lại) và cột cuối là lý do
 * (giao diện dịch sẵn). Dạng TSV để dán thẳng vào Excel. Cột thứ 8 bị bỏ qua khi dán lại.
 */
export function buildErrorRowsTsv(
  rows: ReadonlyArray<Pick<ParsedImportRow, 'index' | 'cells'>>,
  reasons: Readonly<Record<number, string>>,
  lang: 'vi' | 'en',
): string {
  const header = [...IMPORT_HEADERS[lang], ERROR_HEADER[lang]]
  const lines = [header.map(tsvCell).join('\t')]
  for (const row of rows)
    lines.push([...row.cells, reasons[row.index] ?? ''].map(tsvCell).join('\t'))
  return `${lines.join('\r\n')}\r\n`
}

// ---------------------------------------------------------------------------------------------
// Kiểm tra dữ liệu giao diện gửi sang main

const SESSION_ID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const MAX_REASON = 500

/** Mã phiên nhập do main cấp (UUID). */
export function validateImportSessionId(v: unknown): string {
  if (typeof v !== 'string' || !SESSION_ID_RE.test(v))
    throw new ValidationError('sessionId', 'is not an import session')
  return v
}

/** Lý do lỗi đã dịch, theo thứ tự dòng: mỗi lý do ≤ 500 ký tự, ≤ 5000 dòng. */
export function validateImportReasons(v: unknown): Record<number, string> {
  if (typeof v !== 'object' || v === null || Array.isArray(v))
    throw new ValidationError('reasons', 'must be an object')
  const entries = Object.entries(v as Record<string, unknown>)
  if (entries.length > MAX_IMPORT_ROWS) throw new ValidationError('reasons', 'has too many rows')
  const out: Record<number, string> = {}
  for (const [key, value] of entries) {
    const index = Number(key)
    if (!Number.isInteger(index) || index < 1 || index > MAX_IMPORT_ROWS)
      throw new ValidationError('reasons', 'has a bad row number')
    if (typeof value !== 'string' || value.length > MAX_REASON)
      throw new ValidationError('reasons', `each reason must be text of at most ${MAX_REASON}`)
    out[index] = value
  }
  return out
}
