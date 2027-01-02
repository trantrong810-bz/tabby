// Nói chuyện với yt-dlp: dựng tham số, đọc JSON, tiến độ, phân loại lỗi. Hàm thuần, không chạy gì.
import {
  MAX_PLAYLIST_VIDEOS,
  VIDEO_QUALITIES,
  type VideoErrorCode,
  type VideoInfo,
  type VideoOption,
  type VideoQuality,
  type VideoRequest,
  type VideoSite,
} from '../shared/videos'
import { POPULAR_SITES, siteDisplayName, siteId } from '../shared/video-sites'

/** Nơi có từng công cụ. */
export interface KitPaths {
  ytDlp: string
  deno: string
  ffmpegDir: string
  ffprobe: string
  cacheDir: string
}

/** Một video của playlist. */
export interface PlaylistEntry {
  url: string
  videoId: string
  title: string
  seconds: number | null
  thumbnailUrls: string[]
  /** Thứ tự trong bài đăng khi nhiều video dùng chung một link, còn lại là 1. */
  item: number
}

/** VideoInfo và những gì main cần để tải, không gửi cho giao diện. */
export interface ParsedVideo {
  info: Omit<VideoInfo, 'url' | 'thumbnail' | 'playlist'>
  videoId: string
  thumbnailUrls: string[]
  live: boolean
}

export interface ParsedPlaylist {
  title: string
  site: string
  uploader: string
  entries: PlaylistEntry[]
  /** Playlist dài hơn `MAX_PLAYLIST_VIDEOS`, phần sau bị bỏ. */
  cut: boolean
}

type Json = Record<string, unknown>

const text = (v: unknown): string => (typeof v === 'string' ? v : '')
const num = (v: unknown): number | null =>
  typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : null
const list = (v: unknown): Json[] =>
  Array.isArray(v) ? v.filter((x): x is Json => typeof x === 'object' && x !== null) : []

// ---- Tham số ----

/** Không đọc cấu hình của máy, không lưu gì ngoài thư mục của bộ công cụ. */
function common(kit: KitPaths): string[] {
  return [
    '--ignore-config',
    '--no-update',
    '--encoding',
    'utf-8',
    '--cache-dir',
    kit.cacheDir,
    '--js-runtimes',
    `deno:${kit.deno}`,
    '--ffmpeg-location',
    kit.ffmpegDir,
    '--socket-timeout',
    '20',
  ]
}

export function infoArgs(kit: KitPaths, url: string, playlist: boolean): string[] {
  return [
    ...common(kit),
    '--quiet',
    '--no-warnings',
    '--dump-single-json',
    '--flat-playlist',
    '--playlist-items',
    // Hỏi dư một video để biết playlist có bị cắt không.
    `1:${MAX_PLAYLIST_VIDEOS + 1}`,
    playlist ? '--yes-playlist' : '--no-playlist',
    '--',
    url,
  ]
}

export const SITES_ARGS = ['--ignore-config', '--list-extractors']

/** `--list-extractors`: mỗi dòng một bộ đọc (`youtube:tab`, `BiliBiliBangumi`); gom theo trang. */
export function parseSites(stdout: string): VideoSite[] {
  const order: readonly string[] = POPULAR_SITES.map((site) => site.id)
  const found = new Map<string, VideoSite>()
  for (const line of stdout.split(/\r?\n/)) {
    const broken = line.endsWith(' (CURRENTLY BROKEN)')
    const reader = line.replace(' (CURRENTLY BROKEN)', '').split(':')[0]!.trim()
    const name = siteDisplayName(reader)
    const id = siteId(name)
    if (id === '' || id === 'generic') continue
    const known = found.get(id)
    // Còn một bộ đọc chạy được thì trang chưa hỏng hẳn.
    if (known) known.broken &&= broken
    else found.set(id, { id, name, popular: order.includes(id), broken })
  }
  const rank = ({ id, popular }: VideoSite): number => (popular ? order.indexOf(id) : order.length)
  return [...found.values()].sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name))
}

const PROGRESS = 'TABBY-DL'
const STEP = 'TABBY-PP'

export interface DownloadTarget {
  url: string
  request: Pick<VideoRequest, 'format' | 'quality' | 'subtitles'>
  /** Video thứ mấy của link (bài đăng nhiều video); link một video thì là 1. */
  item: number
  /** Nơi yt-dlp để file đã xong, tên luôn là `OUTPUT_STEM`: tên video là dữ liệu lạ, không đưa vào tham số. */
  dir: string
  tempDir: string
}

/** yt-dlp hiểu `~`, `$TÊN` và `%` trong tên file, nên dùng tên cố định rồi Tabby tự đổi tên. */
export const OUTPUT_STEM = 'video'

/** `en` và `en-US`, `en-GB`… */
const subtitlePattern = (language: string): string => `${language}(-[A-Z]{2})?`

/**
 * Phụ đề cần giữ trong các file đã tải, mỗi thứ tiếng một file. Bản có mã vùng (`en-US`) luôn do người viết,
 * bản `en` có thể do máy tạo, nên lấy bản có mã vùng trước.
 */
export function pickSubtitles(
  files: string[],
  languages: readonly string[],
): { file: string; language: string }[] {
  return languages.flatMap((language) => {
    const pattern = new RegExp(`^${OUTPUT_STEM}\\.${subtitlePattern(language)}\\.srt$`)
    const file = files
      .filter((name) => pattern.test(name))
      .sort((a, b) => b.length - a.length || a.localeCompare(b))[0]
    return file === undefined ? [] : [{ file, language }]
  })
}

export const probeArgs = (file: string): string[] => [
  '-v',
  'error',
  '-show_entries',
  'stream=codec_type',
  '-of',
  'json',
  file,
]

/** ffprobe đọc được hình hoặc tiếng trong file. */
export function isPlayable(stdout: string): boolean {
  try {
    const data = JSON.parse(stdout) as Json
    return list(data.streams).some((s) => s.codec_type === 'video' || s.codec_type === 'audio')
  } catch {
    return false
  }
}

export function downloadArgs(kit: KitPaths, { url, request, item, dir, tempDir }: DownloadTarget) {
  const format =
    request.format === 'mp3'
      ? ['--format', 'ba/b', '--extract-audio', '--audio-format', 'mp3']
      : [
          // Tiếng gốc trước, rồi mức lớn nhất không quá yêu cầu, rồi H.264 và AAC để máy nào cũng mở được.
          '--format-sort',
          `lang,res:${request.quality},vcodec:h264,acodec:aac`,
          '--merge-output-format',
          'mp4',
          '--remux-video',
          'mp4',
        ]
  const subtitles =
    request.subtitles.length === 0
      ? []
      : [
          '--write-subs',
          '--write-auto-subs',
          '--sub-langs',
          request.subtitles.map(subtitlePattern).join(','),
          '--convert-subs',
          'srt',
          // Không có phụ đề thì vẫn tải video.
          '--ignore-errors',
        ]
  return [
    ...common(kit),
    '--quiet',
    '--no-warnings',
    '--progress',
    '--newline',
    '--progress-delta',
    '0.5',
    '--progress-template',
    `download:${PROGRESS} %(progress.status)s %(progress.downloaded_bytes)s %(progress.total_bytes)s %(progress.total_bytes_estimate)s %(progress.speed)s`,
    '--progress-template',
    `postprocess:${STEP} %(progress.status)s %(progress.postprocessor)s`,
    '--no-playlist',
    '--playlist-items',
    String(item),
    '--no-mtime',
    ...format,
    ...subtitles,
    '--paths',
    `home:${dir}`,
    '--paths',
    `temp:${tempDir}`,
    '--output',
    `${OUTPUT_STEM}.%(ext)s`,
    '--',
    url,
  ]
}

/** `tiêu đề [mã]`, chừa chỗ cho đuôi. Dấu / trong tên không phải thư mục; ký tự cấm khác do sanitizeFileName lo. */
export function videoStem(title: string, videoId: string): string {
  const id = videoId.slice(0, 40)
  const name = [...title.replace(/[/\\]/g, '_').replace(/\s+/g, ' ').trim()]
    .slice(0, 120)
    .join('')
    .trim()
  if (id === '') return name || 'video'
  return name === '' ? id : `${name} [${id}]`
}

// ---- JSON ----

/** Mức chuẩn của một định dạng: phim rộng 1920×800 vẫn là 1080p, video dọc tính theo cạnh ngắn. */
function level(format: Json): number | null {
  const width = num(format.width)
  const height = num(format.height)
  if (width === null || height === null) return height
  return Math.max(Math.min(width, height), Math.round((Math.max(width, height) * 9) / 16))
}

const isCodec = (v: unknown): boolean => typeof v === 'string' && v !== 'none'
const isVideo = (f: Json): boolean => isCodec(f.vcodec) || num(f.height) !== null
const isAudioOnly = (f: Json): boolean => f.vcodec === 'none' && isCodec(f.acodec)

function bytesOf(format: Json, seconds: number | null): number | null {
  const known = num(format.filesize) ?? num(format.filesize_approx)
  if (known !== null) return Math.round(known)
  const rate = num(format.tbr)
  return rate !== null && seconds !== null ? Math.round((rate * 1000 * seconds) / 8) : null
}

/** Cùng cách chọn với `--format-sort` ở trên, đủ gần để ước tính dung lượng. */
function videoOptions(formats: Json[], seconds: number | null): VideoOption[] {
  const videos = formats.filter(isVideo)
  const levels = videos.map((f) => level(f) ?? 0)
  const top = Math.max(0, ...levels)
  const audios = formats.filter(isAudioOnly)
  const audio = audios.find((f) => text(f.acodec).startsWith('mp4a')) ?? audios.at(-1)
  return VIDEO_QUALITIES.filter((q) => q === VIDEO_QUALITIES[0] || top >= q * 0.95).map(
    (quality) => {
      const fit = levels.filter((l) => l <= quality * 1.05)
      const target = fit.length > 0 ? Math.max(...fit) : Math.min(...levels)
      const same = videos.filter((_, i) => levels[i] === target)
      const h264 = same.filter((f) => text(f.vcodec).startsWith('avc1'))
      const pick = (h264.length > 0 ? h264 : same)
        .map((format) => ({ format, bytes: bytesOf(format, seconds) }))
        .sort((a, b) => (b.bytes ?? 0) - (a.bytes ?? 0))[0]
      if (!pick || pick.bytes === null) return { quality, bytes: null }
      const extra = pick.format.acodec === 'none' && audio ? (bytesOf(audio, seconds) ?? 0) : 0
      return { quality, bytes: pick.bytes + extra }
    },
  )
}

/** Ảnh JPEG, PNG (Electron không đọc được WebP), cỡ vừa trước. */
function thumbnails(data: Json): string[] {
  const found = list(data.thumbnails)
    .map((x) => ({ url: text(x.url), width: num(x.width) ?? 0 }))
    .concat({ url: text(data.thumbnail), width: 0 })
    .filter((x) => /^https?:/.test(x.url) && !/\.webp(\?|$)/.test(x.url))
    .sort((a, b) => Math.abs(a.width - 480) - Math.abs(b.width - 480))
  return [...new Set(found.map((x) => x.url))].slice(0, 4)
}

/** Tên trang cho người đọc: bỏ phần sau dấu hai chấm; trang không có bộ đọc riêng thì lấy tên miền. */
function siteName(data: Json, url: string): string {
  const key = text(data.extractor_key) || text(data.ie_key)
  const clean = key.replace(/(Tab|Playlist|IE)$/, '')
  if (clean !== '' && clean !== 'Generic') return siteDisplayName(clean)
  try {
    return new URL(text(data.webpage_url) || url).hostname.replace(/^www\./, '')
  } catch {
    return ''
  }
}

const uploaderOf = (data: Json): string => text(data.uploader) || text(data.channel)

export const isPlaylist = (data: Json): boolean => Array.isArray(data.entries)

export function parseVideo(data: Json, url: string): ParsedVideo {
  const seconds = num(data.duration)
  // Trang chỉ có một link trực tiếp thì không có danh sách định dạng.
  const formats = list(data.formats).length > 0 ? list(data.formats) : [data]
  const options = videoOptions(formats, seconds)
  return {
    info: {
      title: text(data.title) || text(data.id) || 'Video',
      site: siteName(data, url),
      uploader: uploaderOf(data),
      seconds,
      playlistOnly: false,
      options,
      // yt-dlp mặc định xuất MP3 khoảng 130 kbps.
      audioBytes: seconds === null ? null : Math.round((seconds * 130_000) / 8),
    },
    videoId: text(data.id),
    thumbnailUrls: thumbnails(data),
    live: data.is_live === true || data.live_status === 'is_upcoming',
  }
}

/** Mã của một video trong playlist. */
export const entryId = (entry: Pick<PlaylistEntry, 'url' | 'item'>): string =>
  entry.item === 1 ? entry.url : `${entry.url}#${entry.item}`

/** Mọi video của playlist, kể cả playlist lồng nhau (trang kênh của YouTube). */
export function parsePlaylist(data: Json, url: string): ParsedPlaylist {
  const entries: PlaylistEntry[] = []
  const known = new Set<string>()
  let cut = false
  const top = list(data.entries)
  const linkOf = (item: Json): string => text(item.webpage_url) || text(item.url)
  const ids = new Map<string, string[]>()
  for (const [index, item] of top.entries()) {
    const link = linkOf(item)
    ids.set(link, [...(ids.get(link) ?? []), text(item.id) || String(index)])
  }
  const add = (items: Json[]): void => {
    for (const [index, item] of items.entries()) {
      if (isPlaylist(item)) {
        add(list(item.entries))
        continue
      }
      const link = linkOf(item)
      if (!/^https?:/.test(link)) continue
      // Bài đăng nhiều video: mọi video mang link của bài, phải chỉ rõ là video thứ mấy.
      const shared = items === top && (new Set(ids.get(link)).size > 1 || link === url)
      const entry: PlaylistEntry = {
        url: link,
        videoId: text(item.id),
        title: text(item.title) || text(item.id) || link,
        thumbnailUrls: thumbnails(item),
        item: shared ? index + 1 : 1,
        seconds: num(item.duration),
      }
      // Một video có hai lần trong playlist thì chỉ tải một lần.
      const key = entryId(entry)
      if (known.has(key)) continue
      if (entries.length >= MAX_PLAYLIST_VIDEOS) {
        cut = true
        continue
      }
      known.add(key)
      entries.push(entry)
    }
  }
  add(top)
  return {
    title: text(data.title) || text(data.id),
    site: siteName(data, url),
    uploader: uploaderOf(data),
    entries,
    cut,
  }
}

/** Link một video có kèm playlist (YouTube `watch?v=…&list=…`): phải hỏi thêm một lần để biết số video. */
export function mayHavePlaylist(url: string): boolean {
  return new URL(url).searchParams.has('list')
}

// ---- Tiến độ ----

export type VideoProgress =
  | { kind: 'bytes'; finished: boolean; received: number; total: number; speed: number | null }
  | { kind: 'step' }

const field = (v: string | undefined): number | null => {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 ? n : null
}

/** Một dòng stdout; null nếu không phải dòng tiến độ của Tabby. */
export function parseProgress(line: string): VideoProgress | null {
  const [mark, status, ...rest] = line.trim().split(' ')
  if (mark === STEP) {
    return status === 'started' && rest[0] !== 'MoveFiles' ? { kind: 'step' } : null
  }
  if (mark !== PROGRESS) return null
  const received = field(rest[0]) ?? 0
  return {
    kind: 'bytes',
    finished: status === 'finished',
    received,
    total: Math.round(field(rest[1]) ?? field(rest[2]) ?? received),
    speed: field(rest[3]),
  }
}

// ---- Lỗi ----

/** Bộ lọc mạng (`video-guard.ts`) trả chữ này khi chặn địa chỉ mạng nhà. */
export const BLOCKED_REASON = 'Tabby-Blocked-Address'

const ERROR_PATTERNS: readonly [VideoErrorCode, RegExp][] = [
  ['badLink', new RegExp(BLOCKED_REASON)],
  ['drm', /\bDRM\b/],
  // "Private video. Sign in if you've been granted access": người được mời xem được khi đăng nhập.
  ['login', /private video.*sign in/i],
  ['limited', /rate.?limited|try again later|HTTP Error 429/i],
  ['bot', /confirm you.?re not a bot|captcha|unusual traffic/i],
  [
    'removed',
    /private video|has been removed|video unavailable|no longer available|account.*terminated|HTTP Error (404|410)/i,
  ],
  [
    'login',
    /log ?in|sign in|logged.in|cookies|members.only|join this channel|registered users|authentication|HTTP Error 401/i,
  ],
  [
    'region',
    /not (made this video )?available in your (country|location|region)|geo.?restrict|ip address is blocked/i,
  ],
  ['unsupported', /unsupported url|no video (formats )?(found|could be found)|there is no video/i],
  ['disk', /no space left|ENOSPC|Errno 28/i],
  [
    'network',
    /timed out|timeout|connection (reset|refused|aborted)|getaddrinfo|name resolution|unable to download|network is unreachable|ssl|HTTP Error \d+/i,
  ],
]

/** Dòng ERROR cuối cùng của yt-dlp, bỏ phần đầu `[trang] mã:`. */
export function errorLine(stderr: string): string {
  const line = stderr
    .split('\n')
    .filter((l) => l.startsWith('ERROR:'))
    .at(-1)
  return (line ?? '')
    .replace(/^ERROR:\s*/, '')
    .replace(/^\[[^\]]+\]\s*([^\s:]+:\s*)?/, '')
    .trim()
    .slice(0, 300)
}

export function classifyError(stderr: string): { code: VideoErrorCode; text: string } {
  const line = errorLine(stderr)
  const code = ERROR_PATTERNS.find(([, pattern]) => pattern.test(line))?.[0] ?? 'unknown'
  return { code, text: code === 'unknown' ? line : '' }
}

/** Cập nhật yt-dlp rồi thử lại cũng không khác: báo ngay. */
const FINAL: ReadonlySet<VideoErrorCode> = new Set([
  'badLink',
  'drm',
  'login',
  'cookieExpired',
  'cookieMissing',
  'removed',
  'region',
  'live',
  'disk',
  'tools',
  'stopped',
  // Thử lại ngay chỉ làm bị giới hạn lâu hơn.
  'limited',
])

export const worthRetry = (code: VideoErrorCode): boolean => !FINAL.has(code)

/** Dung lượng ước tính của mức đã chọn. */
export function expectedBytes(
  options: VideoOption[],
  audioBytes: number | null,
  request: Pick<VideoRequest, 'format'> & { quality: VideoQuality },
): number {
  if (request.format === 'mp3') return audioBytes ?? 0
  const usable = options.filter((o) => o.quality <= request.quality)
  return usable.at(-1)?.bytes ?? 0
}
