import { useEffect, useState } from 'react'
import type { ProxyServer } from '../../../shared/types'

/** Danh sách proxy dùng chung; tự tải lại khi main báo đổi (thêm/sửa/xóa/kiểm tra, đổi tài khoản). */
export function useProxies(): { proxies: ProxyServer[] } {
  const [proxies, setProxies] = useState<ProxyServer[]>([])

  useEffect(() => {
    let cancelled = false
    const load = (): void => {
      void window.api
        .listProxies()
        .then((list) => {
          if (!cancelled) setProxies(list)
        })
        // Giữ danh sách cũ; lần đổi sau sẽ tải lại.
        .catch(() => undefined)
    }
    load()
    const unsubscribe = window.api.onProxiesChanged(load)
    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [])

  return { proxies }
}
