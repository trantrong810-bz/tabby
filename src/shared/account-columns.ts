// Danh sách cột của bảng quản lý tài khoản. CHỈ CLAUDE sửa file này.
import type { AccountColumnKey } from './types'

/** Mọi cột, theo thứ tự trong bộ chọn cột. */
export const ACCOUNT_COLUMN_KEYS: readonly AccountColumnKey[] = [
  'id',
  'nickname',
  'type',
  'username',
  'proxy',
  'museQuota',
  'museVideos',
  'museTasks',
  'tags',
  'notes',
  'status',
  'alwaysOn',
  'mcp',
  'cookies',
  'secrets',
  'memory',
  'createdAt',
  'updatedAt',
]

/** Cột hiện khi chưa lưu lựa chọn (một bộ chung cho cả bảng). */
export const DEFAULT_ACCOUNT_COLUMNS: readonly AccountColumnKey[] = [
  'id',
  'nickname',
  'type',
  'username',
  'proxy',
  'museQuota',
  'museVideos',
  'museTasks',
  'tags',
  'status',
  'alwaysOn',
  'mcp',
  'cookies',
  'memory',
  'createdAt',
]

export function isAccountColumnKey(v: unknown): v is AccountColumnKey {
  return typeof v === 'string' && (ACCOUNT_COLUMN_KEYS as readonly string[]).includes(v)
}

/** Khóa cột đọc từ dữ liệu đã lưu: `label` là tên cũ (trước 0.52) của `nickname`; khóa lạ → null. */
export function savedColumnKey(v: unknown): AccountColumnKey | null {
  const key = v === 'label' ? 'nickname' : v
  return isAccountColumnKey(key) ? key : null
}

/** Cột chỉ dành cho tài khoản muse.ai. */
export const MUSE_COLUMN_KEYS: readonly AccountColumnKey[] = [
  'museQuota',
  'museVideos',
  'museTasks',
]

/**
 * Cột có nghĩa với tài khoản này không. Bảng hiện hợp cột của mọi loại; ô của loại không có cột đó
 * hiện "Không có".
 */
export function columnAppliesTo(key: AccountColumnKey, isMuse: boolean): boolean {
  return isMuse || !MUSE_COLUMN_KEYS.includes(key)
}
