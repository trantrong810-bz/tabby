import type { TFunction } from 'i18next'
import type { Account } from '../../shared/types'
import type { MenuEntry } from './components/MenuList'

export interface BrowserMenuHandlers {
  /** Mở màn Quản lý tài khoản, chọn sẵn các tài khoản này. */
  onManage: (accounts: Account[]) => void
  onOpen: (account: Account) => void
  onClose: (accounts: Account[]) => void
  onSetAlwaysOn: (accounts: Account[], alwaysOn: boolean) => void
}

/**
 * Menu chuột phải của trình duyệt ở thanh bên. Chủ dự án chốt 2026-12-23: chỉ bốn mục này; sửa và xóa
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
