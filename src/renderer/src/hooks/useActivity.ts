import { useEffect, useState } from 'react'
import type { ActivityPage } from '../../../shared/activity'

/** Thông báo mới nhất (hoặc của một tài khoản), tự tải lại khi main báo có thay đổi. */
export function useActivity(limit: number, accountId: number | null = null): ActivityPage | null {
  const [page, setPage] = useState<ActivityPage | null>(null)

  useEffect(() => {
    let cancelled = false
    let latest = 0
    const load = (): void => {
      latest += 1
      const ticket = latest
      void window.api
        .getActivity({ limit, accountId })
        .then((next) => {
          if (!cancelled && ticket === latest) setPage(next)
        })
        // Giữ bản cũ; lần đổi sau sẽ tải lại.
        .catch(() => undefined)
    }
    load()
    const unsubscribe = window.api.onActivityChanged(load)
    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [limit, accountId])

  return page
}
