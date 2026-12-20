// Cột đang hiện của bảng quản lý tài khoản, lưu theo loại trong bảng settings.
import { columnKeysFor, defaultColumnsFor, isAccountColumnKey } from '../shared/account-columns'
import type { AccountColumnKey } from '../shared/types'

const key = (typeId: number): string => `accountColumns.${typeId}`

/**
 * Chưa lưu, JSON hỏng hoặc không còn cột nào biết được thì trả cột mặc định của loại. Bỏ cột không
 * thuộc loại (cột Muse ở loại không phải muse.ai).
 */
export function readAccountColumns(
  get: (key: string) => string | null,
  typeId: number,
  homeUrl = '',
): AccountColumnKey[] {
  const allowed = columnKeysFor(homeUrl)
  const raw = get(key(typeId))
  if (raw !== null) {
    try {
      const value: unknown = JSON.parse(raw)
      if (Array.isArray(value)) {
        const out: AccountColumnKey[] = []
        for (const item of value)
          if (isAccountColumnKey(item) && allowed.includes(item) && !out.includes(item))
            out.push(item)
        if (out.length > 0) return out
      }
    } catch {
      // dùng mặc định
    }
  }
  return defaultColumnsFor(homeUrl)
}

/** `keys` đã qua validateAccountColumns. */
export function writeAccountColumns(
  set: (key: string, value: string) => void,
  typeId: number,
  keys: AccountColumnKey[],
): AccountColumnKey[] {
  set(key(typeId), JSON.stringify(keys))
  return [...keys]
}
