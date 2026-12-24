import type { Account } from './types'

/**
 * Tên hiện cho người dùng: `#ID (tên gợi nhớ) - tên đăng nhập` (dấu # để nhận ra đó là ID), bỏ phần nào trống.
 * Ví dụ: `#12 (Shop A) - a@x.vn`, `#12 - a@x.vn`, `#12 (Shop A)`, `#12`.
 */
export function accountDisplayName(a: Pick<Account, 'id' | 'nickname' | 'username'>): string {
  let name = `#${a.id}`
  if (a.nickname !== '') name += ` (${a.nickname})`
  if (a.username) name += ` - ${a.username}`
  return name
}

/**
 * Tên ngắn khi chỗ hiện hẹp (thanh hoàn tác ở thanh bên): `#ID (tên gợi nhớ)`; không có tên gợi nhớ
 * thì dùng tên đầy đủ (`#ID - tên đăng nhập` hoặc `#ID`).
 */
export function accountShortName(a: Pick<Account, 'id' | 'nickname' | 'username'>): string {
  return a.nickname !== '' ? `#${a.id} (${a.nickname})` : accountDisplayName(a)
}
