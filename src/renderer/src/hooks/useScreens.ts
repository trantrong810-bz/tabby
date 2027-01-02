import { useCallback, useEffect, useState } from 'react'

/** Màn đang thay vùng trang web. Mỗi lúc chỉ có một màn. */
export type Screen =
  | {
      kind: 'accounts'
      /** Mở từ số tài khoản ở màn Quản lý proxy: lọc sẵn theo proxy đó. */
      proxyId?: number
      /** "Chọn tất cả kết quả" ở Ctrl+K, "Tới quản lý tài khoản" ở thanh bên: chọn sẵn `ids`; `only` thì chỉ hiện chúng. */
      search?: { text: string; ids: number[]; only: boolean }
    }
  /** `selectId`: mở từ proxy của một tài khoản, chọn sẵn dòng đó. */
  | { kind: 'proxies'; selectId: number | null }
  /** `accountId`: "Xem lịch sử" của một tài khoản; null là mọi thông báo. */
  | { kind: 'notifications'; accountId: number | null }
  /** Các tiện ích đang mở, tab nào đang xem: `useUtilities`. */
  | { kind: 'utilities' }

export interface Screens {
  /** null: đang ở vùng trang web. */
  screen: Screen | null
  /** Tăng mỗi lần mở kèm mục chọn sẵn: làm `key` của màn, để màn đang mở dựng lại với mục mới. */
  picks: number
  /** Mở màn này, thay màn đang mở. */
  open: (screen: Screen) => void
  /** Về vùng trang web. */
  close: () => void
  /** Mở màn Quản lý tài khoản với các tài khoản này được chọn sẵn; bỏ bộ lọc để thấy đủ; `only`: chỉ hiện chúng. */
  manageAccounts: (ids: number[], text?: string, only?: boolean) => void
}

export function useScreens(): Screens {
  const [screen, setScreen] = useState<Screen | null>(null)
  const [picks, setPicks] = useState(0)
  const open = useCallback((next: Screen): void => {
    setScreen(next)
    const picked =
      next.kind === 'accounts' ? next.search : next.kind === 'proxies' ? next.selectId : null
    if (picked != null) setPicks((n) => n + 1)
  }, [])
  const close = useCallback(() => setScreen(null), [])
  const manageAccounts = useCallback(
    (ids: number[], text = '', only = false) =>
      open({ kind: 'accounts', search: { text, ids, only } }),
    [open],
  )
  // Các màn bảng có thanh đáy (số đang chọn, "Chọn tất cả"): bảng nổi của AI nằm trên thanh đó.
  const hasBottomBar = screen !== null && screen.kind !== 'utilities'
  useEffect(() => {
    void window.api.raiseAiPanel(hasBottomBar).catch(() => undefined)
  }, [hasBottomBar])
  return { screen, picks, open, close, manageAccounts }
}
