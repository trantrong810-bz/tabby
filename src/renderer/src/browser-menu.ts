import type { TFunction } from 'i18next'
import type { Account } from '../../shared/types'
import type { MenuEntry } from './components/MenuList'

export interface BrowserMenuHandlers {
  /** Mở màn Quản lý tài khoản, chọn sẵn các tài khoản này. */
  onManage: (accounts: Account[]) => void
  onOpen: (account: Account) => void
  /** Đưa tài khoản vào trình duyệt đang xem; không có khi nó đã ở đó hoặc chưa xem trình duyệt nào. */
  onOpenHere?: (account: Account) => void
  onClose: (accounts: Account[]) => void
  onSetAlwaysOn: (accounts: Account[], alwaysOn: boolean) => void
  /** Đặt tên trình duyệt chứa tài khoản; không có khi trình duyệt có dòng riêng. */
  onRename?: () => void
}

/**
 * Menu chuột phải của trình duyệt ở thanh bên. Chủ dự án chốt 2026-12-23: chỉ bốn mục này (2026-12-29 thêm
 * "Mở trong trình duyệt đang xem" và "Đặt tên trình duyệt"); sửa và xóa
 * tài khoản làm ở màn Quản lý tài khoản. Đang chọn nhiều thì tác dụng lên cả nhóm.
 */
export function browserMenuItems(
  t: TFunction,
  accounts: readonly Account[],
  handlers: BrowserMenuHandlers,
): MenuEntry[] {
  const first = accounts[0]
  if (!first) return []
  const single = accounts.length === 1
  const { onOpenHere, onRename } = handlers
  const allAlwaysOn = accounts.every((account) => account.alwaysOn)
  const items: MenuEntry[] = [
    {
      label: t('sidebar.menu.manage'),
      onSelect: () => handlers.onManage([...accounts]),
    },
  ]
  if (single) {
    items.push({
      label: t('accounts.goTo'),
      onSelect: () => handlers.onOpen(first),
    })
    if (onOpenHere) items.push({ label: t('accounts.openHere'), onSelect: () => onOpenHere(first) })
    if (onRename) items.push({ label: t('sidebar.menu.rename'), onSelect: onRename })
  }
  items.push({
    label: single
      ? t('sidebar.menu.close')
      : t('sidebar.menu.closeMany', { count: accounts.length }),
    onSelect: () => handlers.onClose([...accounts]),
  })
  items.push({
    label: allAlwaysOn ? t('accounts.alwaysOnOff') : t('accounts.alwaysOnOn'),
    onSelect: () => handlers.onSetAlwaysOn([...accounts], !allAlwaysOn),
  })
  return items
}
