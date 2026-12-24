import { useEffect, useState } from 'react'
import type { MuseUsage } from '../../../shared/types'

/** Số liệu các tài khoản Muse theo id. Tải lại khi `accountKey` đổi (thêm, xóa tài khoản). */
export function useMuseUsage(accountKey: string): Readonly<Record<number, MuseUsage>> {
  const [usage, setUsage] = useState<Record<number, MuseUsage>>({})
  useEffect(() => {
    let alive = true
    const stop = window.api.onMuseUsage((next) =>
      setUsage((prev) => ({ ...prev, [next.accountId]: next })),
    )
    window.api
      .listMuseUsage()
      .then((list) => {
        if (alive) setUsage(Object.fromEntries(list.map((u) => [u.accountId, u])))
      })
      .catch(() => undefined)
    return () => {
      alive = false
      stop()
    }
  }, [accountKey])
  return usage
}
