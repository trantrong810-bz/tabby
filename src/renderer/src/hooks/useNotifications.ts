import { useCallback, useEffect, useRef, useState } from 'react'
import type { ActivityItem } from '../../../shared/activity'
import type { AlertItem } from '../../../shared/alerts'
import type { Account, ProxyServer } from '../../../shared/types'
import { activityDestination } from '../activity-text'
import type { UtilityId } from '../utilities'
import { useActivity } from './useActivity'
import { useAlerts } from './useAlerts'
import type { Screens } from './useScreens'

/** Số thông báo mới nhất trong bảng thả xuống; cũ hơn thì xem ở "Xem tất cả thông báo". */
const PANEL_ITEMS = 50
/** Nút chuông ở cột tính năng. */
const BELL = '[data-feature="notifications"]'

export interface NotificationsOptions {
  accounts: Account[]
  proxies: ProxyServer[]
  screens: Screens
  openTrash: () => void
  /** Đóng Cài đặt, Tải về, Thùng rác trước khi tới chỗ của thông báo. Hàm giữ nguyên giữa các lần vẽ. */
  closeDialogs: () => void
  openUtility: (id: UtilityId) => void
}

/** Chuông thông báo (docs/plans/chuong-thong-bao.md): bảng thả xuống, số chưa xem và nơi mỗi thông báo dẫn tới. */
export function useNotifications({
  accounts,
  proxies,
  screens: { open: openScreen, close: closeScreens, manageAccounts },
  openTrash,
  closeDialogs,
  openUtility,
}: NotificationsOptions) {
  const [open, setOpen] = useState(false)
  const activityPage = useActivity(PANEL_ITEMS)
  const alertsPage = useAlerts()
  /** Số trên chuông: cảnh báo mới và việc AI làm từ lần mở bảng trước. */
  const unseen = (activityPage?.unseen ?? 0) + (alertsPage?.unseen ?? 0)
  // Đang mở bảng mà có việc mới thì cũng là đã thấy.
  const newWhileOpen = open && unseen > 0
  useEffect(() => {
    if (newWhileOpen) void window.api.markActivitySeen().catch(() => undefined)
  }, [newWhileOpen])
  useEffect(() => {
    if (!open) return
    const close = (event: Event): void => {
      if (!(event.target as Element | null)?.closest?.(`.noti-panel, .menu-list, ${BELL}`))
        setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  const close = useCallback(() => setOpen(false), [])
  const openProxyScreen = (selectId: number | null): void =>
    openScreen({ kind: 'proxies', selectId })
  const here = {
    accountIds: new Set(accounts.map((a) => a.id)),
    proxyIds: new Set(proxies.map((p) => p.id)),
  }
  const toggle = (): void => {
    if (!open) void window.api.markActivitySeen().catch(() => undefined)
    setOpen(!open)
  }
  const setRead = (ids: number[] | null, read: boolean): void => {
    if (ids?.length !== 0) void window.api.setActivityRead(ids, read).catch(() => undefined)
  }
  const remove = (id: number): void => {
    void window.api.removeActivity(id).catch(() => undefined)
  }
  const openActivity = (item: ActivityItem): void => {
    setOpen(false)
    if (!item.read) setRead([item.id], true)
    const to = activityDestination(item, here)
    if (to?.kind === 'accounts') manageAccounts(to.ids, '', to.ids.length > 1)
    else if (to?.kind === 'proxies') openProxyScreen(to.id)
    else if (to?.kind === 'trash') openTrash()
    else if (to?.kind === 'utility') openUtility(to.id)
  }
  /** Tới proxy có cảnh báo, hoặc mở tài khoản bị đăng xuất để đăng nhập lại. */
  const openAlert = ({ kind, targetId }: Pick<AlertItem, 'kind' | 'targetId'>): void => {
    setOpen(false)
    if (kind !== 'signedOut') return openProxyScreen(targetId)
    closeScreens()
    void window.api.openTab(targetId).catch(() => undefined)
  }
  // Bấm thông báo Windows: đóng hộp thoại đang mở rồi tới đúng chỗ.
  const openAlertRef = useRef(openAlert)
  useEffect(() => {
    openAlertRef.current = openAlert
  })
  useEffect(
    () =>
      window.api.onOpenAlert((alert) => {
        closeDialogs()
        if (alert) return openAlertRef.current(alert)
        void window.api.markActivitySeen().catch(() => undefined)
        setOpen(true)
      }),
    [closeDialogs],
  )

  /** Màn "Xem tất cả"; `accountId`: "Xem lịch sử" của một tài khoản. */
  const showAll = (accountId: number | null): void => {
    setOpen(false)
    openScreen({ kind: 'notifications', accountId })
  }
  return {
    open,
    unseen,
    items: activityPage?.items ?? null,
    alerts: alertsPage?.items,
    toggle,
    close,
    /** Đóng bảng bằng phím hoặc nút X: con trỏ về lại nút chuông. */
    closeToBell: (): void => {
      setOpen(false)
      document.querySelector<HTMLElement>(BELL)?.focus()
    },
    showAll,
    openAlert,
    dismissAlert: (item: AlertItem): void => {
      void window.api.dismissAlert(item.kind, item.targetId).catch(() => undefined)
    },
    openActivity,
    setRead,
    remove,
    canOpen: (item: ActivityItem): boolean => activityDestination(item, here) !== null,
  }
}

export type Notifications = ReturnType<typeof useNotifications>
