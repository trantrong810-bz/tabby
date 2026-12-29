import type { TFunction } from 'i18next'
import type { Account } from '../../shared/types'
import type { MenuEntry } from './components/MenuList'

export interface AccountMenuHandlers {
  onOpen: (account: Account) => void
  /** Đưa tài khoản vào trình duyệt đang xem (chỉ một tài khoản). */
  onOpenHere?: (account: Account) => void
  onTurnOn?: (accounts: Account[]) => void
  /** Một tài khoản: hộp Sửa; nhiều: hộp sửa hàng loạt. */
  onEdit: (accounts: Account[]) => void
  onCloseTab?: (accounts: Account[]) => void
  onSetAlwaysOn?: (accounts: Account[], alwaysOn: boolean) => void
  /** Cho / không cho AI sử dụng các tài khoản (chỉ bảng). */
  onSetMcp?: (accounts: Account[], enabled: boolean) => void
  /** Đọc lại hạn mức, hoặc Video và Tác vụ, của các tài khoản Muse trong nhóm đang chọn (chỉ bảng). */
  onReadMuse?: (accounts: Account[]) => void
  onReadMuseChats?: (accounts: Account[]) => void
  isMuse?: (account: Account) => boolean
  /** Xem lịch sử của một tài khoản (chỉ một tài khoản đang chọn). */
  onHistory?: (account: Account) => void
  onDelete: (accounts: Account[]) => void
  /** Mở proxy của tài khoản ở màn Quản lý proxy (chỉ bảng, chỉ một tài khoản có proxy). */
  onOpenProxy?: (proxyId: number) => void
  /** Xuất ra CSV (chỉ bảng Quản lý tài khoản). */
  onExport?: (accounts: Account[]) => void
}

/**
 * Menu chuột phải của tài khoản ở bảng Quản lý tài khoản (thanh bên có menu riêng, `browser-menu.ts`).
 * Đang chọn nhiều thì menu tác dụng lên cả nhóm và ghi rõ số lượng
 * (sửa giao diện đợt 4, mục 7A). "Bật" (chạy nền) chỉ có khi còn tài khoản chưa mở; "Đi tới" chỉ có khi
 * chọn một; "Đóng tab" chỉ có khi có tab đang mở. Chia nhóm bằng kẻ ngang, mục ít dùng nằm trong
 * "Hiện thêm lựa chọn" (`docs/plans/muse-dem-theo-chat.md`).
 */
export function accountMenuItems(
  t: TFunction,
  accounts: readonly Account[],
  isOpen: (id: number) => boolean,
  h: AccountMenuHandlers,
): MenuEntry[] {
  const first = accounts[0]
  if (!first) return []
  const single = accounts.length === 1
  const all = [...accounts]
  const closed = all.filter((a) => !isOpen(a.id))
  const open = all.filter((a) => isOpen(a.id))
  const {
    onTurnOn,
    onCloseTab,
    onSetAlwaysOn,
    onSetMcp,
    onOpenProxy,
    onExport,
    onHistory,
    onOpenHere,
  } = h

  const go: MenuEntry[] = []
  if (closed.length > 0 && onTurnOn)
    go.push({
      label: single ? t('accounts.turnOn') : t('accounts.menu.turnOn', { count: closed.length }),
      onSelect: () => onTurnOn(closed),
    })
  if (single) go.push({ label: t('accounts.goTo'), onSelect: () => h.onOpen(first) })
  if (single && onOpenHere)
    go.push({ label: t('accounts.openHere'), onSelect: () => onOpenHere(first) })
  if (open.length > 0 && onCloseTab)
    go.push({
      label: single ? t('sidebar.closeTab') : t('accounts.menu.closeTab', { count: open.length }),
      onSelect: () => onCloseTab(open),
    })

  const edit: MenuEntry = {
    label: single ? t('common.edit') : t('accounts.menu.edit', { count: all.length }),
    onSelect: () => h.onEdit(all),
  }

  const { onReadMuse, onReadMuseChats } = h
  const muse = h.isMuse ? all.filter(h.isMuse) : []
  const count = muse.length
  const read: MenuEntry[] = []
  if (count > 0 && onReadMuseChats)
    read.push({
      label:
        count === 1 ? t('accounts.menu.readChats') : t('accounts.menu.readChatsMany', { count }),
      onSelect: () => onReadMuseChats(muse),
    })
  if (count > 0 && onReadMuse)
    read.push({
      label: count === 1 ? t('accounts.menu.readMuse') : t('accounts.menu.readMuseMany', { count }),
      onSelect: () => onReadMuse(muse),
    })

  const more: MenuEntry[] = []
  if (onSetAlwaysOn) {
    const on = all.every((a) => a.alwaysOn)
    more.push({
      label: on ? t('accounts.alwaysOnOff') : t('accounts.alwaysOnOn'),
      onSelect: () => onSetAlwaysOn(all, !on),
    })
  }
  if (onSetMcp) {
    const on = all.every((a) => a.mcpEnabled)
    more.push({
      label: on ? t('accounts.mcpOff') : t('accounts.mcpOn'),
      onSelect: () => onSetMcp(all, !on),
    })
  }
  const proxyId = first.proxyId
  if (single && proxyId !== null && onOpenProxy)
    more.push({ label: t('accounts.menu.openProxy'), onSelect: () => onOpenProxy(proxyId) })
  if (single && onHistory)
    more.push({ label: t('accounts.menu.history'), onSelect: () => onHistory(first) })
  if (onExport)
    more.push({
      label: t('accounts.menu.export', { count: all.length }),
      onSelect: () => onExport(all),
    })

  const remove: MenuEntry = {
    label: single ? t('common.delete') : t('accounts.menu.delete', { count: all.length }),
    onSelect: () => h.onDelete(all),
    danger: true,
  }
  const rare: MenuEntry[] =
    more.length > 0
      ? [{ label: t('accounts.menu.more'), onSelect: () => undefined, children: more }]
      : []
  return [go, [edit], read, rare, [remove]]
    .filter((group) => group.length > 0)
    .flatMap((group, g) =>
      group.map((item, i) => (g > 0 && i === 0 ? { ...item, separator: true } : item)),
    )
}
