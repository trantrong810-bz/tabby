// Cookie dạng văn bản: kiểm tra, nhập (JSON Cookie-Editor / Netscape cookies.txt), xuất, lọc theo
// tên miền. CHỈ CLAUDE sửa file này (kiểm tra dữ liệu từ giao diện và từ file người dùng nhập).
import type { CookieExportFormat, CookieKey, CookieRecord, CookieSameSite } from './types'
import { normalizeText } from './text'
import { ValidationError } from './validation'

export const MAX_IMPORT_COOKIES = 5000
/** Giới hạn của Chrome: tên + giá trị ≤ 4096 byte. */
const MAX_NAME_VALUE = 4096
const MAX_DOMAIN = 253
const MAX_PATH = 1024
const MAX_IMPORT_CHARS = 2 * 1024 * 1024

/** Đuôi 2 cấp phổ biến: tên miền gốc lấy 3 nhãn cuối. */
const TWO_LEVEL = new Set([
  'com.vn',
  'net.vn',
  'org.vn',
  'edu.vn',
  'gov.vn',
  'co.uk',
  'org.uk',
  'com.au',
  'net.au',
  'co.jp',
  'co.kr',
  'com.br',
  'com.cn',
  'com.sg',
  'com.tw',
  'co.in',
  'co.id',
  'com.my',
  'com.ph',
  'co.th',
])

/** Tên miền gốc: `https://www.facebook.com/` → `facebook.com`; IP và localhost giữ nguyên. */
export function cookieSiteOf(url: string): string {
  const host = new URL(url).hostname.toLowerCase().replace(/^\[|\]$/g, '')
  return siteOfHost(host)
}

/** Tên miền gốc của một tên máy hoặc tên miền cookie (đã bỏ dấu chấm đầu). */
export function siteOfHost(host: string): string {
  if (/^[\d.]+$/.test(host) || host.includes(':')) return host
  const labels = host.split('.')
  if (labels.length <= 2) return host
  const lastTwo = labels.slice(-2).join('.')
  return TWO_LEVEL.has(lastTwo) ? labels.slice(-3).join('.') : lastTwo
}

/** Cookie thuộc tên miền gốc hoặc tên miền con của nó. */
export function belongsToSite(cookieDomain: string, site: string): boolean {
  const domain = cookieDomain.replace(/^\./, '').toLowerCase()
  return domain === site || domain.endsWith(`.${site}`)
}

/**
 * Ô tìm của hộp Cookie: chữ nằm trong tên, tên miền hoặc giá trị cookie, không phân biệt hoa thường
 * và dấu; trống = mọi cookie.
 */
export function filterCookiesByText<T extends { name: string; value: string; domain?: string }>(
  list: T[],
  query: string,
): T[] {
  const q = normalizeText(query.trim())
  if (q === '') return list
  return list.filter((c) =>
    [c.name, c.domain ?? '', c.value].some((field) => normalizeText(field).includes(q)),
  )
}

/** Tên miền gốc của một trang web; '' nếu không phải trang http/https. */
export function siteOfPageUrl(url: string): string {
  try {
    const u = new URL(url)
    return u.protocol === 'http:' || u.protocol === 'https:' ? cookieSiteOf(url) : ''
  } catch {
    return ''
  }
}

/** Cookie theo kiểu Electron (trường có thể thiếu). */
export interface CookieLike {
  name: string
  value: string
  domain?: string
  hostOnly?: boolean
  path?: string
  secure?: boolean
  httpOnly?: boolean
  session?: boolean
  expirationDate?: number
  sameSite?: string
}

/** Dạng JSON của tiện ích Cookie-Editor / EditThisCookie. */
export function toCookieJson(cookies: CookieLike[]): string {
  return JSON.stringify(
    cookies.map((c) => {
      const out: Record<string, unknown> = {
        domain: c.domain ?? '',
        hostOnly: c.hostOnly ?? false,
        httpOnly: c.httpOnly ?? false,
        name: c.name,
        path: c.path ?? '/',
        sameSite: c.sameSite ?? 'unspecified',
        secure: c.secure ?? false,
        session: c.session ?? false,
        value: c.value,
      }
      if (!c.session && c.expirationDate !== undefined) out.expirationDate = c.expirationDate
      return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)))
    }),
    null,
    2,
  )
}

export function toCookieHeader(cookies: CookieLike[]): string {
  return `Cookie: ${cookies.map((c) => `${c.name}=${c.value}`).join('; ')}`
}

/** Netscape cookies.txt (curl, yt-dlp…); cookie httpOnly có tiền tố `#HttpOnly_`. */
export function toNetscape(cookies: CookieLike[]): string {
  const lines = ['# Netscape HTTP Cookie File', '']
  for (const c of cookies) {
    const domain = c.domain ?? ''
    const sub = !(c.hostOnly ?? false) || domain.startsWith('.')
    const expiry = c.session || c.expirationDate === undefined ? 0 : Math.floor(c.expirationDate)
    lines.push(
      [
        `${c.httpOnly ? '#HttpOnly_' : ''}${domain}`,
        sub ? 'TRUE' : 'FALSE',
        c.path ?? '/',
        c.secure ? 'TRUE' : 'FALSE',
        String(expiry),
        c.name,
        c.value,
      ].join('\t'),
    )
  }
  return `${lines.join('\n')}\n`
}

const SAME_SITE: Record<string, CookieSameSite> = {
  unspecified: 'unspecified',
  no_restriction: 'no_restriction',
  none: 'no_restriction',
  lax: 'lax',
  strict: 'strict',
}

// RFC 6265 token: không khoảng trắng, không ký tự điều khiển, không ( ) < > @ , ; : \ " / [ ] ? = { }
const NAME_RE = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/
// Giá trị: không khoảng trắng đầu/cuối vô nghĩa, không ; , dấu ngoặc kép lẻ, ký tự điều khiển.
const VALUE_RE =
  /^[\x21\x23-\x2B\x2D-\x3A\x3C-\x5B\x5D-\x7E]*$|^"[\x21\x23-\x2B\x2D-\x3A\x3C-\x5B\x5D-\x7E]*"$/
const DOMAIN_RE = /^\.?[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*$/i
const PATH_RE = /^\/[\x21-\x3A\x3C-\x7E]*$/

function str(v: unknown, field: string): string {
  if (typeof v !== 'string') throw new ValidationError(field, 'must be a string')
  return v
}

function bool(v: unknown, field: string, fallback: boolean): boolean {
  if (v === undefined || v === null) return fallback
  if (typeof v !== 'boolean') throw new ValidationError(field, 'must be true or false')
  return v
}

function checkDomain(v: unknown): string {
  const domain = str(v, 'domain').trim().toLowerCase()
  if (domain === '' || domain.length > MAX_DOMAIN || !DOMAIN_RE.test(domain))
    throw new ValidationError('domain', 'is not a valid domain')
  return domain
}

function checkName(v: unknown): string {
  const name = str(v, 'name')
  if (!NAME_RE.test(name)) throw new ValidationError('name', 'is not a valid cookie name')
  return name
}

function checkPath(v: unknown): string {
  const path = v === undefined || v === null || v === '' ? '/' : str(v, 'path')
  if (path.length > MAX_PATH || !PATH_RE.test(path))
    throw new ValidationError('path', 'must start with / and have no spaces or ;')
  return path
}

/**
 * Kiểm tra một cookie từ giao diện hoặc từ file nhập, điền mặc định (path `/`, cookie phiên,
 * hostOnly khi tên miền không bắt đầu bằng dấu chấm). Ném ValidationError khi sai.
 */
export function validateCookieRecord(v: unknown): CookieRecord {
  if (typeof v !== 'object' || v === null || Array.isArray(v))
    throw new ValidationError('cookie', 'must be an object')
  const o = v as Record<string, unknown>
  const name = checkName(o.name)
  const value = o.value === undefined || o.value === null ? '' : str(o.value, 'value')
  if (!VALUE_RE.test(value)) throw new ValidationError('value', 'has characters not allowed')
  if (new TextEncoder().encode(name + value).length > MAX_NAME_VALUE)
    throw new ValidationError('value', 'name and value are longer than 4096 bytes')
  const domain = checkDomain(o.domain)
  const hostOnly = bool(o.hostOnly, 'hostOnly', !domain.startsWith('.'))
  const path = checkPath(o.path)
  const secure = bool(o.secure, 'secure', false)
  const httpOnly = bool(o.httpOnly, 'httpOnly', false)
  const rawSame = o.sameSite === undefined || o.sameSite === null ? 'unspecified' : o.sameSite
  const sameSite = typeof rawSame === 'string' ? SAME_SITE[rawSame.toLowerCase()] : undefined
  if (!sameSite)
    throw new ValidationError('sameSite', 'must be unspecified, no_restriction, lax or strict')
  if (sameSite === 'no_restriction' && !secure)
    throw new ValidationError('secure', 'SameSite=None needs Secure')
  const exp = o.expirationDate
  const session = bool(o.session, 'session', exp === undefined || exp === null)
  const out: CookieRecord = {
    name,
    value,
    domain,
    hostOnly,
    path,
    secure,
    httpOnly,
    sameSite,
    session,
  }
  if (!session) {
    if (typeof exp !== 'number' || !Number.isFinite(exp) || exp <= 0)
      throw new ValidationError('expirationDate', 'must be a positive number of seconds')
    out.expirationDate = exp
  }
  return out
}

export function validateCookieKey(v: unknown): CookieKey {
  if (typeof v !== 'object' || v === null || Array.isArray(v))
    throw new ValidationError('cookie', 'must be an object')
  const o = v as Record<string, unknown>
  return {
    name: checkName(o.name),
    domain: checkDomain(o.domain),
    path: checkPath(o.path),
    secure: bool(o.secure, 'secure', false),
  }
}

function parseNetscape(text: string): CookieRecord[] {
  const out: CookieRecord[] = []
  for (const raw of text.split(/\r?\n/)) {
    let line = raw
    let httpOnly = false
    if (line.startsWith('#HttpOnly_')) {
      httpOnly = true
      line = line.slice('#HttpOnly_'.length)
    } else if (line.trim() === '' || line.startsWith('#')) continue
    const parts = line.split('\t')
    if (parts.length < 7) throw new ValidationError('text', 'is not a Netscape cookies.txt line')
    const [domain, sub, path, secure, expiry, name, ...rest] = parts
    const exp = Number(expiry)
    const session = !Number.isFinite(exp) || exp <= 0
    out.push(
      validateCookieRecord({
        domain,
        hostOnly: sub !== 'TRUE',
        path,
        secure: secure === 'TRUE',
        httpOnly,
        name,
        value: rest.join('\t'),
        session,
        ...(session ? {} : { expirationDate: exp }),
      }),
    )
  }
  return out
}

/** Nhận dạng tự động: mảng/đối tượng JSON, hoặc dòng Netscape cách nhau bằng tab. */
export function parseCookieImport(text: unknown): CookieRecord[] {
  const body = str(text, 'text')
  if (body.length > MAX_IMPORT_CHARS) throw new ValidationError('text', 'is too long')
  const trimmed = body.trim()
  if (trimmed === '') throw new ValidationError('text', 'is empty')
  let list: CookieRecord[]
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    let value: unknown
    try {
      value = JSON.parse(trimmed)
    } catch {
      throw new ValidationError('text', 'is not valid JSON')
    }
    const items = Array.isArray(value) ? value : [value]
    if (items.length > MAX_IMPORT_COOKIES) throw new ValidationError('text', 'has too many cookies')
    list = items.map((item) => {
      if (typeof item !== 'object' || item === null) return validateCookieRecord(item)
      const o = item as Record<string, unknown>
      return validateCookieRecord({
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
    })
  } else {
    if (!trimmed.includes('\t'))
      throw new ValidationError('text', 'is not JSON or Netscape cookies')
    list = parseNetscape(trimmed)
  }
  if (list.length === 0) throw new ValidationError('text', 'has no cookies')
  if (list.length > MAX_IMPORT_COOKIES) throw new ValidationError('text', 'has too many cookies')
  return list
}

export function validateCookieExportFormat(v: unknown): CookieExportFormat {
  if (v !== 'json' && v !== 'netscape' && v !== 'header')
    throw new ValidationError('format', 'must be json, netscape or header')
  return v
}

/** Một tài khoản có thể có nhiều cookie hơn một lần nhập (nhiều tên miền). */
const MAX_COOKIE_KEYS = 20000

/** Cookie là một khi cùng tên, tên miền và đường dẫn. */
export const cookieId = (c: { name: string; domain: string; path: string }): string =>
  `${c.domain}\u0000${c.path}\u0000${c.name}`

/**
 * Các cookie đang chọn (xóa, xuất). Chỉ dùng để tìm cookie đang có trong phiên, không dựng địa chỉ
 * hay đặt cookie từ đây, nên nhận cả tên mà `validateCookieRecord` từ chối (trang web đặt được).
 */
export function validateCookieKeys(v: unknown): CookieKey[] {
  if (!Array.isArray(v) || v.length === 0) throw new ValidationError('keys', 'must be a list')
  if (v.length > MAX_COOKIE_KEYS) throw new ValidationError('keys', 'has too many cookies')
  return v.map((item) => {
    if (typeof item !== 'object' || item === null)
      throw new ValidationError('keys', 'must be a list of cookies')
    const o = item as Record<string, unknown>
    const key = {
      name: str(o.name, 'name'),
      domain: str(o.domain, 'domain'),
      path: str(o.path, 'path'),
      secure: bool(o.secure, 'secure', false),
    }
    if (key.name.length + key.domain.length + key.path.length > 3 * MAX_NAME_VALUE)
      throw new ValidationError('keys', 'is too long')
    return key
  })
}

/** Mã cookie của một dòng sắp nhập (`AccountImportCookie.id`). */
export function validateCookieIds(v: unknown): number[] {
  if (!Array.isArray(v) || v.length === 0 || v.length > MAX_IMPORT_COOKIES)
    throw new ValidationError('ids', 'must be a list of cookie ids')
  return v.map((id) => {
    if (typeof id !== 'number' || !Number.isInteger(id) || id < 1)
      throw new ValidationError('ids', 'must be a list of cookie ids')
    return id
  })
}

/** Cookie nháp giao diện gửi để lưu ra file (hộp Thêm tài khoản). */
export function validateCookieRecords(v: unknown): CookieRecord[] {
  if (!Array.isArray(v) || v.length === 0 || v.length > MAX_IMPORT_COOKIES)
    throw new ValidationError('records', 'must be a list of cookies')
  return v.map(validateCookieRecord)
}

/** Viết cookie theo dạng xuất; dùng chung cho mọi nút chép và lưu file. */
export function formatCookies(cookies: CookieLike[], format: CookieExportFormat): string {
  if (format === 'json') return toCookieJson(cookies)
  return format === 'netscape' ? toNetscape(cookies) : toCookieHeader(cookies)
}

/** Độ dài tối đa của ô tìm cookie: đủ để dán cả giá trị một cookie. */
export const MAX_COOKIE_QUERY = 4096
