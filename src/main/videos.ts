// Tiện ích Tải video: xem link, hàng đợi (từng video một), thử lại sau khi cập nhật yt-dlp, báo khi xong.
// Mỗi lượt tải cũng là một dòng ở hộp Tải về (DownloadManager), hủy ở đâu cũng được.
import { basename, dirname, extname, join } from 'node:path'
import type { ActivityActor } from '../shared/activity'
import { NotFoundError } from '../shared/ipc-contract'
import {
  VIDEO_QUALITIES,
  type VideoErrorCode,
  type VideoInfo,
  type VideoJob,
  type VideoRequest,
  type VideoState,
} from '../shared/videos'
import type { DownloadManager } from './downloads'
import { VideoItem } from './video-item'
import type { VideoKit } from './video-kit'
import { VideoError, VideoPrograms, type ProgramsDeps } from './video-programs'
import type { NewVideo, VideoRow, VideoStore } from './video-store'
import {
  classifyError,
  downloadArgs,
  expectedBytes,
  infoArgs,
  isPlayable,
  isPlaylist,
  mayHavePlaylist,
  OUTPUT_STEM,
  parsePlaylist,
  parseProgress,
  parseVideo,
  pickSubtitles,
  videoStem,
  worthRetry,
  type ParsedPlaylist,
} from './yt-dlp'

const PUBLISH_MS = 500
const INFO_TIMEOUT_MS = 90_000
/** Đọc playlist quanh một video: lâu hơn thì bỏ, chỉ tải video. */
const PLAYLIST_TIMEOUT_MS = 30_000
/** Xem link rồi bấm Tải trong khoảng này thì không phải hỏi trang lần nữa. */
const LOOK_TTL_MS = 10 * 60_000
const MAX_LOOKS = 20
/** Ít hơn chừng này thì không bắt đầu tải. */
export const MIN_FREE_BYTES = 500 * 1024 * 1024

const timedOut = (signal: AbortSignal): boolean =>
  signal.reason instanceof DOMException && signal.reason.name === 'TimeoutError'

/** Một lần đặt tải (một video hoặc cả playlist) vừa xong hết. */
export interface VideoReport {
  actor: ActivityActor
  done: { id: number; title: string }[]
  failed: { id: number; title: string; error: VideoErrorCode }[]
}

export interface VideosDeps extends ProgramsDeps {
  store: VideoStore
  kit: Pick<VideoKit, 'ready' | 'paths' | 'update' | 'state'>
  downloads: Pick<DownloadManager, 'begin'>
  /** Link tới máy công khai (không phải mạng nhà). */
  allowed(url: string): boolean
  /** Ảnh JPEG data URL từ địa chỉ đầu tiên đọc được; null nếu không có. */
  image(urls: string[]): Promise<string | null>
  /** Chỗ trống ở thư mục tải về; null nếu không biết. */
  freeBytes(): Promise<number | null>
  /** File đang tải: cùng ổ với thư mục tải về, để xong chỉ cần đổi tên. */
  partDir: string
  files: {
    exists(path: string): boolean
    size(path: string): number
    makeDir(path: string): Promise<void>
    removeDir(path: string): Promise<void>
    removeFile(path: string): Promise<void>
    list(path: string): Promise<string[]>
    move(from: string, to: string): Promise<void>
  }
  openPath(path: string): Promise<string>
  showItemInFolder(path: string): void
  publish(state: VideoState): void
  report(report: VideoReport): void
  now?(): number
  log?(message: string, error?: unknown): void
}

/** Kết quả xem một link. */
interface Look {
  at: number
  info: VideoInfo
  videoId: string
  thumbnailUrls: string[]
  playlist: ParsedPlaylist | null
}

interface Active {
  row: VideoRow
  abort: AbortController
  item: VideoItem
  received: number
  total: number
  speed: number | null
  finishing: boolean
}

export class Videos {
  private readonly looks = new Map<string, Look>()
  /** Địa chỉ ảnh bìa của các dòng đang chờ. */
  private readonly covers = new Map<number, string[]>()
  private active: Active | null = null
  private stopped = false
  private publishTimer: NodeJS.Timeout | null = null
  private readonly programs: VideoPrograms

  constructor(private readonly deps: VideosDeps) {
    this.programs = new VideoPrograms(deps)
  }

  state(): VideoState {
    return { kit: this.deps.kit.state(), jobs: this.deps.store.list().map((r) => this.toJob(r)) }
  }

  job(id: number): VideoJob {
    return this.toJob(this.row(id))
  }

  /** Xem link. Ném VideoError. */
  async info(url: string, signal?: AbortSignal): Promise<VideoInfo> {
    return (await this.look(url, signal)).info
  }

  /** Thêm vào hàng đợi; trả id. Ném VideoError khi không xem được link. */
  async start(request: VideoRequest, actor: ActivityActor): Promise<number[]> {
    const look = await this.look(request.url)
    const { format, quality, subtitles } = request
    const base = {
      format,
      quality,
      subtitles: format === 'mp3' ? [] : subtitles,
      site: look.info.site,
      actor,
      createdAt: new Date(this.now()).toISOString(),
    }
    const whole = (request.playlist || look.info.playlistOnly) && look.playlist
    const videos: (NewVideo & { covers: string[] })[] = whole
      ? whole.entries.map((entry) => ({
          ...base,
          url: entry.url,
          videoId: entry.videoId,
          item: entry.item,
          title: entry.title,
          bytes: 0,
          covers: entry.thumbnailUrls,
        }))
      : [
          {
            ...base,
            url: request.url,
            videoId: look.videoId,
            item: 1,
            title: look.info.title,
            bytes: expectedBytes(look.info.options, look.info.audioBytes, request),
            covers: [],
          },
        ]
    const ids = this.deps.store.add(videos)
    ids.forEach((id, i) => this.covers.set(id, videos[i]?.covers ?? []))
    if (!whole && look.info.thumbnail !== null && ids[0] !== undefined)
      this.deps.store.setThumbnail(ids[0], look.info.thumbnail)
    this.publishNow()
    this.pump()
    return ids
  }

  cancel(id: number): void {
    const row = this.row(id)
    if (this.active?.row.id === id) this.active.abort.abort()
    else if (row.state === 'waiting') {
      this.deps.store.cancelled(id)
      this.covers.delete(id)
      this.reportBatch(row.batch)
      this.publishNow()
    }
  }

  retry(id: number, actor: ActivityActor): void {
    const row = this.row(id)
    if ((row.state !== 'failed' && row.state !== 'cancelled') || row.url === '')
      throw new NotFoundError('video cannot be retried')
    this.deps.store.requeue(id, actor)
    this.publishNow()
    this.pump()
  }

  remove(id: number): void {
    this.cancel(id)
    this.deps.store.remove(id)
    this.covers.delete(id)
    this.publishNow()
  }

  clear(): number {
    const count = this.deps.store.clear()
    this.publishNow()
    return count
  }

  thumbnail(id: number): string | null {
    return this.deps.store.thumbnail(id)
  }

  async open(id: number): Promise<void> {
    const path = this.finishedFile(id)
    const error = await this.deps.openPath(path)
    if (error !== '') throw new Error(error)
  }

  showInFolder(id: number): void {
    this.deps.showItemInFolder(this.finishedFile(id))
  }

  /** Tắt app: dừng tải, không ghi gì nữa (kho sắp đóng). Lần mở sau các dòng dở thành lỗi. */
  stop(): void {
    this.stopped = true
    if (this.publishTimer) clearTimeout(this.publishTimer)
    this.active?.abort.abort()
  }

  /** Gửi trạng thái cho giao diện, tối đa hai lần mỗi giây. */
  changed(): void {
    if (this.stopped || this.publishTimer) return
    this.publishTimer = setTimeout(() => {
      this.publishTimer = null
      this.publishNow()
    }, PUBLISH_MS)
  }

  private publishNow(): void {
    if (!this.stopped) this.deps.publish(this.state())
  }

  private now(): number {
    return this.deps.now?.() ?? Date.now()
  }

  private row(id: number): VideoRow {
    const row = this.deps.store.get(id)
    if (!row) throw new NotFoundError(`video ${id} not found`)
    return row
  }

  private finishedFile(id: number): string {
    const row = this.row(id)
    if (row.state !== 'done') throw new NotFoundError('video is not downloaded yet')
    if (!this.deps.files.exists(row.path)) {
      this.publishNow()
      throw new NotFoundError('file no longer exists')
    }
    return row.path
  }

  private toJob(row: VideoRow): VideoJob {
    const live = this.active?.row.id === row.id ? this.active : null
    const done = row.state === 'done'
    return {
      id: row.id,
      title: row.title,
      site: row.site,
      format: row.format,
      quality: row.quality,
      state: row.state,
      finishing: live?.finishing ?? false,
      receivedBytes: live?.received ?? (done ? row.bytes : 0),
      totalBytes: live?.total ?? row.bytes,
      speed: live?.speed ?? null,
      etaSeconds:
        live?.speed && live.total > live.received
          ? Math.ceil((live.total - live.received) / live.speed)
          : null,
      error: row.state === 'failed' ? (row.error ?? 'unknown') : null,
      errorText: row.state === 'failed' ? row.errorText : '',
      path: row.path,
      missing: done && !this.deps.files.exists(row.path),
      createdAt: row.createdAt,
    }
  }

  // ---- Xem link ----

  private async look(url: string, signal?: AbortSignal): Promise<Look> {
    const known = this.looks.get(url)
    if (known && this.now() - known.at < LOOK_TTL_MS) return known
    if (!this.deps.allowed(url)) throw new VideoError('badLink')
    if (!this.deps.kit.ready()) throw new VideoError('tools')
    const limit = AbortSignal.timeout(INFO_TIMEOUT_MS)
    const stop = signal ? AbortSignal.any([signal, limit]) : limit
    let look: Look
    try {
      look = await this.ask(url, stop)
    } catch (error) {
      if (!(error instanceof VideoError) || !worthRetry(error.code) || stop.aborted) throw error
      const updated = await this.programs.update()
      // Trang không có video thì hỏi lại cũng vậy, trừ khi vừa có bản yt-dlp mới.
      if (!updated && error.code === 'unsupported') throw error
      look = await this.ask(url, stop)
    }
    this.looks.delete(url)
    this.looks.set(url, look)
    for (const old of this.looks.keys()) {
      if (this.looks.size <= MAX_LOOKS) break
      this.looks.delete(old)
    }
    return look
  }

  private async ask(url: string, signal: AbortSignal): Promise<Look> {
    const data = await this.json(url, false, signal)
    if (isPlaylist(data)) {
      const playlist = parsePlaylist(data, url)
      const [first, ...rest] = playlist.entries
      if (!first) throw new VideoError('unsupported')
      // "Playlist" một video (một bài đăng có một video) thì là video đó; link y hệt thì giữ nguyên.
      if (rest.length === 0 && first.url !== url) {
        if (!this.deps.allowed(first.url)) throw new VideoError('badLink')
        const only = await this.ask(first.url, signal)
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
      this.playlistAround(url, signal),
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
  private async playlistAround(url: string, signal: AbortSignal): Promise<ParsedPlaylist | null> {
    if (!mayHavePlaylist(url)) return null
    const limit = AbortSignal.any([signal, AbortSignal.timeout(PLAYLIST_TIMEOUT_MS)])
    try {
      const data = await this.json(url, true, limit)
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
    playlist: boolean,
    signal: AbortSignal,
  ): Promise<Record<string, unknown>> {
    const kit = this.deps.kit.paths()
    const result = await this.programs.ytDlp(infoArgs(kit, url, playlist), { signal })
    if (signal.aborted) throw new VideoError(timedOut(signal) ? 'network' : 'stopped')
    try {
      const data: unknown = JSON.parse(result.stdout)
      if (typeof data === 'object' && data !== null) return data as Record<string, unknown>
    } catch {
      // Không có JSON: lý do ở stderr.
    }
    const { code, text } = classifyError(result.stderr)
    throw new VideoError(code, text)
  }

  // ---- Hàng đợi ----

  private pump(): void {
    if (this.active || this.stopped) return
    const row = this.deps.store.nextWaiting()
    if (!row) return
    const abort = new AbortController()
    const name = `${videoStem(row.title, row.videoId)}.${row.format}`
    const item = new VideoItem(name, row.url, row.bytes, () => abort.abort())
    this.active = {
      row,
      abort,
      item,
      received: 0,
      total: row.bytes,
      speed: null,
      finishing: false,
    }
    this.deps.store.running(row.id)
    void this.work(this.active)
  }

  private async work(active: Active): Promise<void> {
    const { row, abort, item } = active
    let failure: VideoError | null = null
    let bytes = 0
    try {
      this.publishNow()
      void this.cover(row.id)
      await this.check(row.url)
      this.deps.downloads.begin(item, '')
      await this.download(active)
      bytes = this.deps.files.size(item.path)
    } catch (error) {
      if (!(error instanceof VideoError)) this.deps.log?.('download failed', error)
      failure = error instanceof VideoError ? error : new VideoError('unknown', String(error))
    }
    if (this.stopped) return
    const { store } = this.deps
    if (failure === null) {
      item.progress(bytes, bytes)
      item.finish('completed')
      store.done(row.id, item.path, bytes)
    } else if (abort.signal.aborted) {
      item.finish('cancelled')
      store.cancelled(row.id)
    } else {
      item.finish('interrupted')
      store.failed(row.id, failure.code, failure.text)
    }
    this.active = null
    this.reportBatch(row.batch)
    this.publishNow()
    this.pump()
  }

  private async check(url: string): Promise<void> {
    if (!this.deps.allowed(url)) throw new VideoError('badLink')
    if (!this.deps.kit.ready()) throw new VideoError('tools')
    const free = await this.deps.freeBytes()
    if (free !== null && free < MIN_FREE_BYTES) throw new VideoError('disk')
  }

  /** Lỗi thì cập nhật yt-dlp, thử lại đúng một lần. */
  private async download(active: Active): Promise<void> {
    try {
      await this.attempt(active)
    } catch (error) {
      if (active.abort.signal.aborted) throw error
      if (!(error instanceof VideoError) || !worthRetry(error.code)) throw error
      await this.programs.update()
      if (active.abort.signal.aborted) throw error
      await this.attempt(active)
    }
  }

  private async attempt(active: Active): Promise<void> {
    const { row, abort, item } = active
    const { files, kit, partDir } = this.deps
    const out = join(partDir, 'out')
    /** Các phần (hình, tiếng) đã tải xong. */
    let before = 0
    const onLine = (line: string): void => {
      const step = parseProgress(line)
      if (!step) return
      if (step.kind === 'step') active.finishing = true
      else {
        active.finishing = false
        active.received = before + step.received
        active.total = Math.max(row.bytes, before + step.total)
        active.speed = step.speed
        if (step.finished) before = active.received
      }
      item.progress(active.received, active.total)
      this.changed()
    }
    try {
      await files.makeDir(out)
      const args = downloadArgs(kit.paths(), {
        url: row.url,
        request: row,
        item: row.item,
        dir: out,
        tempDir: join(partDir, 'tmp'),
      })
      const result = await this.programs.ytDlp(args, { signal: abort.signal, onLine })
      if (abort.signal.aborted) throw new VideoError('stopped')
      const made = join(out, `${OUTPUT_STEM}.${row.format}`)
      if (!files.exists(made)) {
        const { code, text } = classifyError(result.stderr)
        throw new VideoError(code, text)
      }
      await this.probe(made, abort.signal)
      await this.keep(active, out, made)
    } finally {
      await files.removeDir(partDir).catch(() => undefined)
    }
  }

  /** Trang có khi trả về rác thay cho video: phải đọc được hình hoặc tiếng. */
  private async probe(file: string, signal: AbortSignal): Promise<void> {
    const result = await this.programs.ffprobe(file, signal)
    if (signal.aborted) throw new VideoError('stopped')
    if (!isPlayable(result.stdout)) throw new VideoError('broken')
  }

  /** Đưa video và phụ đề sang thư mục tải về với tên thật; hỏng giữa chừng thì không để lại file nào. */
  private async keep({ row, item }: Active, out: string, made: string): Promise<void> {
    const { files } = this.deps
    const base = join(dirname(item.path), basename(item.path, extname(item.path)))
    const moves = pickSubtitles(await files.list(out), row.subtitles).map((s) => ({
      from: join(out, s.file),
      to: `${base}.${s.language}.srt`,
    }))
    const moved: string[] = []
    try {
      for (const { from, to } of [...moves, { from: made, to: item.path }]) {
        await files.move(from, to)
        moved.push(to)
      }
    } catch (error) {
      for (const path of moved) await files.removeFile(path).catch(() => undefined)
      throw error
    }
  }

  /** Ảnh bìa của video trong playlist, lấy khi tới lượt tải. */
  private async cover(id: number): Promise<void> {
    const urls = this.covers.get(id) ?? []
    this.covers.delete(id)
    if (urls.length === 0) return
    const image = await this.deps.image(urls)
    if (image === null || this.stopped || !this.deps.store.get(id)) return
    this.deps.store.setThumbnail(id, image)
  }

  private reportBatch(batch: number): void {
    const rows = this.deps.store.list().filter((r) => r.batch === batch)
    if (rows.some((r) => r.state === 'waiting' || r.state === 'running')) return
    const done = rows.filter((r) => r.state === 'done').map(({ id, title }) => ({ id, title }))
    const failed = rows
      .filter((r) => r.state === 'failed')
      .map(({ id, title, error }) => ({ id, title, error: error ?? 'unknown' }))
    const actor = rows[0]?.actor
    if (actor && done.length + failed.length > 0) this.deps.report({ actor, done, failed })
  }
}
