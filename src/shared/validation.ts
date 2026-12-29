// Kiểm tra dữ liệu từ renderer trước khi vào main. CHỈ CLAUDE sửa file này.
import { ALERT_KINDS, type AlertKind } from './alerts'
import { ACTIVITY_MAX_LIMIT, type ActivityQuery } from './activity'
import type {
  MusePart,
  AiOverlayPart,
  AccountLifecyclePatch,
  AccountPatch,
  AccountSecretsPatch,
  AccountTypePatch,
  AccountColumnKey,
  BulkAccountPatch,
  CopyField,
  NewAccount,
  NewAccountType,
  Rect,
  SaveAnswers,
  SaveTarget,
  TabLifecycleSettings,
  AppBehaviorPatch,
} from './types'
import { STARTUP_MODES } from './types'
import { isAccountColumnKey } from './account-columns'

export class ValidationError extends Error {
  override name = 'ValidationError'
  constructor(
    readonly field: string,
    message: string,
  ) {
    super(`${field}: ${message}`)
  }
}

const MAX_NAME = 100
const MAX_USERNAME = 200
const MAX_QUERY = 100
const MAX_URL = 2048
export const MAX_NOTES = 5000
export const MAX_TAG = 40
export const MAX_TAGS = 20
/** Mã PIN, mật khẩu duy nhất của app: đúng 6 chữ số (chủ dự án, 2026-12-19). */
export const PIN_DIGITS = 6
const PIN_RE = /^\d{6}$/
/** Chặn chuỗi quá dài khi thử mở khóa (Argon2id tốn công với chuỗi dài). */
export const MAX_PIN_ATTEMPT = 1024
export const MAX_ACCOUNT_PASSWORD = 1000
export const MAX_AUTO_LOCK_MINUTES = 1440
/** Ngủ/đóng tab tối đa sau 3 tháng (90 ngày) không dùng. */
export const MAX_IDLE_MINUTES = 90 * 24 * 60
export const MIN_RAM_CAP_PERCENT = 10
export const MAX_RAM_CAP_PERCENT = 90
export const MAX_ROTATION_MINUTES = 60

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v)
}

function onlyKeys(v: Record<string, unknown>, allowed: string[], field: string): void {
  for (const k of Object.keys(v)) {
    if (!allowed.includes(k)) throw new ValidationError(field, `unknown key "${k}"`)
  }
}

export function validateId(v: unknown, field = 'id'): number {
  if (typeof v !== 'number' || !Number.isSafeInteger(v) || v <= 0) {
    throw new ValidationError(field, 'must be a positive integer')
  }
  return v
}

/** Id trình duyệt: id tài khoản (dương) hoặc trình duyệt "Trống" (âm). */
export function validateBrowserId(v: unknown, field = 'id'): number {
  if (typeof v !== 'number' || !Number.isSafeInteger(v) || v === 0) {
    throw new ValidationError(field, 'must be a non-zero integer')
  }
  return v
}

export const MAX_BROWSER_NAME = 60

/** Tên trình duyệt riêng: gộp khoảng trắng; '' là bỏ tên, về tên mặc định. */
export function validateBrowserName(v: unknown): string {
  if (typeof v !== 'string') throw new ValidationError('name', 'must be a string')
  const name = v.replace(/\s+/g, ' ').trim()
  if (name.length > MAX_BROWSER_NAME)
    throw new ValidationError('name', `must be at most ${MAX_BROWSER_NAME} characters`)
  return name
}

function text(v: unknown, field: string, max: number): string {
  if (typeof v !== 'string') throw new ValidationError(field, 'must be a string')
  const s = v.trim()
  if (s.length === 0) throw new ValidationError(field, 'must not be empty')
  if (s.length > max) throw new ValidationError(field, `must be at most ${max} characters`)
  return s
}

/** Tên gợi nhớ của tài khoản: không bắt buộc, cắt khoảng trắng, tối đa 100 ký tự; không có → ''. */
function optionalNickname(v: unknown): string {
  return optionalText(v, 'nickname', MAX_NAME) ?? ''
}

function optionalText(v: unknown, field: string, max: number): string | null {
  if (v === undefined || v === null) return null
  if (typeof v !== 'string') throw new ValidationError(field, 'must be a string')
  const s = v.trim()
  if (s.length === 0) return null
  if (s.length > max) throw new ValidationError(field, `must be at most ${max} characters`)
  return s
}

/** Chỉ nhận http/https, không có tên đăng nhập/mật khẩu trong URL. Trả URL đã chuẩn hóa. */
export function validateHomeUrl(v: unknown, field = 'homeUrl'): string {
  const raw = text(v, field, MAX_URL)
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new ValidationError(field, 'must be a valid URL')
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new ValidationError(field, 'must use http or https')
  }
  if (url.username || url.password) throw new ValidationError(field, 'must not contain credentials')
  return url.toString()
}

function color(v: unknown, field: string): string | null {
  if (v === undefined || v === null || v === '') return null
  if (typeof v !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(v)) {
    throw new ValidationError(field, 'must look like #RRGGBB')
  }
  return v.toLowerCase()
}

// Tên cookie theo RFC 6265 (như src/shared/cookies.ts).
const COOKIE_NAME_RE = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/
const MAX_COOKIE_NAME = 200

/** Cookie nhận dạng của loại: '' (không có) hoặc một tên cookie hợp lệ, cắt khoảng trắng. */
export function validateIdentityCookie(v: unknown): string {
  if (v === undefined || v === null) return ''
  if (typeof v !== 'string') throw new ValidationError('identityCookie', 'must be a string')
  const s = v.trim()
  if (s === '') return ''
  if (s.length > MAX_COOKIE_NAME || !COOKIE_NAME_RE.test(s))
    throw new ValidationError('identityCookie', 'is not a valid cookie name')
  return s
}

export function validateNewAccountType(v: unknown): Required<NewAccountType> {
  if (!isRecord(v)) throw new ValidationError('accountType', 'must be an object')
  onlyKeys(v, ['name', 'homeUrl', 'color', 'identityCookie'], 'accountType')
  return {
    name: text(v['name'], 'name', MAX_NAME),
    homeUrl: validateHomeUrl(v['homeUrl']),
    color: color(v['color'], 'color'),
    identityCookie: validateIdentityCookie(v['identityCookie']),
  }
}

export function validateAccountTypePatch(v: unknown): AccountTypePatch {
  if (!isRecord(v)) throw new ValidationError('patch', 'must be an object')
  onlyKeys(v, ['name', 'homeUrl', 'color', 'identityCookie'], 'patch')
  const out: AccountTypePatch = {}
  if ('name' in v) out.name = text(v['name'], 'name', MAX_NAME)
  if ('homeUrl' in v) out.homeUrl = validateHomeUrl(v['homeUrl'])
  if ('color' in v) out.color = color(v['color'], 'color')
  if ('identityCookie' in v) out.identityCookie = validateIdentityCookie(v['identityCookie'])
  return out
}

export function validateNewAccount(v: unknown): Required<NewAccount> {
  if (!isRecord(v)) throw new ValidationError('account', 'must be an object')
  onlyKeys(v, ['typeId', 'nickname', 'username', 'notes', 'tags'], 'account')
  return {
    typeId: validateId(v['typeId'], 'typeId'),
    nickname: optionalNickname(v['nickname']),
    username: optionalText(v['username'], 'username', MAX_USERNAME),
    notes: v['notes'] === undefined ? '' : validateNotes(v['notes']),
    tags: v['tags'] === undefined ? [] : validateTags(v['tags']),
  }
}

export function validateAccountPatch(v: unknown): AccountPatch {
  if (!isRecord(v)) throw new ValidationError('patch', 'must be an object')
  onlyKeys(v, ['nickname', 'username', 'notes', 'tags'], 'patch')
  const out: AccountPatch = {}
  if ('nickname' in v) out.nickname = optionalNickname(v['nickname'])
  if ('username' in v) out.username = optionalText(v['username'], 'username', MAX_USERNAME)
  if ('notes' in v) out.notes = validateNotes(v['notes'])
  if ('tags' in v) out.tags = validateTags(v['tags'])
  return out
}

/** Ghi chú: cắt khoảng trắng hai đầu, tối đa 5000 ký tự, cho phép rỗng. */
export function validateNotes(v: unknown): string {
  if (typeof v !== 'string') throw new ValidationError('notes', 'must be a string')
  const s = v.trim()
  if (s.length > MAX_NOTES)
    throw new ValidationError('notes', `must be at most ${MAX_NOTES} characters`)
  return s
}

export const MAX_AI_NOTES = 4000

/** Ghi chú cho AI của loại tài khoản: cắt khoảng trắng hai đầu, tối đa 4000 ký tự, cho phép rỗng. */
export function validateAiNotes(v: unknown): string {
  if (typeof v !== 'string') throw new ValidationError('aiNotes', 'must be a string')
  const s = v.trim()
  if (s.length > MAX_AI_NOTES)
    throw new ValidationError('aiNotes', `must be at most ${MAX_AI_NOTES} characters`)
  return s
}

/** Nhãn: mảng chuỗi, cắt khoảng trắng, bỏ rỗng, bỏ trùng (không phân biệt hoa thường), tối đa 20 nhãn × 40 ký tự. */
export function validateTags(v: unknown): string[] {
  if (!Array.isArray(v)) throw new ValidationError('tags', 'must be an array')
  const out: string[] = []
  const seen = new Set<string>()
  for (const item of v) {
    if (typeof item !== 'string') throw new ValidationError('tags', 'must contain strings')
    const tag = item.trim()
    if (tag.length === 0) continue
    if (tag.length > MAX_TAG)
      throw new ValidationError('tags', `each tag at most ${MAX_TAG} characters`)
    const key = tag.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    out.push(tag)
  }
  if (out.length > MAX_TAGS) throw new ValidationError('tags', `at most ${MAX_TAGS} tags`)
  return out
}

/** Mã PIN mới (đặt lần đầu, đổi PIN): đúng 6 chữ số 0–9, không cắt khoảng trắng. */
export function validatePin(v: unknown, field = 'pin'): string {
  if (typeof v !== 'string') throw new ValidationError(field, 'must be a string')
  if (!PIN_RE.test(v)) throw new ValidationError(field, `must be exactly ${PIN_DIGITS} digits`)
  return v
}

/** Dùng chung cho giao diện: chuỗi có phải mã PIN hợp lệ (đúng 6 chữ số) không. */
export function isPin(v: string): boolean {
  return PIN_RE.test(v)
}

/**
 * Chuỗi khi thử mở khóa: không bắt đúng 6 số (sai thì vault trả sai, kho tạo trước khi có quy tắc
 * 6 số vẫn mở được), chỉ chặn quá dài.
 */
export function validatePinAttempt(v: unknown, field = 'pin'): string {
  if (typeof v !== 'string') throw new ValidationError(field, 'must be a string')
  if (v.length > MAX_PIN_ATTEMPT) throw new ValidationError(field, 'too long')
  return v
}

const BASE32 = /^[A-Z2-7]+$/

/**
 * Khóa 2FA: nhận base32 (có thể có khoảng trắng, gạch, chữ thường, dấu =) hoặc link
 * `otpauth://totp/...?secret=...`. Trả base32 chữ hoa, không khoảng trắng, không '='.
 * Chỉ hỗ trợ TOTP SHA1, 6 chữ số, 30 giây (mặc định của Google Authenticator).
 */
export function validateTotpSecret(v: unknown): string {
  if (typeof v !== 'string') throw new ValidationError('totpSecret', 'must be a string')
  let raw = v.trim()
  if (/^otpauth:/i.test(raw)) {
    let url: URL
    try {
      url = new URL(raw)
    } catch {
      throw new ValidationError('totpSecret', 'invalid otpauth link')
    }
    if (url.host.toLowerCase() !== 'totp')
      throw new ValidationError('totpSecret', 'only TOTP is supported')
    const algo = (url.searchParams.get('algorithm') ?? 'SHA1').toUpperCase()
    const digits = url.searchParams.get('digits') ?? '6'
    const period = url.searchParams.get('period') ?? '30'
    if (algo !== 'SHA1' || digits !== '6' || period !== '30')
      throw new ValidationError('totpSecret', 'only SHA1, 6 digits, 30 seconds is supported')
    raw = url.searchParams.get('secret') ?? ''
  }
  const secret = raw.replace(/[\s-]/g, '').replace(/=+$/, '').toUpperCase()
  if (secret.length < 16 || secret.length > 128 || !BASE32.test(secret))
    throw new ValidationError(
      'totpSecret',
      'must be a base32 key (A–Z, 2–7), at least 16 characters',
    )
  return secret
}

/** Đổi bí mật: chỉ hai khóa `password`, `totpSecret`; null/rỗng = xóa. */
export function validateSecretsPatch(v: unknown): AccountSecretsPatch {
  if (!isRecord(v)) throw new ValidationError('secrets', 'must be an object')
  onlyKeys(v, ['password', 'totpSecret'], 'secrets')
  const out: AccountSecretsPatch = {}
  if ('password' in v) {
    const p = v['password']
    if (p === null || p === '') out.password = null
    else if (typeof p !== 'string') throw new ValidationError('password', 'must be a string')
    else if (p.length > MAX_ACCOUNT_PASSWORD)
      throw new ValidationError('password', `must be at most ${MAX_ACCOUNT_PASSWORD} characters`)
    else out.password = p
  }
  if ('totpSecret' in v) {
    const t = v['totpSecret']
    out.totpSecret =
      t === null || (typeof t === 'string' && t.trim() === '') ? null : validateTotpSecret(t)
  }
  return out
}

export function validateCopyField(v: unknown): CopyField {
  if (v !== 'username' && v !== 'password' && v !== 'totp')
    throw new ValidationError('field', 'must be username, password or totp')
  return v
}

export function validateAutoLockMinutes(v: unknown): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 0 || v > MAX_AUTO_LOCK_MINUTES)
    throw new ValidationError('minutes', `must be an integer 0–${MAX_AUTO_LOCK_MINUTES}`)
  return v
}

/** Chuỗi tìm kiếm: cắt khoảng trắng, tối đa 100 ký tự, cho phép rỗng. */
export function validateQuery(v: unknown): string {
  if (typeof v !== 'string') throw new ValidationError('query', 'must be a string')
  const s = v.trim()
  if (s.length > MAX_QUERY)
    throw new ValidationError('query', `must be at most ${MAX_QUERY} characters`)
  return s
}

export function validateOptionalTypeId(v: unknown): number | undefined {
  return v === undefined || v === null ? undefined : validateId(v, 'typeId')
}

/** URL người dùng gõ vào thanh địa chỉ: thiếu scheme thì thêm https://; chỉ http/https. */
export function validateNavUrl(v: unknown): string {
  if (typeof v !== 'string') throw new ValidationError('url', 'must be a string')
  const s = v.trim()
  const withScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(s) ? s : `https://${s}`
  return validateHomeUrl(withScheme, 'url')
}

/** Chữ đang gõ ở ô địa chỉ (để gợi ý): chuỗi tối đa 2048 ký tự, có thể rỗng. */
export function validateAddressText(v: unknown): string {
  if (typeof v !== 'string' || v.length > 2048)
    throw new ValidationError('text', 'must be a string of at most 2048 characters')
  return v
}

const GOOGLE_SEARCH = 'https://www.google.com/search?q='
const MAX_ADDRESS_INPUT = 2048

/**
 * Chữ gõ vào ô địa chỉ của trang (chủ dự án 2026-12-20): trông như địa chỉ thì mở địa chỉ
 * (thiếu scheme thêm https://), còn lại tìm trên Google. Scheme khác http/https vẫn bị từ chối.
 * "Trông như địa chỉ": không có khoảng trắng và tên máy là localhost, IPv4 hoặc có dấu chấm với
 * đuôi toàn chữ (vd `google.com`, `m.facebook.com/x`).
 */
export function resolveAddressInput(v: unknown): string {
  if (typeof v !== 'string') throw new ValidationError('url', 'must be a string')
  const s = v.trim()
  if (s.length === 0 || s.length > MAX_ADDRESS_INPUT)
    throw new ValidationError('url', `must be 1–${MAX_ADDRESS_INPUT} characters`)
  if (
    /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(s) ||
    /^(javascript|data|file|about|blob|vbscript):/i.test(s)
  )
    return validateNavUrl(s)
  if (!/\s/.test(s)) {
    try {
      const host = new URL(`https://${s}`).hostname
      const ipv4 = /^\d{1,3}(\.\d{1,3}){3}$/.test(host)
      const named =
        /^[^.]+(\.[^.]+)*\.[a-z][a-z-]*[a-z]$/i.test(host) ||
        /^xn--/i.test(host.split('.').pop() ?? '')
      if (host === 'localhost' || ipv4 || named) return validateNavUrl(`https://${s}`)
    } catch {
      // Không phải địa chỉ: tìm kiếm.
    }
  }
  return GOOGLE_SEARCH + encodeURIComponent(s)
}

export const MAX_TEST_TABS = 60

/** Số tab thử: số nguyên 1..60. */
export const MIN_MCP_PORT = 1024
export const MAX_MCP_PORT = 65535

export function validatePort(v: unknown): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < MIN_MCP_PORT || v > MAX_MCP_PORT) {
    throw new ValidationError('port', `must be an integer ${MIN_MCP_PORT}–${MAX_MCP_PORT}`)
  }
  return v
}

export function validateBoolean(v: unknown, field = 'enabled'): boolean {
  if (typeof v !== 'boolean') throw new ValidationError(field, 'must be true or false')
  return v
}

/** Bằng số tài khoản tối đa của app. */
const MAX_STARTUP_ACCOUNTS = 1000

export function validateAppBehaviorPatch(v: unknown): AppBehaviorPatch {
  if (!isRecord(v)) throw new ValidationError('behavior', 'must be an object')
  onlyKeys(v, ['closeToTray', 'startWithWindows', 'startupMode', 'startupAccounts'], 'behavior')
  const out: AppBehaviorPatch = {}
  if (v.closeToTray !== undefined) out.closeToTray = validateBoolean(v.closeToTray, 'closeToTray')
  if (v.startWithWindows !== undefined)
    out.startWithWindows = validateBoolean(v.startWithWindows, 'startWithWindows')
  if (v.startupMode !== undefined) {
    const mode = STARTUP_MODES.find((m) => m === v.startupMode)
    if (!mode) throw new ValidationError('startupMode', `must be ${STARTUP_MODES.join(', ')}`)
    out.startupMode = mode
  }
  if (v.startupAccounts !== undefined) {
    const ids = v.startupAccounts
    if (!Array.isArray(ids) || ids.length > MAX_STARTUP_ACCOUNTS)
      throw new ValidationError('startupAccounts', `must be at most ${MAX_STARTUP_ACCOUNTS} ids`)
    out.startupAccounts = [...new Set(ids.map((id) => validateId(id, 'startupAccounts')))]
  }
  return out
}

/** undefined → 200; còn lại phải là số nguyên 1–1000. */
export function validateAuditLimit(v: unknown): number {
  if (v === undefined) return 200
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1 || v > 1000) {
    throw new ValidationError('limit', 'must be an integer 1–1000')
  }
  return v
}

export function validateActivityQuery(v: unknown): ActivityQuery {
  const q = (v ?? {}) as Record<string, unknown>
  const { limit } = q
  if (
    typeof limit !== 'number' ||
    !Number.isInteger(limit) ||
    limit < 1 ||
    limit > ACTIVITY_MAX_LIMIT
  )
    throw new ValidationError('limit', `must be an integer 1–${ACTIVITY_MAX_LIMIT}`)
  return { limit, accountId: q.accountId === null ? null : validateId(q.accountId, 'accountId') }
}

/** null = mọi thông báo. */
export function validateActivityIds(v: unknown): number[] | null {
  if (v === null) return null
  if (!Array.isArray(v) || v.length === 0 || v.length > ACTIVITY_MAX_LIMIT)
    throw new ValidationError('ids', 'must be null or a list of ids')
  return v.map((id) => validateId(id))
}

export function validateAlertKind(v: unknown): AlertKind {
  if (!(ALERT_KINDS as readonly unknown[]).includes(v))
    throw new ValidationError('kind', 'is not an alert kind')
  return v as AlertKind
}

export function validateTestTabCount(v: unknown): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 1 || v > MAX_TEST_TABS) {
    throw new ValidationError('count', `must be an integer from 1 to ${MAX_TEST_TABS}`)
  }
  return v
}

const MAX_PX = 100_000

/** Vùng hiển thị tab, hoặc null để ẩn. Làm tròn về số nguyên, không âm. */
export function validateRect(v: unknown): Rect | null {
  if (v === null) return null
  if (!isRecord(v)) throw new ValidationError('rect', 'must be an object or null')
  onlyKeys(v, ['x', 'y', 'width', 'height'], 'rect')
  const out = {} as Rect
  for (const k of ['x', 'y', 'width', 'height'] as const) {
    const n = v[k]
    if (typeof n !== 'number' || !Number.isFinite(n) || n < 0 || n > MAX_PX) {
      throw new ValidationError('rect', `${k} must be a number from 0 to ${MAX_PX}`)
    }
    out[k] = Math.round(n)
  }
  return out
}

/** 3 tên đăng nhập để mở khóa tạm: mảng đúng 3 chuỗi, mỗi chuỗi tối đa 200 ký tự. */
export function validateUsernameAttempt(v: unknown): string[] {
  if (!Array.isArray(v) || v.length !== 3)
    throw new ValidationError('usernames', 'must be an array of 3 strings')
  return v.map((item) => {
    if (typeof item !== 'string' || item.length > MAX_USERNAME)
      throw new ValidationError('usernames', 'must be an array of 3 strings')
    return item
  })
}

/** Tối đa số id trong một lệnh hàng loạt (tổng tài khoản dự kiến < 1000). */
export const MAX_BULK_IDS = 5000

/** Danh sách id cho thao tác hàng loạt: mảng số nguyên dương, không trùng, 1..MAX_BULK_IDS phần tử. */
export function validateIdList(v: unknown, field = 'ids'): number[] {
  if (!Array.isArray(v) || v.length === 0 || v.length > MAX_BULK_IDS)
    throw new ValidationError(field, `must be an array of 1 to ${MAX_BULK_IDS} ids`)
  const ids = v.map((item) => validateId(item, field))
  if (new Set(ids).size !== ids.length) throw new ValidationError(field, 'must not repeat ids')
  return ids
}

/** Phần cần đọc lại của tài khoản Muse. */
export function validateMusePart(v: unknown): MusePart {
  if (v !== 'quota' && v !== 'chats') throw new ValidationError('part', 'must be quota or chats')
  return v
}

/** Các trình duyệt cần dừng/cho AI tiếp tục; null = mọi tab. */
export function validateBrowserIds(v: unknown, field = 'ids'): number[] | null {
  if (v === null) return null
  if (!Array.isArray(v) || v.length === 0 || v.length > MAX_BULK_IDS)
    throw new ValidationError(field, `must be null or an array of 1 to ${MAX_BULK_IDS} ids`)
  return v.map((item) => validateBrowserId(item, field))
}

function finiteNumber(v: unknown, field: string, limit: number): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || Math.abs(v) > limit)
    throw new ValidationError(field, `must be a number up to ${limit}`)
  return v
}

/** Khoảng kéo bảng nổi (px), âm hoặc dương. */
export function validateOffset(v: unknown, field: string): number {
  return finiteNumber(v, field, MAX_PX)
}

/** Cỡ nội dung của dòng báo hoặc bảng nổi: tối đa 1000 px mỗi chiều. */
export function validateOverlaySize(v: unknown): { width: number; height: number } {
  if (!isRecord(v)) throw new ValidationError('size', 'must be an object')
  onlyKeys(v, ['width', 'height'], 'size')
  const side = (k: 'width' | 'height'): number => {
    const n = finiteNumber(v[k], 'size', 1000)
    if (n < 1) throw new ValidationError('size', `${k} must be at least 1`)
    return Math.ceil(n)
  }
  return { width: side('width'), height: side('height') }
}

export function validateOverlayPart(v: unknown): AiOverlayPart {
  if (v !== 'pill' && v !== 'panel') throw new ValidationError('part', 'must be pill or panel')
  return v
}

function intInRange(v: unknown, field: string, min: number, max: number): number {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max)
    throw new ValidationError(field, `must be an integer ${min}–${max}`)
  return v
}

/** Cài đặt chung cho tab: đủ 4 trường, đóng sau phải lớn hơn ngủ sau. */
export function validateTabLifecycleSettings(v: unknown): TabLifecycleSettings {
  if (!isRecord(v)) throw new ValidationError('settings', 'must be an object')
  onlyKeys(
    v,
    ['sleepAfterMinutes', 'closeAfterMinutes', 'ramCapPercent', 'rotationMinutes'],
    'settings',
  )
  const out: TabLifecycleSettings = {
    sleepAfterMinutes: intInRange(v.sleepAfterMinutes, 'sleepAfterMinutes', 1, MAX_IDLE_MINUTES),
    closeAfterMinutes: intInRange(v.closeAfterMinutes, 'closeAfterMinutes', 2, MAX_IDLE_MINUTES),
    ramCapPercent: intInRange(
      v.ramCapPercent,
      'ramCapPercent',
      MIN_RAM_CAP_PERCENT,
      MAX_RAM_CAP_PERCENT,
    ),
    rotationMinutes: intInRange(v.rotationMinutes, 'rotationMinutes', 1, MAX_ROTATION_MINUTES),
  }
  if (out.closeAfterMinutes <= out.sleepAfterMinutes)
    throw new ValidationError('closeAfterMinutes', 'must be greater than sleepAfterMinutes')
  return out
}

/** Ghim và thời gian ngủ/đóng riêng của một tài khoản; null = theo Cài đặt chung. */
export function validateAccountLifecyclePatch(v: unknown): AccountLifecyclePatch {
  if (!isRecord(v)) throw new ValidationError('lifecycle', 'must be an object')
  onlyKeys(v, ['alwaysOn', 'sleepAfterMinutes', 'closeAfterMinutes'], 'lifecycle')
  const out: AccountLifecyclePatch = {}
  if (v.alwaysOn !== undefined) out.alwaysOn = validateBoolean(v.alwaysOn, 'alwaysOn')
  if (v.sleepAfterMinutes !== undefined)
    out.sleepAfterMinutes =
      v.sleepAfterMinutes === null
        ? null
        : intInRange(v.sleepAfterMinutes, 'sleepAfterMinutes', 1, MAX_IDLE_MINUTES)
  if (v.closeAfterMinutes !== undefined)
    out.closeAfterMinutes =
      v.closeAfterMinutes === null
        ? null
        : intInRange(v.closeAfterMinutes, 'closeAfterMinutes', 2, MAX_IDLE_MINUTES)
  if (
    typeof out.sleepAfterMinutes === 'number' &&
    typeof out.closeAfterMinutes === 'number' &&
    out.closeAfterMinutes <= out.sleepAfterMinutes
  )
    throw new ValidationError('closeAfterMinutes', 'must be greater than sleepAfterMinutes')
  return out
}

/** Ảnh PNG 64×64 dạng data URL chỉ cỡ vài KB; chặn ở 200 000 ký tự cho chắc. */
export const MAX_ICON_DATA_URL = 200_000
const LUCIDE_ICON = /^lucide:[a-z0-9]+(?:-[a-z0-9]+)*$/
const PNG_DATA_URL = /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/

/**
 * Icon riêng của loại tài khoản: null (dùng icon tự động), `lucide:<tên-kebab>` (tối đa 64 ký tự tên)
 * hoặc `data:image/png;base64,…` (chỉ PNG, không SVG).
 */
export function validateTypeIcon(v: unknown, field = 'icon'): string | null {
  if (v === null) return null
  if (typeof v !== 'string') throw new ValidationError(field, 'must be a string or null')
  if (v.startsWith('lucide:')) {
    if (v.length > 'lucide:'.length + 64 || !LUCIDE_ICON.test(v)) {
      throw new ValidationError(field, 'must be lucide:<kebab-name>')
    }
    return v
  }
  if (v.length > MAX_ICON_DATA_URL || !PNG_DATA_URL.test(v)) {
    throw new ValidationError(field, 'must be a PNG data URL')
  }
  return v
}

/** Màu nền ô icon của loại: null hoặc `#rrggbb` (lưu chữ thường). */
export function validateIconBg(v: unknown, field = 'iconBg'): string | null {
  if (v === null) return null
  if (typeof v !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(v)) {
    throw new ValidationError(field, 'must be #rrggbb or null')
  }
  return v.toLowerCase()
}

/** Sửa hàng loạt: ít nhất một khóa; nhãn, ghi chú, phút ngủ/đóng như sửa một tài khoản. */
export function validateBulkAccountPatch(v: unknown): BulkAccountPatch {
  if (!isRecord(v)) throw new ValidationError('patch', 'must be an object')
  onlyKeys(v, ['addTags', 'removeTags', 'notes', 'alwaysOn', 'idle', 'typeId', 'proxyId'], 'patch')
  const out: BulkAccountPatch = {}
  if (v.addTags !== undefined) out.addTags = validateTags(v.addTags)
  if (v.removeTags !== undefined) out.removeTags = validateTags(v.removeTags)
  if (v.notes !== undefined) out.notes = validateNotes(v.notes)
  if (v.alwaysOn !== undefined) out.alwaysOn = validateBoolean(v.alwaysOn, 'alwaysOn')
  if (v.idle !== undefined) {
    if (v.idle === null) out.idle = null
    else {
      if (!isRecord(v.idle)) throw new ValidationError('idle', 'must be an object or null')
      onlyKeys(v.idle, ['sleepAfterMinutes', 'closeAfterMinutes'], 'idle')
      const sleepAfterMinutes = intInRange(
        v.idle.sleepAfterMinutes,
        'sleepAfterMinutes',
        1,
        MAX_IDLE_MINUTES,
      )
      const closeAfterMinutes = intInRange(
        v.idle.closeAfterMinutes,
        'closeAfterMinutes',
        2,
        MAX_IDLE_MINUTES,
      )
      if (closeAfterMinutes <= sleepAfterMinutes)
        throw new ValidationError('closeAfterMinutes', 'must be greater than sleepAfterMinutes')
      out.idle = { sleepAfterMinutes, closeAfterMinutes }
    }
  }
  if (v.typeId !== undefined) out.typeId = validateId(v.typeId, 'typeId')
  if (v.proxyId !== undefined)
    out.proxyId = v.proxyId === null ? null : validateId(v.proxyId, 'proxyId')
  if (Object.keys(out).length === 0) throw new ValidationError('patch', 'must change something')
  return out
}

/** Cột của bảng: bỏ khóa lạ và trùng, giữ thứ tự; không còn cột nào thì lỗi. */
export function validateAccountColumns(v: unknown): AccountColumnKey[] {
  if (!Array.isArray(v)) throw new ValidationError('columns', 'must be an array')
  const out: AccountColumnKey[] = []
  for (const item of v) if (isAccountColumnKey(item) && !out.includes(item)) out.push(item)
  if (out.length === 0) throw new ValidationError('columns', 'must contain a known column')
  return out
}

/** Lưu trang vào loại có sẵn hoặc loại mới. */
export function validateSaveTarget(v: unknown): SaveTarget {
  if (!isRecord(v)) throw new ValidationError('target', 'must be an object')
  if ('typeId' in v) {
    onlyKeys(v, ['typeId'], 'target')
    return { typeId: validateId(v['typeId'], 'typeId') }
  }
  onlyKeys(v, ['name', 'homeUrl'], 'target')
  return { name: text(v['name'], 'name', MAX_NAME), homeUrl: validateHomeUrl(v['homeUrl']) }
}

export function validateSaveAnswers(v: unknown): SaveAnswers {
  if (!isRecord(v)) throw new ValidationError('answers', 'must be an object')
  onlyKeys(v, ['signIn', 'account', 'move'], 'answers')
  const out: SaveAnswers = {}
  for (const key of ['signIn', 'move'] as const) {
    if (v[key] === undefined) continue
    if (v[key] !== true) throw new ValidationError(key, 'must be true')
    out[key] = true
  }
  if (v['account'] !== undefined)
    out.account = v['account'] === 'new' ? 'new' : validateId(v['account'], 'account')
  return out
}
