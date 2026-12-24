// Cột đang hiện của bảng quản lý tài khoản: một bộ chung cho cả bảng, lưu trong bảng settings.
// (Trước 0.28 mỗi loại một bộ, khóa `accountColumns.<id>`; bảng không còn chia theo loại nên bỏ qua.)
import { DEFAULT_ACCOUNT_COLUMNS, savedColumnKey } from '../shared/account-columns'
import type { AccountColumnKey } from '../shared/types'

const KEY = 'accountColumns'

/** Chưa lưu, JSON hỏng hoặc không còn cột nào biết được thì trả cột mặc định. */
export function readAccountColumns(get: (key: string) => string | null): AccountColumnKey[] {
  const raw = get(KEY)
  if (raw !== null) {
    try {
      const value: unknown = JSON.parse(raw)
      if (Array.isArray(value)) {
        const out: AccountColumnKey[] = []
        for (const item of value) {
          const key = savedColumnKey(item)
          if (key !== null && !out.includes(key)) out.push(key)
        }
        if (out.length > 0) return out
      }
    } catch {
      // dùng mặc định
    }
  }
  return [...DEFAULT_ACCOUNT_COLUMNS]
}

/** `keys` đã qua validateAccountColumns. */
export function writeAccountColumns(
  set: (key: string, value: string) => void,
  keys: AccountColumnKey[],
): AccountColumnKey[] {
  set(KEY, JSON.stringify(keys))
  return [...keys]
}

const PROXY_ADDED_KEY = 'accountColumns.proxyAdded'

/**
 * Bản 0.34 thêm cột Proxy: bảng đã lưu cột riêng thì chèn cột Proxy sau "Tên đăng nhập" một lần
 * (người dùng ẩn đi sau đó thì không chèn lại).
 */
export function addProxyColumnOnce(
  get: (key: string) => string | null,
  set: (key: string, value: string) => void,
): void {
  if (get(PROXY_ADDED_KEY) !== null) return
  set(PROXY_ADDED_KEY, '1')
  if (get(KEY) === null) return
  const keys = readAccountColumns(get)
  if (keys.includes('proxy')) return
  const at = keys.indexOf('username')
  keys.splice(at >= 0 ? at + 1 : keys.length, 0, 'proxy')
  writeAccountColumns(set, keys)
}
