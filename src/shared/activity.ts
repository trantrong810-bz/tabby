// Nhật ký thêm, sửa, xóa cho chuông thông báo (docs/plans/chuong-thong-bao.md). CHỈ CLAUDE sửa file này.
// Không bao giờ có giá trị cookie, mật khẩu, tên đăng nhập: chỉ tên trường và số lượng.

/** Ai làm: người dùng trên app, hay AI qua MCP. */
export type ActivityActor = 'user' | 'ai'
/**
 * `cookie`: cookie của tài khoản (`targetIds` là id tài khoản). `video`: lượt tải của tiện ích Tải video;
 * `utility`: tải bộ công cụ của một tiện ích (`targetIds` là [1], `name` là tên tiện ích).
 */
export type ActivityKind = 'account' | 'proxy' | 'cookie' | 'video' | 'utility'
/** Trạng thái việc chạy nền: luôn là thông báo chưa đọc, kể cả việc người dùng đặt. */
export const isStatusKind = (kind: ActivityKind): boolean => kind === 'video' || kind === 'utility'
/** `delete` của tài khoản là chuyển vào Thùng rác; `purge` là xóa vĩnh viễn; `done`, `failed`: việc chạy nền. */
export type ActivityAction =
  'create' | 'update' | 'delete' | 'restore' | 'purge' | 'done' | 'failed'
export type ActivityField =
  | 'nickname'
  | 'username'
  | 'password'
  | 'totp'
  | 'notes'
  | 'tags'
  | 'type'
  | 'proxy'
  | 'alwaysOn'
  | 'idle'
  | 'mcp'
  | 'name'
  | 'protocol'
  | 'host'
  | 'port'
  | 'expiresOn'

/** Một việc vừa làm. Làm hàng loạt là một việc với nhiều `targetIds`. */
export interface ActivityEntry {
  actor: ActivityActor
  kind: ActivityKind
  action: ActivityAction
  /** Id tài khoản hoặc proxy, không trùng. */
  targetIds: number[]
  /** Tên lúc đó (tên gợi nhớ hoặc tên proxy) khi chỉ có một; '' khi nhiều hoặc không có tên. */
  name: string
  /** Tên loại tài khoản khi mọi tài khoản cùng một loại, còn lại null. */
  typeName: string | null
  /** Các trường đã sửa (chỉ `update`), còn lại []. */
  fields: ActivityField[]
  /** Số cookie (chỉ `cookie`), còn lại null. */
  amount: number | null
}

export interface ActivityItem extends ActivityEntry {
  id: number
  at: string
  /** Việc của người dùng coi như đã đọc sẵn, trừ trạng thái việc chạy nền. */
  read: boolean
}

export interface ActivityQuery {
  /** 1–`ACTIVITY_MAX_LIMIT`. */
  limit: number
  /** Chỉ các việc về tài khoản này (kể cả cookie của nó); null = tất cả. */
  accountId: number | null
}

export interface ActivityPage {
  /** Mới nhất trước. */
  items: ActivityItem[]
  /** Số việc AI làm và việc chạy nền vừa xong từ lần mở bảng thông báo trước (số trên chuông). */
  unseen: number
}

export const ACTIVITY_MAX_LIMIT = 5000
