// Tiện ích Tải video (docs/plans/tien-ich-tai-video.md): kiểu, kênh IPC, kiểm tra đầu vào.
// CHỈ CLAUDE sửa file này.
import { siteOfPageUrl } from './cookies'
import type { ListChange } from './list-change'
import { ValidationError } from './validation'

/** Chất lượng theo chiều cao chuẩn (2160 là 4K). Tải mức gần nhất không lớn hơn. */
export const VIDEO_QUALITIES = [480, 720, 1080, 1440, 2160] as const
export type VideoQuality = (typeof VIDEO_QUALITIES)[number]
export const DEFAULT_VIDEO_QUALITY: VideoQuality = 480

export const VIDEO_FORMATS = ['mp4', 'mp3'] as const
export type VideoFormat = (typeof VIDEO_FORMATS)[number]

export const VIDEO_SUBTITLES = ['vi', 'en'] as const
export type VideoSubtitle = (typeof VIDEO_SUBTITLES)[number]

/** Nhiều nhất bấy nhiêu video của một playlist. */
export const MAX_PLAYLIST_VIDEOS = 500

/**
 * Vì sao không tải được. `tools`: chưa có bộ công cụ; `bot`: trang nghi là máy tự động; `limited`: trang tạm
 * giới hạn lượt tải; `broken`: file tải về không phải video; `cookieExpired`: đã dùng cookie mà trang vẫn đòi
 * đăng nhập; `cookieMissing`: cookie đã bị xóa hoặc không mở được.
 */
export const VIDEO_ERRORS = [
  'badLink',
  'unsupported',
  'drm',
  'login',
  'cookieExpired',
  'cookieMissing',
  'bot',
  'limited',
  'broken',
  'removed',
  'region',
  'live',
  'network',
  'disk',
  'tools',
  'stopped',
  'unknown',
] as const
export type VideoErrorCode = (typeof VIDEO_ERRORS)[number]

export interface VideoOption {
  quality: VideoQuality
  /** Dung lượng ước tính; null nếu trang không cho biết. */
  bytes: number | null
}

/** Một video của playlist, để chọn. */
export interface PlaylistVideo {
  /** Mã để đặt tải: playlist có thể đổi giữa lúc xem và lúc tải nên không dùng số thứ tự. */
  id: string
  title: string
  seconds: number | null
}

export interface VideoInfo {
  url: string
  title: string
  /** Tên trang, ví dụ "YouTube". */
  site: string
  uploader: string
  seconds: number | null
  /** Ảnh bìa (JPEG data URL). */
  thumbnail: string | null
  /** Link chỉ là playlist, không trỏ tới một video nào. */
  playlistOnly: boolean
  /** Các mức tải được, thấp trước. Playlist thì có đủ mức, không có dung lượng. */
  options: VideoOption[]
  /** Dung lượng ước tính khi lấy MP3. */
  audioBytes: number | null
  /**
   * `current`: video của link nằm ở đâu trong playlist, null nếu không thấy hoặc link chỉ là playlist.
   * `cut`: playlist dài hơn `MAX_PLAYLIST_VIDEOS`, `videos` chỉ là phần đầu tải được.
   */
  playlist: {
    title: string
    videos: PlaylistVideo[]
    current: string | null
    cut: boolean
  } | null
}

export interface VideoRequest {
  url: string
  format: VideoFormat
  quality: VideoQuality
  subtitles: VideoSubtitle[]
  /** Mã các video cần tải của playlist chứa link này; null là chỉ tải video của link. */
  videos: string[] | null
  /** Dùng cookie đã lưu của trang này. */
  cookies: boolean
}

export type VideoJobState = 'waiting' | 'running' | 'done' | 'failed' | 'cancelled'

export interface VideoJob {
  id: number
  title: string
  site: string
  format: VideoFormat
  quality: VideoQuality
  state: VideoJobState
  /** Đã tải xong, đang ghép hình với tiếng hoặc đổi định dạng. */
  finishing: boolean
  receivedBytes: number
  /** 0 nếu chưa biết. */
  totalBytes: number
  /** Byte mỗi giây; null nếu chưa biết. */
  speed: number | null
  etaSeconds: number | null
  error: VideoErrorCode | null
  /** File đã tải; '' khi chưa xong. */
  path: string
  /** File đã xong nhưng không còn trên đĩa. */
  missing: boolean
  createdAt: string
  /** Tải bằng cookie của trang này; '' nếu không dùng cookie. */
  cookieSite: string
}

export type VideoKitError = 'network' | 'checksum' | 'disk' | 'unpack'

/** Bộ công cụ tải video (yt-dlp, ffmpeg, Deno), chỉ tải một lần. */
export type VideoKitState =
  | { status: 'missing'; totalBytes: number }
  | {
      status: 'installing'
      receivedBytes: number
      totalBytes: number
      etaSeconds: number | null
    }
  | { status: 'failed'; totalBytes: number; error: VideoKitError }
  | { status: 'ready' }

export interface VideoState {
  kit: VideoKitState
  /** Mới nhất trước. */
  jobs: VideoJob[]
}

/** Thay đổi gửi cho giao diện: danh sách có thể rất dài nên chỉ có các dòng vừa đổi. */
export interface VideoUpdate {
  kit: VideoKitState
  jobs: ListChange<VideoJob>
}

/** Cookie đã lưu của một trang, không kèm giá trị. */
export interface SavedVideoCookies {
  count: number
  savedAt: string
  /** AI được dùng mà không phải hỏi lại. */
  ai: boolean
}

/** Cookie dùng được cho một link. */
export interface VideoCookiesState {
  /** Tên miền gốc, ví dụ "facebook.com". */
  site: string
  saved: SavedVideoCookies | null
  /** Tài khoản trong Tabby có loại thuộc trang này. */
  accounts: { id: number; name: string }[]
}

/** `invalid`: không đọc được; `noneForSite`: đọc được nhưng không có cookie nào của trang. */
export type VideoCookiesResult =
  { ok: true; state: VideoCookiesState } | { ok: false; reason: 'invalid' | 'noneForSite' }

/** Một trang mà tiện ích hỗ trợ. */
export interface VideoSite {
  /** Mã để tìm icon, không trùng nhau. */
  id: string
  name: string
  /** Trang nổi tiếng, hiện ở hai dòng icon đầu hộp. */
  popular: boolean
  /** Đang hỏng theo công cụ bên trong. */
  broken: boolean
}

export const VIDEO_IPC = {
  videosState: 'videos:state',
  videosInstallKit: 'videos:installKit',
  videosCancelKit: 'videos:cancelKit',
  videosInfo: 'videos:info',
  videosPasteLink: 'videos:pasteLink',
  videosStart: 'videos:start',
  videosThumbnail: 'videos:thumbnail',
  videosPlaylistThumbnail: 'videos:playlistThumbnail',
  videosCancel: 'videos:cancel',
  videosRetry: 'videos:retry',
  videosRemove: 'videos:remove',
  videosClear: 'videos:clear',
  videosOpen: 'videos:open',
  videosShowInFolder: 'videos:showInFolder',
  videosSites: 'videos:sites',
  videosCookies: 'videos:cookies',
  videosCookiesSave: 'videos:cookiesSave',
  videosCookiesFile: 'videos:cookiesFile',
  videosCookiesAccount: 'videos:cookiesAccount',
  videosCookiesAi: 'videos:cookiesAi',
  videosCookiesRemove: 'videos:cookiesRemove',
} as const

/** Kết quả xem link: lỗi trả về như dữ liệu, vì IPC của Electron chỉ giữ lại chữ của lỗi. */
export type VideoInfoResult = { ok: true; info: VideoInfo } | { ok: false; error: VideoErrorCode }

/** Phần `window.api` của tiện ích Tải video. */
export interface VideosApi {
  getVideoState: () => Promise<VideoState>
  /** Các dòng vừa đổi (ghép bằng `applyChange`). Trả hàm hủy đăng ký. */
  onVideoState: (listener: (update: VideoUpdate) => void) => () => void
  /** Bấm thông báo Windows về video hoặc tiện ích: mở màn Tải video. */
  onOpenVideos: (listener: () => void) => () => void
  /** Tải bộ công cụ, chạy nền; đang tải hoặc đã có thì không làm gì. */
  installVideoKit: () => Promise<void>
  cancelVideoKit: () => Promise<void>
  /** Xem link trước khi tải. Gọi lần nữa thì lần trước dừng. */
  getVideoInfo: (url: string, cookies: boolean) => Promise<VideoInfoResult>
  /** Link http/https trong clipboard; null nếu không phải link (chữ khác không gửi cho giao diện). */
  pasteVideoLink: () => Promise<string | null>
  /** Thêm vào hàng đợi; trả id của các video. */
  startVideo: (request: VideoRequest) => Promise<number[]>
  getVideoThumbnail: (id: number) => Promise<string | null>
  /** Ảnh bìa của một video trong playlist vừa xem; null nếu không có. */
  getPlaylistThumbnail: (url: string, cookies: boolean, id: string) => Promise<string | null>
  cancelVideo: (id: number) => Promise<void>
  retryVideo: (id: number) => Promise<void>
  /** Bỏ khỏi danh sách (file giữ nguyên); đang tải thì hủy. */
  removeVideos: (ids: number[]) => Promise<void>
  /** Bỏ mọi dòng không còn tải. */
  clearVideos: () => Promise<number>
  openVideo: (id: number) => Promise<void>
  showVideoInFolder: (id: number) => Promise<void>
  /** Các trang hỗ trợ; trang nổi tiếng đứng đầu, còn lại theo tên. */
  getVideoSites: () => Promise<VideoSite[]>
  /** Cookie đã lưu và tài khoản dùng được cho trang của link. Giá trị cookie không bao giờ gửi sang. */
  getVideoCookies: (url: string) => Promise<VideoCookiesState>
  /** Lưu cookie dán vào (JSON, cookies.txt, dòng `Cookie:`) cho trang của link. */
  saveVideoCookies: (url: string, text: string) => Promise<VideoCookiesResult>
  /** Chọn file cookie; null nếu hủy. */
  saveVideoCookiesFile: (url: string) => Promise<VideoCookiesResult | null>
  /** Chép cookie của trang từ một tài khoản trong Tabby. */
  saveVideoCookiesFromAccount: (url: string, accountId: number) => Promise<VideoCookiesResult>
  /** Cho hoặc thôi cho AI dùng cookie của trang mà không hỏi lại. */
  setVideoCookiesAi: (url: string, allowed: boolean) => Promise<VideoCookiesState>
  removeVideoCookies: (url: string) => Promise<VideoCookiesState>
}

const MAX_URL = 2048

/** Link http/https, không có tên và mật khẩu trong link. Thiếu `https://` thì thêm. */
export function validateVideoUrl(v: unknown): string {
  if (typeof v !== 'string') throw new ValidationError('url', 'must be a string')
  const text = v.trim()
  const full = /^[a-z][a-z0-9+.-]*:/i.test(text) ? text : `https://${text}`
  let url: URL
  try {
    url = new URL(full)
  } catch {
    throw new ValidationError('url', 'is not a valid link')
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:')
    throw new ValidationError('url', 'must be http or https')
  // Chữ gõ nhầm ("abc") không phải link.
  if (!url.hostname.includes('.')) throw new ValidationError('url', 'is not a valid link')
  if (url.username !== '' || url.password !== '')
    throw new ValidationError('url', 'must not contain a user name or password')
  if (url.href.length > MAX_URL) throw new ValidationError('url', 'is too long')
  return url.href
}

/** Link rút gọn và tên miền phụ của cùng một trang: cookie nằm ở tên miền chính. */
const SITE_ALIASES: Readonly<Record<string, string>> = {
  'youtu.be': 'youtube.com',
  'youtube-nocookie.com': 'youtube.com',
  'fb.watch': 'facebook.com',
  'instagr.am': 'instagram.com',
  'twitter.com': 'x.com',
}

/** Trang giữ cookie của link: `https://youtu.be/a` → `youtube.com`. */
export function videoSiteOf(url: string): string {
  const site = siteOfPageUrl(url)
  return SITE_ALIASES[site] ?? site
}

const oneOf = <T>(list: readonly T[], v: unknown, field: string): T => {
  if (!(list as readonly unknown[]).includes(v))
    throw new ValidationError(field, `must be one of ${list.join(', ')}`)
  return v as T
}

/** Mã một video của playlist (link kèm số thứ tự trong bài đăng). */
export function validatePlaylistId(v: unknown): string {
  if (typeof v !== 'string' || v === '' || v.length > MAX_URL + 10)
    throw new ValidationError('videos', 'must hold ids from the playlist')
  return v
}

function validatePlaylistPick(v: unknown): string[] {
  if (!Array.isArray(v) || v.length === 0 || v.length > MAX_PLAYLIST_VIDEOS)
    throw new ValidationError('videos', `must be a list of 1 to ${MAX_PLAYLIST_VIDEOS} ids`)
  return [...new Set(v.map(validatePlaylistId))]
}

export function validateVideoRequest(v: unknown): VideoRequest {
  const r = (v ?? {}) as Record<string, unknown>
  if (!Array.isArray(r.subtitles)) throw new ValidationError('subtitles', 'must be a list')
  if (typeof r.cookies !== 'boolean') throw new ValidationError('cookies', 'must be a boolean')
  return {
    url: validateVideoUrl(r.url),
    format: oneOf(VIDEO_FORMATS, r.format, 'format'),
    quality: oneOf(VIDEO_QUALITIES, r.quality, 'quality'),
    subtitles: [...new Set(r.subtitles.map((s) => oneOf(VIDEO_SUBTITLES, s, 'subtitles')))],
    videos: r.videos === null ? null : validatePlaylistPick(r.videos),
    cookies: r.cookies,
  }
}
