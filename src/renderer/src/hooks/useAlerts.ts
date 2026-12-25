import { useEffect, useState } from 'react'
import type { AlertsPage } from '../../../shared/alerts'

/** Cảnh báo "Cần xử lý", tự tải lại khi main báo có thay đổi; null khi chưa tải xong. */
export function useAlerts(): AlertsPage | null {
  const [page, setPage] = useState<AlertsPage | null>(null)

  useEffect(() => {
    let cancelled = false
    let latest = 0
    const load = (): void => {
      latest += 1
      const ticket = latest
      void window.api
        .getAlerts()
        .then((next) => {
          if (!cancelled && ticket === latest) setPage(next)
        })
        // Giữ bản cũ; lần đổi sau sẽ tải lại.
        .catch(() => undefined)
    }
    load()
    const unsubscribe = window.api.onAlertsChanged(load)
    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [])

  return page
}
