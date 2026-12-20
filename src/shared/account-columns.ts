// Danh sách cột của bảng quản lý tài khoản. CHỈ CLAUDE sửa file này.
import { isMuseHome } from './muse-usage'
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
  'museUsage',
  'museCredit',
]

/** Cột chỉ có ở loại muse.ai. */
export const MUSE_COLUMN_KEYS: readonly AccountColumnKey[] = ['museUsage', 'museCredit']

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

/** Cột chọn được cho loại có trang chủ `homeUrl` (cột Muse chỉ có ở loại muse.ai). */
export function columnKeysFor(homeUrl: string): AccountColumnKey[] {
  const muse = isMuseHome(homeUrl)
  return ACCOUNT_COLUMN_KEYS.filter((key) => muse || !MUSE_COLUMN_KEYS.includes(key))
}

/** Cột mặc định của loại: loại muse.ai hiện thêm 2 cột Muse. */
export function defaultColumnsFor(homeUrl: string): AccountColumnKey[] {
  return isMuseHome(homeUrl)
    ? [...DEFAULT_ACCOUNT_COLUMNS, ...MUSE_COLUMN_KEYS]
    : [...DEFAULT_ACCOUNT_COLUMNS]
}
