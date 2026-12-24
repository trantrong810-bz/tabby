import { useEffect, useState } from 'react'
import type { AiActivitySnapshot } from '../../../shared/types'

/**
 * AI đang dùng tab nào, từ main: nạp `window.api.getAiActivity()` lúc đầu, rồi cập nhật theo
 * `window.api.onAiActivity`; hủy đăng ký khi unmount. Trước khi nạp xong: { tabs: [], shownId: null }.
 */
export function useAiActivity(): AiActivitySnapshot {
  const [snapshot, setSnapshot] = useState<AiActivitySnapshot>({ tabs: [], shownId: null })

  useEffect(() => {
    let cancelled = false

    const unsubscribe = window.api.onAiActivity((next) => {
      if (!cancelled) setSnapshot(next)
    })

    void window.api
      .getAiActivity()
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
