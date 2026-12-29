import { useEffect, useState } from 'react'
import type { TabsSnapshot } from '../../../shared/types'

/**
 * Trạng thái tab từ main: nạp `window.api.listTabs()` lúc đầu, rồi cập nhật theo
 * `window.api.onTabsChanged`; hủy đăng ký khi unmount. Trước khi nạp xong: { tabs: [], activeId: null }.
 */
export function useTabs(): TabsSnapshot {
  const [snapshot, setSnapshot] = useState<TabsSnapshot>({
    tabs: [],
    activeId: null,
    pageOrder: [],
  })

  useEffect(() => {
    let cancelled = false

    const unsubscribe = window.api.onTabsChanged((next) => {
      if (!cancelled) setSnapshot(next)
    })

    void window.api
      .listTabs()
      .then((next) => {
        if (!cancelled) setSnapshot(next)
      })
      .catch(() => undefined)

    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [])

  return snapshot
}
