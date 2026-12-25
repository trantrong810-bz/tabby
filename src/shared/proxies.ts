// Proxy riêng từng tài khoản: đọc/ghi dòng proxy, kiểm tra dữ liệu vào. CHỈ CLAUDE sửa file này.
// Hàm thuần, dùng ở main (nhập, xuất, áp proxy) và giao diện (hiện địa chỉ).
import type { ProxyInput, ProxyProtocol } from './types'
import { ValidationError } from './validation'

export const PROXY_PROTOCOLS: readonly ProxyProtocol[] = ['http', 'https', 'socks5']

export const MAX_PROXY_NAME = 100
export const MAX_PROXY_NOTES = 2000
export const MAX_PROXY_USER = 256
export const MAX_PROXY_PASSWORD = 256
const MAX_HOST = 253
/** Tối đa số dòng một lần nhập (dán hoặc file). */
export const MAX_IMPORT_LINES = 5000
/** Tối đa độ dài chữ một lần nhập (ký tự). */
export const MAX_IMPORT_TEXT = 1_000_000

/** Một proxy đọc được từ một dòng (có mật khẩu chữ thường, chỉ dùng trong main). */
export interface ParsedProxy {
  name: string
  protocol: ProxyProtocol
  host: string
  port: number
  username: string
  password: string
}

export type ParseResult = { ok: true; proxy: ParsedProxy } | { ok: false; error: string }

const HOSTNAME =
  /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-_]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-_]{0,61}[a-z0-9])?)*$/
const IPV4 = /^(?:(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)\.){3}(?:25[0-5]|2[0-4]\d|1\d\d|[1-9]?\d)$/
const IPV6 = /^[0-9a-f:.]+$/

/** Host hợp lệ (đã bỏ ngoặc vuông của IPv6), trả chữ thường; null nếu sai. */
export function normalizeHost(raw: string): string | null {
  let host = raw.trim().toLowerCase()
  if (host.startsWith('[') && host.endsWith(']')) host = host.slice(1, -1)
  if (host.length === 0 || host.length > MAX_HOST) return null
  if (IPV4.test(host) || HOSTNAME.test(host)) return host
  if (host.includes(':') && IPV6.test(host)) return host
  return null
}

function parsePort(raw: string): number | null {
  if (!/^\d{1,5}$/.test(raw)) return null
  const n = Number(raw)
  return n >= 1 && n <= 65535 ? n : null
}

function parseProtocol(raw: string): ProxyProtocol | null {
  const p = raw.toLowerCase()
  if (p === 'http' || p === 'https' || p === 'socks5') return p
  // socks5h: tên miền phân giải ở proxy; Chromium vốn làm vậy với socks5.
  if (p === 'socks5h' || p === 'socks') return 'socks5'
  return null
}

/** Host để ghép vào địa chỉ: IPv6 đặt trong ngoặc vuông. */
export function hostForUrl(host: string): string {
  return host.includes(':') ? `[${host}]` : host
}

/** Tên mặc định khi dòng không có tên: `host:cổng` (thêm tên đăng nhập nếu có). */
export function defaultProxyName(p: Pick<ParsedProxy, 'host' | 'port' | 'username'>): string {
  const base = `${hostForUrl(p.host)}:${p.port}`
  const name = p.username ? `${base} (${p.username})` : base
  return name.slice(0, MAX_PROXY_NAME)
}

/** `host:cổng` để hiện trong bảng. */
export function proxyAddress(p: { host: string; port: number }): string {
  return `${hostForUrl(p.host)}:${p.port}`
}

/** Khóa trùng: giao thức + host + cổng + tên đăng nhập (chủ dự án chọn 2026-12-21). */
export function proxyKey(p: {
  protocol: ProxyProtocol
  host: string
  port: number
  username: string
}): string {
  return `${p.protocol}|${p.host.toLowerCase()}|${p.port}|${p.username}`
}

function decode(part: string): string {
  try {
    return decodeURIComponent(part)
  } catch {
    return part
  }
}

/**
 * Đọc một dòng proxy. Dạng nhận:
 * - `giao-thức://user:pass@host:cổng` (http, https, socks5, socks5h)
 * - `user:pass@host:cổng`, `host:cổng`, `host:cổng:user:pass` (mặc định HTTP)
 * Sau dòng có thể có dấu Tab rồi tên proxy (dạng file xuất ra).
 */
export function parseProxyLine(rawLine: string): ParseResult {
  const tab = rawLine.indexOf('\t')
  const main = (tab >= 0 ? rawLine.slice(0, tab) : rawLine).trim()
  const name = (tab >= 0 ? rawLine.slice(tab + 1) : '').trim()
  if (main === '') return { ok: false, error: 'empty' }
  if (name.length > MAX_PROXY_NAME) return { ok: false, error: 'name too long' }

  let protocol: ProxyProtocol = 'http'
  let rest = main
  const scheme = /^([a-z0-9]+):\/\//i.exec(main)
  if (scheme) {
    const p = parseProtocol(scheme[1]!)
    if (!p) return { ok: false, error: 'unsupported protocol' }
    protocol = p
    rest = main.slice(scheme[0].length).replace(/\/+$/, '')
  }

  let username = ''
  let password = ''
  let hostPort = rest
  const at = rest.lastIndexOf('@')
  if (at >= 0) {
    const cred = rest.slice(0, at)
    hostPort = rest.slice(at + 1)
    const colon = cred.indexOf(':')
    username = decode(colon >= 0 ? cred.slice(0, colon) : cred)
    password = colon >= 0 ? decode(cred.slice(colon + 1)) : ''
  }

  let host: string | null
  let port: number | null
  if (hostPort.startsWith('[')) {
    const end = hostPort.indexOf(']')
    if (end < 0 || hostPort[end + 1] !== ':') return { ok: false, error: 'invalid address' }
    host = normalizeHost(hostPort.slice(0, end + 1))
    port = parsePort(hostPort.slice(end + 2))
  } else {
    const parts = hostPort.split(':')
    if (parts.length === 2) {
      host = normalizeHost(parts[0]!)
      port = parsePort(parts[1]!)
    } else if (parts.length >= 4 && at < 0 && !scheme) {
      // host:cổng:user:pass (mật khẩu có thể chứa dấu hai chấm)
      host = normalizeHost(parts[0]!)
      port = parsePort(parts[1]!)
      username = parts[2]!
      password = parts.slice(3).join(':')
    } else {
      return { ok: false, error: 'invalid address' }
    }
  }
  if (host === null) return { ok: false, error: 'invalid host' }
  if (port === null) return { ok: false, error: 'invalid port' }
  if (username.length > MAX_PROXY_USER) return { ok: false, error: 'username too long' }
  if (password.length > MAX_PROXY_PASSWORD) return { ok: false, error: 'password too long' }
  if (/[\r\n]/.test(username + password)) return { ok: false, error: 'invalid characters' }

  const proxy: ParsedProxy = { name: '', protocol, host, port, username, password }
  proxy.name = name || defaultProxyName(proxy)
  return { ok: true, proxy }
}

/** Chia chữ dán/file thành dòng (bỏ dòng trống và dòng chú thích `#`). Giữ số dòng gốc. */
export function splitProxyLines(text: string): { line: number; text: string }[] {
  if (text.length > MAX_IMPORT_TEXT) throw new ValidationError('text', 'is too long')
  const out: { line: number; text: string }[] = []
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/)
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i]!
    const trimmed = raw.trim()
    if (trimmed === '' || trimmed.startsWith('#')) continue
    out.push({ line: i + 1, text: raw.replace(/\s+$/, '') })
    if (out.length > MAX_IMPORT_LINES)
      throw new ValidationError('text', `has more than ${MAX_IMPORT_LINES} proxies`)
  }
  return out
}

const enc = (s: string): string => encodeURIComponent(s)

/** Một dòng của file xuất: `giao-thức://user:pass@host:cổng<Tab>tên`. Nhập lại được. */
export function formatProxyLine(p: ParsedProxy): string {
  const cred =
    p.username || p.password ? `${enc(p.username)}${p.password ? `:${enc(p.password)}` : ''}@` : ''
  return `${p.protocol}://${cred}${hostForUrl(p.host)}:${p.port}\t${p.name}`
}

/** Dòng gốc đã che mật khẩu, để hiện trong giao diện. */
export function redactProxyLine(p: ParsedProxy): string {
  const cred = p.username || p.password ? `${p.username}${p.password ? ':***' : ''}@` : ''
  return `${p.protocol}://${cred}${hostForUrl(p.host)}:${p.port}`
}

/** Che phần sau dấu hai chấm thứ ba hoặc phần mật khẩu trong dòng sai định dạng. */
export function redactRawLine(line: string): string {
  const main = line.split('\t')[0]!.trim().slice(0, 200)
  const masked = main
    .replace(/(\/\/[^:/@]*:)[^@]*@/, '$1***@')
    .replace(/^([^@]*:)[^:@]*@/, '$1***@')
  const parts = masked.split(':')
  if (!masked.includes('@') && parts.length >= 4) return [...parts.slice(0, 3), '***'].join(':')
  return masked
}

/** Luật proxy cho Chromium (session.setProxy): không có `direct`, proxy chết thì không tải được. */
export function proxyRules(p: { protocol: ProxyProtocol; host: string; port: number }): string {
  return `${p.protocol}://${hostForUrl(p.host)}:${p.port}`
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v)

function str(v: unknown, field: string, max: number, allowEmpty = true): string {
  if (typeof v !== 'string') throw new ValidationError(field, 'must be a string')
  const s = v.trim()
  if (!allowEmpty && s === '') throw new ValidationError(field, 'is required')
  if (s.length > max) throw new ValidationError(field, `must be at most ${max} characters`)
  return s
}

/** Ngày hết hạn `YYYY-MM-DD` có thật, năm 2000–2100; null hoặc '' = bỏ. */
export function validateExpiry(v: unknown): string | null {
  if (v === null || v === '') return null
  const m = typeof v === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(v) : null
  const date = m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null
  const year = date?.getUTCFullYear() ?? 0
  if (!date || date.toISOString().slice(0, 10) !== v || year < 2000 || year > 2100)
    throw new ValidationError('expiresOn', 'must be a real date like 2027-01-31')
  return v
}

/** Thêm/sửa proxy từ giao diện. Tên trống thì đặt tên mặc định. */
export function validateProxyInput(v: unknown): ProxyInput {
  if (!isRecord(v)) throw new ValidationError('proxy', 'must be an object')
  for (const key of Object.keys(v))
    if (
      !['name', 'protocol', 'host', 'port', 'username', 'password', 'notes', 'expiresOn'].includes(
        key,
      )
    )
      throw new ValidationError(key, 'is not allowed')
  if (
    typeof v.protocol !== 'string' ||
    !(PROXY_PROTOCOLS as readonly string[]).includes(v.protocol)
  )
    throw new ValidationError('protocol', 'must be http, https or socks5')
  const host = normalizeHost(str(v.host, 'host', MAX_HOST + 2, false))
  if (host === null) throw new ValidationError('host', 'is not a valid host name or IP')
  const port = v.port
  if (typeof port !== 'number' || !Number.isInteger(port) || port < 1 || port > 65535)
    throw new ValidationError('port', 'must be 1 to 65535')
  const username = str(v.username ?? '', 'username', MAX_PROXY_USER)
  let password: string | null | undefined
  if (v.password === undefined) password = undefined
  else if (v.password === null) password = null
  else {
    if (typeof v.password !== 'string') throw new ValidationError('password', 'must be a string')
    if (v.password.length > MAX_PROXY_PASSWORD)
      throw new ValidationError('password', `must be at most ${MAX_PROXY_PASSWORD} characters`)
    password = v.password === '' ? null : v.password
  }
  if (/[\r\n]/.test(username + (password ?? '')))
    throw new ValidationError('username', 'must not contain line breaks')
  const notes = typeof v.notes === 'string' ? v.notes : ''
  if (v.notes !== undefined && typeof v.notes !== 'string')
    throw new ValidationError('notes', 'must be a string')
  if (notes.length > MAX_PROXY_NOTES)
    throw new ValidationError('notes', `must be at most ${MAX_PROXY_NOTES} characters`)
  const protocol = v.protocol as ProxyProtocol
  const name =
    str(v.name ?? '', 'name', MAX_PROXY_NAME) || defaultProxyName({ host, port, username })
  const out: ProxyInput = { name, protocol, host, port, username, notes }
  if (password !== undefined) out.password = password
  if (v.expiresOn !== undefined) out.expiresOn = validateExpiry(v.expiresOn)
  return out
}

/** Quyết định cho dòng trùng khi nhập: `{ [số dòng]: 'overwrite' | 'skip' }`. */
export function validateImportDecisions(v: unknown): Record<number, 'overwrite' | 'skip'> {
  if (!isRecord(v)) throw new ValidationError('decisions', 'must be an object')
  const out: Record<number, 'overwrite' | 'skip'> = {}
  for (const [k, d] of Object.entries(v)) {
    const line = Number(k)
    if (!Number.isInteger(line) || line < 1) throw new ValidationError('decisions', 'bad line')
    if (d !== 'overwrite' && d !== 'skip') throw new ValidationError('decisions', 'bad decision')
    out[line] = d
  }
  return out
}

/** Mã lượt nhập do main tạo (uuid). */
export function validateImportToken(v: unknown): string {
  if (typeof v !== 'string' || !/^[0-9a-f-]{36}$/i.test(v))
    throw new ValidationError('token', 'is invalid')
  return v
}
