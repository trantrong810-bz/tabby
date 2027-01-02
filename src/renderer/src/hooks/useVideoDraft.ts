import { useEffect, useState } from 'react'
import {
  DEFAULT_VIDEO_QUALITY,
  type VideoCookiesState,
  type VideoErrorCode,
  type VideoFormat,
  type VideoInfo,
  type VideoQuality,
  type VideoSubtitle,
} from '../../../shared/videos'

/** Chờ gõ xong rồi mới hỏi trang. */
const LOOK_DELAY_MS = 400
const NOTHING: ReadonlySet<string> = new Set()

export type VideoLook =
  | { status: 'looking' }
  | { status: 'ready'; info: VideoInfo }
  | { status: 'error'; error: VideoErrorCode }

/** Link và lượt hỏi cookie mà kết quả thuộc về, để không hiện kết quả cũ. */
type Answer = { link: string; round: number; look: VideoLook }

/** Link chỉ là playlist thì chọn sẵn tất cả; link một video thì chỉ chọn video đó. */
function defaultPick(info: VideoInfo | null): ReadonlySet<string> {
  if (!info?.playlist) return NOTHING
  const { videos, current } = info.playlist
  if (info.playlistOnly) return new Set(videos.map((video) => video.id))
  return current === null ? NOTHING : new Set([current])
}

/** Video sắp tải: link và các lựa chọn. Đặt ở App để sang màn khác rồi quay lại không mất. */
export function useVideoDraft() {
  const [link, setLinkText] = useState('')
  const [answer, setAnswer] = useState<Answer | null>(null)
  const [format, setFormat] = useState<VideoFormat>('mp4')
  const [wanted, setQuality] = useState<VideoQuality>(DEFAULT_VIDEO_QUALITY)
  const [subtitles, setSubtitles] = useState<VideoSubtitle[]>([])
  /** Video đã chọn của playlist; null là chưa đổi gì so với mặc định. */
  const [chosen, setChosen] = useState<ReadonlySet<string> | null>(null)
  // `round` tăng mỗi khi cookie của lượt xem đổi (bật, tắt, lưu mới).
  const [use, setUse] = useState({ cookies: false, round: 0 })
  const [saved, setSaved] = useState<{ link: string; state: VideoCookiesState } | null>(null)
  const { cookies, round } = use
  const url = link.trim()

  useEffect(() => {
    if (url === '') return
    let cancelled = false
    const timer = setTimeout(() => {
      window.api.getVideoInfo(url, cookies).then(
        (result) => {
          if (cancelled) return
          const look: VideoLook = result.ok
            ? { status: 'ready', info: result.info }
            : { status: 'error', error: result.error }
          setAnswer({ link: url, round, look })
        },
        // Main từ chối link (sai dạng, không phải http).
        () => {
          if (!cancelled)
            setAnswer({ link: url, round, look: { status: 'error', error: 'badLink' } })
        },
      )
    }, LOOK_DELAY_MS)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [url, cookies, round])

  // Cookie đã lưu của trang: hỏi khi link đã có kết quả xem.
  useEffect(() => {
    if (!answer) return
    let cancelled = false
    window.api.getVideoCookies(answer.link).then(
      (state) => {
        if (!cancelled) setSaved({ link: answer.link, state })
      },
      () => undefined,
    )
    return () => {
      cancelled = true
    }
  }, [answer])

  const look: VideoLook | null =
    url === ''
      ? null
      : answer?.link === url && answer.round === round
        ? answer.look
        : { status: 'looking' }
  const info = look?.status === 'ready' ? look.info : null
  // Mức đang chọn mà video này không có thì lấy mức cao nhất nó có.
  const available = info?.options.map((o) => o.quality) ?? []
  const quality = available.includes(wanted) ? wanted : (available.at(-1) ?? wanted)

  const setCookies = (next: boolean): void =>
    setUse((prev) => (prev.cookies === next ? prev : { cookies: next, round: prev.round + 1 }))

  return {
    link,
    look,
    /** Link này dùng cookie đã lưu của trang. */
    cookies,
    setCookies,
    cookieState: saved?.link === url ? saved.state : null,
    /** Trạng thái mới sau khi cho AI dùng hoặc xóa; đã sang link khác thì bỏ. */
    setCookieState: (state: VideoCookiesState): void =>
      setSaved((prev) => (prev?.link === url ? { link: url, state } : prev)),
    /** Vừa lưu cookie mới: bật cookie và xem lại link. */
    cookiesSaved: (state: VideoCookiesState): void => {
      setSaved({ link: url, state })
      setUse((prev) => ({ cookies: true, round: prev.round + 1 }))
    },
    format,
    quality,
    subtitles,
    /** Mã các video đã chọn của playlist. */
    picked: chosen ?? defaultPick(info),
    setPicked: setChosen,
    setLink: (next: string): void => {
      setLinkText(next)
      // Dán lại link vừa lỗi thì hỏi lại từ đầu, không hiện lỗi cũ.
      if (next.trim() !== url) {
        setAnswer(null)
        setCookies(false)
      }
      setChosen(null)
    },
    setFormat,
    setQuality,
    toggleSubtitle: (language: VideoSubtitle): void =>
      setSubtitles((prev) =>
        prev.includes(language) ? prev.filter((s) => s !== language) : [...prev, language],
      ),
  }
}

export type VideoDraft = ReturnType<typeof useVideoDraft>
