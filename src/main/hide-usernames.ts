// Che tên đăng nhập trong dữ liệu trả cho AI qua MCP (kể cả chữ đọc từ trang web).

export const HIDDEN_USERNAME = '[hidden username]'
/** Tên ngắn hơn thế này dễ trùng chữ thường gặp, không che. */
export const MIN_LENGTH = 3

/** Ký tự đặc biệt của regex (không gồm `-` và `@` vì không được escape với cờ `u`). */
const REGEXP_SPECIALS = /[\\^$.*+?()[\]{}|/]/g
/** Ngay trước tên: không dính chữ/số, hoặc đứng liền sau một escape `%XX`. */
const BEFORE_NAME = '(?:(?<![\\p{L}\\p{N}])|(?<=%[0-9A-Fa-f]{2}))'
const AFTER_NAME = '(?![\\p{L}\\p{N}])'

function escapeLiteral(text: string): string {
  return text.replace(REGEXP_SPECIALS, '\\$&')
}

function isPlainObject(value: object): boolean {
  return Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null
}

function scrub(value: unknown, pattern: RegExp): unknown {
  if (typeof value === 'string') return value.replace(pattern, HIDDEN_USERNAME)
  if (Array.isArray(value)) {
    const items = value as unknown[]
    return items.map((item) => scrub(item, pattern))
  }
  if (typeof value === 'object' && value !== null && isPlainObject(value)) {
    const source = value as Record<string, unknown>
    const copy: Record<string, unknown> = {}
    for (const key of Object.keys(source)) copy[key] = scrub(source[key], pattern)
    return copy
  }
  return value
}

/** Hàm trả bản sao của giá trị, mọi tên đăng nhập trong chuỗi đã bị thay. */
export function usernameHider(usernames: readonly string[]): (value: unknown) => unknown {
  const variants = new Set<string>()
  for (const username of usernames) {
    const name = username.trim()
    if (name.length < MIN_LENGTH) continue
    variants.add(name)
    try {
      variants.add(encodeURIComponent(name))
    } catch {
      // Tên chứa nửa ký tự emoji: không có dạng mã hóa trong link.
    }
  }
  if (variants.size === 0) return (value) => value

  const literals = [...variants]
    .sort((a, b) => b.length - a.length)
    .map(escapeLiteral)
    .join('|')
  const pattern = new RegExp(`${BEFORE_NAME}(?:${literals})${AFTER_NAME}`, 'giu')

  return (value) => scrub(value, pattern)
}
