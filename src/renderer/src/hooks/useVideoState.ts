import { useEffect, useState } from 'react'
import type { VideoState } from '../../../shared/videos'

/** Bộ công cụ và danh sách tải video; null khi chưa nạp xong. */
export function useVideoState(): VideoState | null {
  const [state, setState] = useState<VideoState | null>(null)
  useEffect(() => {
    let cancelled = false
    let pushed = false
    const unsubscribe = window.api.onVideoState((next) => {
      pushed = true
      if (!cancelled) setState(next)
    })
    window.api.getVideoState().then(
      (next) => {
        // Không ghi đè trạng thái mới hơn đã đến qua onVideoState.
        if (!cancelled && !pushed) setState(next)
      },
      () => undefined,
    )
    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [])
  return state
}
