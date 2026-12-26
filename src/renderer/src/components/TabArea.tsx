import { useCallback, useLayoutEffect, useRef } from 'react'
import type { Rect } from '../../../shared/types'

export interface TabAreaProps {
  /** true khi đang mở hộp thoại: trang web phải ẩn để không che hộp thoại. */
  hidden: boolean
  /** Trang đang xem; đổi lúc đang ẩn thì chiếu lại trang mới. */
  pageKey?: string
}

/** Giữ hình chiếu thêm một chút sau khi trang thật hiện lại, để không nháy. */
const MIRROR_LINGER_MS = 200
/** Chờ hình đầu tiên tối đa chừng này rồi ẩn trang cho kịp. */
const MIRROR_WAIT_MS = 300

interface MirrorRound {
  cancelled: boolean
  settled: boolean
  stream: MediaStream | null
  frameId: number | null
  waitTimer: ReturnType<typeof setTimeout> | null
}

function readRect(el: HTMLElement): Rect {
  const rect = el.getBoundingClientRect()
  return {
    x: Math.round(rect.left),
    y: Math.round(rect.top),
    width: Math.round(rect.width),
    height: Math.round(rect.height),
  }
}

function stopTracks(stream: MediaStream): void {
  for (const track of stream.getTracks()) track.stop()
}

/**
 * Ô trống `<div className="tab-area" data-testid="tab-area">` chiếm phần còn lại của vùng chính.
 * Báo vị trí cho main qua `window.api.setTabArea(rect)` (rect = getBoundingClientRect() làm tròn:
 * x=left, y=top, width, height) lúc mount và mỗi khi ResizeObserver báo đổi kích thước;
 * hidden=true → setTabArea(null) (một lần mỗi lần ẩn, sau khi đã chiếu được hình đầu hoặc
 * hết MIRROR_WAIT_MS); unmount → setTabArea(null).
 * Khi ẩn, trang đang xem được chiếu lại vào `<video className="page-mirror">` để không che hộp thoại.
 */
export function TabArea({ hidden, pageKey }: TabAreaProps) {
  const areaRef = useRef<HTMLDivElement>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const roundRef = useRef<MirrorRound | null>(null)
  /** Lượt chiếu đã xong nhưng còn giữ hình thêm một chút, theo hẹn giờ dừng của nó. */
  const lingerRef = useRef(new Map<ReturnType<typeof setTimeout>, MirrorRound>())
  const hiddenSettledRef = useRef(false)

  const hidePage = useCallback(() => {
    if (hiddenSettledRef.current) return
    hiddenSettledRef.current = true
    void window.api.setTabArea(null)
  }, [])

  const settleRound = useCallback(
    (round: MirrorRound) => {
      if (round.cancelled || round.settled) return
      round.settled = true
      if (round.waitTimer !== null) {
        clearTimeout(round.waitTimer)
        round.waitTimer = null
      }
      hidePage()
    },
    [hidePage],
  )

  const cancelRound = useCallback((round: MirrorRound) => {
    round.cancelled = true
    if (round.waitTimer !== null) {
      clearTimeout(round.waitTimer)
      round.waitTimer = null
    }
    const frameId = round.frameId
    round.frameId = null
    const video = videoRef.current
    if (frameId !== null && video && typeof video.cancelVideoFrameCallback === 'function') {
      video.cancelVideoFrameCallback(frameId)
    }
  }, [])

  const stopRoundStream = useCallback((round: MirrorRound, clearVideo: boolean) => {
    const stream = round.stream
    if (!stream) return
    round.stream = null
    stopTracks(stream)
    if (!clearVideo) return
    const video = videoRef.current
    if (video && video.srcObject === stream) video.srcObject = null
  }, [])

  const stopLater = useCallback(
    (round: MirrorRound) => {
      const timer = setTimeout(() => {
        lingerRef.current.delete(timer)
        stopRoundStream(round, true)
      }, MIRROR_LINGER_MS)
      lingerRef.current.set(timer, round)
    },
    [stopRoundStream],
  )

  useLayoutEffect(() => {
    const el = areaRef.current
    if (!el) return

    if (!hidden) {
      hiddenSettledRef.current = false

      const round = roundRef.current
      if (round) {
        roundRef.current = null
        cancelRound(round)
        stopLater(round)
      }

      const report = () => {
        void window.api.setTabArea(readRect(el))
      }
      report()
      const observer = new ResizeObserver(report)
      observer.observe(el)
      return () => {
        observer.disconnect()
      }
    }

    const previous = roundRef.current
    if (previous) {
      roundRef.current = null
      cancelRound(previous)
      stopRoundStream(previous, true)
    }

    const mediaDevices = navigator.mediaDevices
    if (!mediaDevices || typeof mediaDevices.getDisplayMedia !== 'function') {
      hidePage()
      return
    }

    const rect = el.getBoundingClientRect()
    const dpr = window.devicePixelRatio || 1
    const width = Math.round(rect.width * dpr)
    const height = Math.round(rect.height * dpr)

    const round: MirrorRound = {
      cancelled: false,
      settled: false,
      stream: null,
      frameId: null,
      waitTimer: null,
    }
    roundRef.current = round

    round.waitTimer = setTimeout(() => {
      round.waitTimer = null
      settleRound(round)
    }, MIRROR_WAIT_MS)

    void mediaDevices
      .getDisplayMedia({ audio: false, video: { width, height, frameRate: 30 } })
      .then(
        (stream) => {
          if (round.cancelled) {
            stopTracks(stream)
            return
          }
          const video = videoRef.current
          if (!video) {
            stopTracks(stream)
            return
          }
          round.stream = stream
          video.srcObject = stream
          void video.play().catch(() => undefined)
          if (typeof video.requestVideoFrameCallback === 'function') {
            round.frameId = video.requestVideoFrameCallback(() => {
              round.frameId = null
              settleRound(round)
            })
          } else {
            settleRound(round)
          }
        },
        () => {
          settleRound(round)
        },
      )
  }, [hidden, pageKey, cancelRound, hidePage, settleRound, stopLater, stopRoundStream])

  useLayoutEffect(() => {
    const lingering = lingerRef.current
    return () => {
      for (const [timer, round] of lingering) {
        clearTimeout(timer)
        stopRoundStream(round, true)
      }
      lingering.clear()
      const round = roundRef.current
      if (round) {
        roundRef.current = null
        cancelRound(round)
        stopRoundStream(round, true)
      }
      void window.api.setTabArea(null)
    }
  }, [cancelRound, stopRoundStream])

  return (
    <div ref={areaRef} className="tab-area" data-testid="tab-area">
      <video
        ref={videoRef}
        className="page-mirror"
        data-testid="page-mirror"
        muted
        playsInline
        aria-hidden="true"
        tabIndex={-1}
      />
    </div>
  )
}
