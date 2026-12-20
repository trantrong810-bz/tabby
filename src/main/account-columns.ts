// Cột đang hiện của bảng quản lý tài khoản, lưu theo loại trong bảng settings.
import { DEFAULT_ACCOUNT_COLUMNS, isAccountColumnKey } from '../shared/account-columns'
import type { AccountColumnKey } from '../shared/types'

const key = (typeId: number): string => `accountColumns.${typeId}`

/** Chưa lưu, JSON hỏng hoặc không còn cột nào biết được thì trả cột mặc định. */
export function readAccountColumns(
  get: (key: string) => string | null,
  typeId: number,
): AccountColumnKey[] {
  const raw = get(key(typeId))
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
  typeId: number,
  keys: AccountColumnKey[],
): AccountColumnKey[] {
  set(key(typeId), JSON.stringify(keys))
  return [...keys]
}
