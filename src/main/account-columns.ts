// Cột đang hiện của bảng quản lý tài khoản: một bộ chung cho cả bảng, lưu trong bảng settings.
// (Trước 0.28 mỗi loại một bộ, khóa `accountColumns.<id>`; bảng không còn chia theo loại nên bỏ qua.)
import { DEFAULT_ACCOUNT_COLUMNS, isAccountColumnKey } from '../shared/account-columns'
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
        for (const item of value)
          if (isAccountColumnKey(item) && !out.includes(item)) out.push(item)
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
