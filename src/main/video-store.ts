// Bảng `videos`: danh sách của tiện ích Tải video. Link chỉ giữ tới khi tải xong, để thử lại.
import type { DatabaseSync } from 'node:sqlite'
import type { ActivityActor } from '../shared/activity'
import {
  VIDEO_ERRORS,
  VIDEO_SUBTITLES,
  type VideoErrorCode,
  type VideoFormat,
  type VideoJobState,
  type VideoQuality,
  type VideoSubtitle,
} from '../shared/videos'

export interface VideoRow {
  id: number
  url: string
  videoId: string
  /** Video thứ mấy của link (bài đăng nhiều video), thường là 1. */
  item: number
  title: string
  site: string
  format: VideoFormat
  quality: VideoQuality
  subtitles: VideoSubtitle[]
  /** Dung lượng ước tính lúc đặt tải, rồi dung lượng thật khi xong. */
  bytes: number
  state: VideoJobState
  error: VideoErrorCode | null
  errorText: string
  path: string
  /** Các video đặt tải cùng lúc (playlist) chung một số: báo một lần khi cả nhóm xong. */
  batch: number
  actor: ActivityActor
  createdAt: string
  /** Tải bằng cookie của trang này; '' nếu không. */
  cookieSite: string
}

export type NewVideo = Pick<
  VideoRow,
  | 'url'
  | 'videoId'
  | 'item'
  | 'title'
  | 'site'
  | 'format'
  | 'quality'
  | 'subtitles'
  | 'bytes'
  | 'actor'
  | 'createdAt'
  | 'cookieSite'
>

const COLUMNS = `id, url, video_id, item, title, site, format, quality, subtitles, bytes, state, error,
  error_text, path, batch, actor, created_at, cookie_site`

function parseSubtitles(raw: unknown): VideoSubtitle[] {
  const parts = String(raw).split(',')
  return VIDEO_SUBTITLES.filter((s) => parts.includes(s))
}

const toRow = (r: Record<string, unknown>): VideoRow => ({
  id: Number(r.id),
  url: String(r.url),
  videoId: String(r.video_id),
  item: Number(r.item),
  title: String(r.title),
  site: String(r.site),
  format: r.format === 'mp3' ? 'mp3' : 'mp4',
  quality: Number(r.quality) as VideoQuality,
  subtitles: parseSubtitles(r.subtitles),
  bytes: Number(r.bytes),
  state: String(r.state) as VideoRow['state'],
  error: VIDEO_ERRORS.find((code) => code === r.error) ?? null,
  errorText: String(r.error_text),
  path: String(r.path),
  batch: Number(r.batch),
  actor: r.actor === 'ai' ? 'ai' : 'user',
  createdAt: String(r.created_at),
  cookieSite: String(r.cookie_site),
})

export class VideoStore {
  constructor(private readonly db: DatabaseSync) {
    // App tắt giữa chừng: file dở đã mất, chỉ thử lại từ đầu được.
    db.exec(
      "UPDATE videos SET state = 'failed', error = 'stopped' WHERE state IN ('waiting', 'running')",
    )
  }

  /** Mới nhất trước, không giới hạn số dòng (chủ dự án, 2027-01-02). */
  list(limit = -1): VideoRow[] {
    const sql = `SELECT ${COLUMNS} FROM videos ORDER BY id DESC LIMIT ?`
    return this.db.prepare(sql).all(limit).map(toRow)
  }

  /** Các video đặt tải cùng lúc. */
  batch(batch: number): VideoRow[] {
    const sql = `SELECT ${COLUMNS} FROM videos WHERE batch = ? ORDER BY id DESC`
    return this.db.prepare(sql).all(batch).map(toRow)
  }

  get(id: number): VideoRow | null {
    const row = this.db.prepare(`SELECT ${COLUMNS} FROM videos WHERE id = ?`).get(id)
    return row ? toRow(row) : null
  }

  /** Dòng chờ lâu nhất. */
  nextWaiting(): VideoRow | null {
    const row = this.db
      .prepare(`SELECT ${COLUMNS} FROM videos WHERE state = 'waiting' ORDER BY queued, id LIMIT 1`)
      .get()
    return row ? toRow(row) : null
  }

  /** Thêm một nhóm; trả id theo thứ tự. */
  add(videos: NewVideo[]): number[] {
    const insert = this.db.prepare(
      `INSERT INTO videos (url, video_id, item, title, site, format, quality, subtitles, bytes, actor,
        created_at, cookie_site, state) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'waiting')`,
    )
    const ids = videos.map((v) =>
      Number(
        insert.run(
          v.url,
          v.videoId,
          v.item,
          v.title,
          v.site,
          v.format,
          v.quality,
          v.subtitles.join(','),
          v.bytes,
          v.actor,
          v.createdAt,
          v.cookieSite,
        ).lastInsertRowid,
      ),
    )
    const first = ids[0] ?? 0
    const last = ids.at(-1) ?? 0
    this.db
      .prepare('UPDATE videos SET batch = ?, queued = id WHERE id BETWEEN ? AND ?')
      .run(first, first, last)
    return ids
  }

  running(id: number): void {
    this.db.prepare("UPDATE videos SET state = 'running' WHERE id = ?").run(id)
  }

  done(id: number, path: string, bytes: number): void {
    this.db
      .prepare("UPDATE videos SET state = 'done', url = '', path = ?, bytes = ? WHERE id = ?")
      .run(path, bytes, id)
  }

  failed(id: number, error: VideoErrorCode, errorText: string): void {
    this.db
      .prepare("UPDATE videos SET state = 'failed', error = ?, error_text = ? WHERE id = ?")
      .run(error, errorText, id)
  }

  cancelled(id: number): void {
    this.db.prepare("UPDATE videos SET state = 'cancelled' WHERE id = ?").run(id)
  }

  /** Xếp lại vào cuối hàng, thành một nhóm riêng của người vừa bấm (số âm, không trùng nhóm nào khác). */
  requeue(id: number, actor: ActivityActor): void {
    this.db
      .prepare(
        `UPDATE videos SET state = 'waiting', error = NULL, error_text = '', 
          batch = (SELECT MIN(0, MIN(batch)) - 1 FROM videos), actor = ?,
          queued = (SELECT MAX(queued) + 1 FROM videos) WHERE id = ?`,
      )
      .run(actor, id)
  }

  thumbnail(id: number): string | null {
    const row = this.db.prepare('SELECT thumbnail FROM videos WHERE id = ?').get(id)
    return typeof row?.thumbnail === 'string' ? row.thumbnail : null
  }

  setThumbnail(id: number, image: string): void {
    this.db.prepare('UPDATE videos SET thumbnail = ? WHERE id = ?').run(image, id)
  }

  remove(ids: readonly number[]): void {
    this.db
      .prepare('DELETE FROM videos WHERE id IN (SELECT value FROM json_each(?))')
      .run(JSON.stringify(ids))
  }

  /** Bỏ mọi dòng không còn tải; trả id của chúng. */
  clear(): number[] {
    return this.db
      .prepare("DELETE FROM videos WHERE state NOT IN ('waiting', 'running') RETURNING id")
      .all()
      .map((row) => Number(row.id))
  }
}
