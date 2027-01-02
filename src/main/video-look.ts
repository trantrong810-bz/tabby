// Xem một link trước khi tải: tên, các mức, playlist quanh nó. Nhớ kết quả vài phút để bấm Tải không phải hỏi lại.
import { createHash } from 'node:crypto'
import { VIDEO_QUALITIES, type VideoInfo } from '../shared/videos'
import type { VideoKit } from './video-kit'
import { VideoError, type VideoPrograms } from './video-programs'
import {
  classifyError,
  infoArgs,
  isPlaylist,
  mayHavePlaylist,
  parsePlaylist,
  parseVideo,
  worthRetry,
  type ParsedPlaylist,
} from './yt-dlp'

const INFO_TIMEOUT_MS = 90_000
/** Đọc playlist quanh một video: lâu hơn thì bỏ, chỉ tải video. */
const PLAYLIST_TIMEOUT_MS = 30_000
/** Xem link rồi bấm Tải trong khoảng này thì không phải hỏi trang lần nữa. */
const LOOK_TTL_MS = 10 * 60_000
const MAX_LOOKS = 20
const timedOut = (signal: AbortSignal): boolean =>
  signal.reason instanceof DOMException && signal.reason.name === 'TimeoutError'

/** Lỗi của trang; đã đưa cookie mà vẫn đòi đăng nhập thì cookie không dùng được nữa. */
export function siteError(stderr: string, cookies: string): VideoError {
  const { code, text } = classifyError(stderr)
  return new VideoError(code === 'login' && cookies !== '' ? 'cookieExpired' : code, text)
}

/** Kết quả xem một link. */
export interface Look {
  at: number
  info: VideoInfo
  videoId: string
  thumbnailUrls: string[]
  playlist: ParsedPlaylist | null
}

export interface VideoLooksDeps {
  kit: Pick<VideoKit, 'ready' | 'paths'>
  /** Link tới máy công khai (không phải mạng nhà). */
  allowed(url: string): boolean
  /** Ảnh JPEG data URL từ địa chỉ đầu tiên đọc được; null nếu không có. */
  image(urls: string[]): Promise<string | null>
  now?(): number
}

export class VideoLooks {
  private readonly looks = new Map<string, Look>()

  constructor(
    private readonly deps: VideoLooksDeps,
    private readonly programs: Pick<VideoPrograms, 'ytDlp' | 'update'>,
  ) {}

  /** Ném VideoError. `cookies`: cookie của trang, '' là không dùng. */
  async look(url: string, cookies: string, signal?: AbortSignal): Promise<Look> {
    // Xem bằng cookie khác thì thấy khác, và khóa không được chứa cookie.
    const key =
      cookies === '' ? url : `${createHash('sha256').update(cookies).digest('hex')} ${url}`
    const known = this.looks.get(key)
    if (known && this.now() - known.at < LOOK_TTL_MS) return known
    if (!this.deps.allowed(url)) throw new VideoError('badLink')
    if (!this.deps.kit.ready()) throw new VideoError('tools')
    const limit = AbortSignal.timeout(INFO_TIMEOUT_MS)
    const stop = signal ? AbortSignal.any([signal, limit]) : limit
    let look: Look
    try {
      look = await this.ask(url, cookies, stop)
    } catch (error) {
      if (!(error instanceof VideoError) || !worthRetry(error.code) || stop.aborted) throw error
      const updated = await this.programs.update()
      // Trang không có video thì hỏi lại cũng vậy, trừ khi vừa có bản yt-dlp mới.
      if (!updated && error.code === 'unsupported') throw error
      look = await this.ask(url, cookies, stop)
    }
    this.looks.delete(key)
    this.looks.set(key, look)
    for (const old of this.looks.keys()) {
      if (this.looks.size <= MAX_LOOKS) break
      this.looks.delete(old)
    }
    return look
  }

  private async ask(url: string, cookies: string, signal: AbortSignal): Promise<Look> {
    const data = await this.json(url, cookies, false, signal)
    if (isPlaylist(data)) {
      const playlist = parsePlaylist(data, url)
      const [first, ...rest] = playlist.entries
      if (!first) throw new VideoError('unsupported')
      // "Playlist" một video (một bài đăng có một video) thì là video đó; link y hệt thì giữ nguyên.
      if (rest.length === 0 && first.url !== url) {
        if (!this.deps.allowed(first.url)) throw new VideoError('badLink')
        const only = await this.ask(first.url, cookies, signal)
        return { ...only, info: { ...only.info, url } }
      }
      return {
        at: this.now(),
        videoId: '',
        thumbnailUrls: first.thumbnailUrls,
        playlist,
        info: {
          url,
          title: playlist.title,
          site: playlist.site,
          uploader: playlist.uploader,
          seconds: null,
          thumbnail: await this.deps.image(first.thumbnailUrls),
          playlistOnly: true,
          options: VIDEO_QUALITIES.map((quality) => ({ quality, bytes: null })),
          audioBytes: null,
          playlist: {
            title: playlist.title,
            count: playlist.entries.length,
            seconds: playlist.seconds,
            cut: playlist.cut,
          },
        },
      }
    }
    const video = parseVideo(data, url)
    if (video.live) throw new VideoError('live')
    const [thumbnail, playlist] = await Promise.all([
      this.deps.image(video.thumbnailUrls),
      this.playlistAround(url, cookies, signal),
    ])
    return {
      at: this.now(),
      videoId: video.videoId,
      thumbnailUrls: video.thumbnailUrls,
      playlist,
      info: {
        ...video.info,
        url,
        thumbnail,
        playlist: playlist && {
          title: playlist.title,
          count: playlist.entries.length,
          seconds: playlist.seconds,
          cut: playlist.cut,
        },
      },
    }
  }

  /** Playlist chứa video này; không đọc được thì coi như không có, vẫn tải được video. */
  private async playlistAround(
    url: string,
    cookies: string,
    signal: AbortSignal,
  ): Promise<ParsedPlaylist | null> {
    if (!mayHavePlaylist(url)) return null
    const limit = AbortSignal.any([signal, AbortSignal.timeout(PLAYLIST_TIMEOUT_MS)])
    try {
      const data = await this.json(url, cookies, true, limit)
      if (!isPlaylist(data)) return null
      const playlist = parsePlaylist(data, url)
      return playlist.entries.length > 1 ? playlist : null
    } catch (error) {
      if (signal.aborted && !timedOut(signal)) throw error
      return null
    }
  }

  private async json(
    url: string,
    cookies: string,
    playlist: boolean,
    signal: AbortSignal,
  ): Promise<Record<string, unknown>> {
    const kit = this.deps.kit.paths()
    const result = await this.programs.ytDlp(infoArgs(kit, url, playlist), { signal }, cookies)
    if (signal.aborted) throw new VideoError(timedOut(signal) ? 'network' : 'stopped')
    try {
      const data: unknown = JSON.parse(result.stdout)
      if (typeof data === 'object' && data !== null) return data as Record<string, unknown>
    } catch {
      // Không có JSON: lý do ở stderr.
    }
    throw siteError(result.stderr, cookies)
  }

  private now(): number {
    return this.deps.now?.() ?? Date.now()
  }
}
