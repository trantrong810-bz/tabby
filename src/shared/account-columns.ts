// Danh sách cột của bảng quản lý tài khoản. CHỈ CLAUDE sửa file này.
import type { AccountColumnKey } from './types'

/** Mọi cột, theo thứ tự trong bộ chọn cột. */
export const ACCOUNT_COLUMN_KEYS: readonly AccountColumnKey[] = [
  'id',
  'label',
  'username',
  'tags',
  'notes',
  'status',
  'alwaysOn',
  'cookies',
  'secrets',
  'memory',
  'updatedAt',
]

/** Cột hiện khi loại chưa lưu lựa chọn. */
export const DEFAULT_ACCOUNT_COLUMNS: readonly AccountColumnKey[] = [
  'id',
  'label',
  'username',
  'tags',
  'status',
  'alwaysOn',
  'cookies',
  'memory',
]

export function isAccountColumnKey(v: unknown): v is AccountColumnKey {
  return typeof v === 'string' && (ACCOUNT_COLUMN_KEYS as readonly string[]).includes(v)
}
