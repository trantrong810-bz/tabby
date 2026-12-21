import type { Account } from './types'

/**
 * Tên hiện cho người dùng: `#ID (tên hiển thị) - tên đăng nhập` (dấu # để nhận ra đó là ID), bỏ phần nào trống.
 * Ví dụ: `#12 (Shop A) - a@x.vn`, `#12 - a@x.vn`, `#12 (Shop A)`, `#12`.
 */
export function accountDisplayName(a: Pick<Account, 'id' | 'label' | 'username'>): string {
  let name = `#${a.id}`
  if (a.label !== '') name += ` (${a.label})`
  if (a.username) name += ` - ${a.username}`
  return name
}

/**
 * Tên ngắn khi chỗ hiện hẹp (thanh hoàn tác ở thanh bên): `#ID (tên hiển thị)`; không có tên hiển thị
 * thì dùng tên đầy đủ (`#ID - tên đăng nhập` hoặc `#ID`).
 */
export function accountShortName(a: Pick<Account, 'id' | 'label' | 'username'>): string {
  return a.label !== '' ? `#${a.id} (${a.label})` : accountDisplayName(a)
}
