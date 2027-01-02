import { useEffect, useState } from 'react'
import {
  DEFAULT_VIDEO_QUALITY,
  type VideoErrorCode,
  type VideoFormat,
  type VideoInfo,
  type VideoQuality,
  type VideoSubtitle,
} from '../../../shared/videos'

/** Chờ gõ xong rồi mới hỏi trang. */
const LOOK_DELAY_MS = 400

export type VideoLook =
  | { status: 'looking' }
  | { status: 'ready'; info: VideoInfo }
  | { status: 'error'; error: VideoErrorCode; text: string }

/** Link kết quả này thuộc về, để không hiện kết quả của link cũ. */
type Answer = { link: string; look: VideoLook }

/** Video sắp tải: link và các lựa chọn. Đặt ở App để sang màn khác rồi quay lại không mất. */
export function useVideoDraft() {
  const [link, setLinkText] = useState('')
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [format, setFormat] = useState<VideoFormat>('mp4')
  const [wanted, setQuality] = useState<VideoQuality>(DEFAULT_VIDEO_QUALITY)
  const [subtitles, setSubtitles] = useState<VideoSubtitle[]>([])
  const [whole, setWhole] = useState(false)
  const url = link.trim()

  useEffect(() => {
    if (url === '') return
    let cancelled = false
    const timer = setTimeout(() => {
      window.api.getVideoInfo(url).then(
        (result) => {
          if (cancelled) return
          const look: VideoLook = result.ok
            ? { status: 'ready', info: result.info }
            : { status: 'error', error: result.error, text: result.text }
          setAnswer({ link: url, look })
        },
        // Main từ chối link (sai dạng, không phải http).
        () => {
          if (!cancelled)
            setAnswer({ link: url, look: { status: 'error', error: 'badLink', text: '' } })
        },
      )
    }, LOOK_DELAY_MS)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [url])

  const look: VideoLook | null =
    url === '' ? null : answer?.link === url ? answer.look : { status: 'looking' }
  const info = look?.status === 'ready' ? look.info : null
  // Mức đang chọn mà video này không có thì lấy mức cao nhất nó có.
  const available = info?.options.map((o) => o.quality) ?? []
  const quality = available.includes(wanted) ? wanted : (available.at(-1) ?? wanted)
  const playlist = info !== null && info.playlist !== null && (whole || info.playlistOnly)

  return {
    link,
    look,
    format,
    quality,
    subtitles,
    /** Tải cả playlist. */
    playlist,
    setLink: (next: string): void => {
      setLinkText(next)
      // Dán lại link vừa lỗi thì hỏi lại từ đầu, không hiện lỗi cũ.
      if (next.trim() !== url) setAnswer(null)
      setWhole(false)
    },
    setFormat,
    setQuality,
    toggleSubtitle: (language: VideoSubtitle): void =>
      setSubtitles((prev) =>
        prev.includes(language) ? prev.filter((s) => s !== language) : [...prev, language],
      ),
    setWhole,
  }
}

export type VideoDraft = ReturnType<typeof useVideoDraft>
