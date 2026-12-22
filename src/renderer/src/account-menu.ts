import type { TFunction } from 'i18next'
import type { Account } from '../../shared/types'
import type { MenuEntry } from './components/MenuList'

export interface AccountMenuHandlers {
  onOpen: (account: Account) => void
  onTurnOn?: (account: Account) => void
  onEdit: (account: Account) => void
  onCloseTab?: (account: Account) => void
  onToggleAlwaysOn?: (account: Account) => void
  onDelete: (account: Account) => void
}

/**
 * Menu thao tác với một tài khoản, dùng chung cho menu chuột phải/⋯ ở thanh bên và nút ⋯ trong bảng
 * Quản lý tài khoản, để hai nơi luôn có cùng mục, cùng thứ tự, cùng chữ (rà soát giao diện đợt 3,
 * mục 8). "Bật" (mở chạy nền) chỉ có khi tài khoản chưa mở; "Đi tới" mở và chuyển sang; "Đóng tab" chỉ
 * có khi đang mở. Giữ nguyên chữ Bật/Đi tới/Sửa (chủ dự án chốt 2026-12-21: khác nghĩa, không gộp).
 */
export function accountMenuItems(
  t: TFunction,
  account: Account,
  isOpen: boolean,
  h: AccountMenuHandlers,
): MenuEntry[] {
  const items: MenuEntry[] = []
  if (!isOpen && h.onTurnOn) {
    const turnOn = h.onTurnOn
    items.push({ label: t('accounts.turnOn'), onSelect: () => turnOn(account) })
  }
  items.push({ label: t('accounts.goTo'), onSelect: () => h.onOpen(account) })
  items.push({ label: t('common.edit'), onSelect: () => h.onEdit(account) })
  if (isOpen && h.onCloseTab) {
    const closeTab = h.onCloseTab
    items.push({ label: t('sidebar.closeTab'), onSelect: () => closeTab(account) })
  }
  if (h.onToggleAlwaysOn) {
    const toggle = h.onToggleAlwaysOn
    items.push({
      label: account.alwaysOn ? t('accounts.alwaysOnOff') : t('accounts.alwaysOnOn'),
      onSelect: () => toggle(account),
    })
  }
  items.push({ label: t('common.delete'), onSelect: () => h.onDelete(account), danger: true })
  return items
}
