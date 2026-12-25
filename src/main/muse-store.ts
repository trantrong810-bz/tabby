// Lưu hạn mức, video và tác vụ của tài khoản Muse (bảng muse_quota, muse_videos,
// muse_tasks: AI báo, muse_activity: việc trong Activity, muse_reads: phần đọc hỏng và lúc bắt đầu đếm).
import type { DatabaseSync } from 'node:sqlite'
import type { MuseQuota, MuseReadError, MuseUsage } from '../shared/types'
import { minuteKey, newVideoKeys, TASK_SETTLE_MS, type MuseTask } from './muse-parse'

export type StoredMuseUsage = Omit<MuseUsage, 'reading'>

const DAY_MS = 24 * 60 * 60 * 1000
const DATED_KEY = /^\d{4}-\d\d-\d\d \d\d:\d\d /

interface QuotaRow {
  week_used: number | null
  week_resets_on: string | null
  extra_used: number | null
  extra_left: number | null
  read_at: string | null
  error: string | null
  counting_since: string | null
}

interface ReadsRow {
  videos_failed: number
  tasks_failed: number
  tasks_since: string | null
  base_done: number
  base_failed: number
}

export class MuseStore {
  constructor(
    private readonly db: DatabaseSync,
    private readonly now: () => Date = () => new Date(),
  ) {}

  usage(accountId: number): StoredMuseUsage {
    const now = this.now()
    const row = this.db
      .prepare(
        `SELECT week_used, week_resets_on, extra_used, extra_left, read_at, error, counting_since
         FROM muse_quota WHERE account_id = ?`,
      )
      .get(accountId) as QuotaRow | undefined
    const tasks = this.db
      .prepare('SELECT done, failed FROM muse_tasks WHERE account_id = ?')
      .get(accountId) as { done: number; failed: number } | undefined
    const reads = this.db
      .prepare(
        `SELECT videos_failed, tasks_failed, tasks_since, base_done, base_failed
         FROM muse_reads WHERE account_id = ?`,
      )
      .get(accountId) as ReadsRow | undefined

    const countVideos = this.db.prepare(
      `SELECT count(*) AS n FROM muse_videos
       WHERE account_id = ? AND counted = 1 AND seen_at >= ?`,
    )
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).toISOString()
    const dayAgo = new Date(now.getTime() - DAY_MS).toISOString()
    const videosToday = Number(
      (countVideos.get(accountId, startOfToday) as { n: number } | undefined)?.n ?? 0,
    )
    const videosDay = Number(
      (countVideos.get(accountId, dayAgo) as { n: number } | undefined)?.n ?? 0,
    )

    const baseDone = Number(reads?.base_done ?? 0)
    const baseFailed = Number(reads?.base_failed ?? 0)
    const rd = Math.max(0, Number(tasks?.done ?? 0) - baseDone)
    const rf = Math.max(0, Number(tasks?.failed ?? 0) - baseFailed)
    const counted = this.db
      .prepare(
        `SELECT
           COALESCE(SUM(CASE WHEN counted = 1 THEN 1 ELSE 0 END), 0) AS an,
           COALESCE(SUM(CASE WHEN counted = 1 AND failed = 1 THEN 1 ELSE 0 END), 0) AS af
         FROM muse_activity WHERE account_id = ?`,
      )
      .get(accountId) as { an: number; af: number } | undefined
    const an = Number(counted?.an ?? 0)
    const af = Number(counted?.af ?? 0)
    const total = Math.max(an, rd + rf)
    const failed = Math.min(total, Math.max(af, rf))

    const readAt = row?.read_at ?? null
    const quota: MuseQuota | null =
      row === undefined || readAt === null
        ? null
        : {
            weekUsed: row.week_used,
            weekResetsOn: row.week_resets_on,
            extraUsed: row.extra_used,
            extraLeft: row.extra_left,
          }

    return {
      accountId,
      quota,
      readAt,
      error: (row?.error ?? null) as MuseReadError | null,
      videosToday,
      videosDay,
      countingSince: row?.counting_since ?? null,
      videosUnread: Number(reads?.videos_failed ?? 0) === 1,
      tasksDone: baseDone + total - failed,
      tasksFailed: baseFailed + failed,
      tasksSince: reads?.tasks_since ?? null,
      tasksUnread: Number(reads?.tasks_failed ?? 0) === 1,
    }
  }

  saveQuota(accountId: number, quota: MuseQuota): void {
    this.db
      .prepare(
        `INSERT INTO muse_quota
           (account_id, week_used, week_resets_on, extra_used, extra_left, read_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(account_id) DO UPDATE SET
           week_used = excluded.week_used,
           week_resets_on = excluded.week_resets_on,
           extra_used = excluded.extra_used,
           extra_left = excluded.extra_left,
           read_at = excluded.read_at,
           error = NULL`,
      )
      .run(
        accountId,
        quota.weekUsed,
        quota.weekResetsOn,
        quota.extraUsed,
        quota.extraLeft,
        this.now().toISOString(),
      )
  }

  saveError(accountId: number, error: MuseReadError): void {
    this.db
      .prepare(
        `INSERT INTO muse_quota (account_id, error) VALUES (?, ?)
         ON CONFLICT(account_id) DO UPDATE SET error = excluded.error`,
      )
      .run(accountId, error)
  }

  saveVideos(accountId: number, keys: readonly string[]): void {
    const at = this.now().toISOString()
    this.db.exec('BEGIN')
    try {
      const row = this.db
        .prepare('SELECT counting_since FROM muse_quota WHERE account_id = ?')
        .get(accountId) as { counting_since: string | null } | undefined
      const insert = this.db.prepare(
        `INSERT INTO muse_videos (account_id, video_key, seen_at, counted) VALUES (?, ?, ?, ?)
         ON CONFLICT(account_id, video_key) DO NOTHING`,
      )

      if (row === undefined || row.counting_since === null) {
        if (row === undefined) {
          this.db
            .prepare('INSERT INTO muse_quota (account_id, counting_since) VALUES (?, ?)')
            .run(accountId, at)
        } else {
          this.db
            .prepare('UPDATE muse_quota SET counting_since = ? WHERE account_id = ?')
            .run(at, accountId)
        }
        const seen = new Set<string>()
        for (const key of keys) {
          if (seen.has(key)) continue
          seen.add(key)
          insert.run(accountId, key, at, 0)
        }
      } else {
        const rows = this.db
          .prepare('SELECT video_key FROM muse_videos WHERE account_id = ?')
          .all(accountId)
        const known = new Set(rows.map((r) => String((r as { video_key: unknown }).video_key)))
        const fresh = new Set(newVideoKeys(keys, known))
        const seen = new Set<string>()
        for (const key of keys) {
          if (seen.has(key) || known.has(key)) continue
          seen.add(key)
          insert.run(accountId, key, at, fresh.has(key) ? 1 : 0)
        }
      }
      this.db.exec('COMMIT')
    } catch (err) {
      this.db.exec('ROLLBACK')
      throw err
    }
  }

  addTasks(accountId: number, done: number, failed: number): void {
    this.db
      .prepare(
        `INSERT INTO muse_tasks (account_id, done, failed) VALUES (?, ?, ?)
         ON CONFLICT(account_id) DO UPDATE SET
           done = muse_tasks.done + excluded.done,
           failed = muse_tasks.failed + excluded.failed`,
      )
      .run(accountId, done, failed)
  }

  saveTasks(accountId: number, tasks: readonly MuseTask[]): void {
    const at = this.now().toISOString()
    this.db.exec('BEGIN')
    try {
      const reads = this.db
        .prepare('SELECT tasks_since FROM muse_reads WHERE account_id = ?')
        .get(accountId) as { tasks_since: string | null } | undefined
      const first = reads === undefined || reads.tasks_since === null

      if (first) {
        const totals = this.db
          .prepare('SELECT done, failed FROM muse_tasks WHERE account_id = ?')
          .get(accountId) as { done: number; failed: number } | undefined
        const baseDone = Number(totals?.done ?? 0)
        const baseFailed = Number(totals?.failed ?? 0)
        if (reads === undefined) {
          this.db
            .prepare(
              `INSERT INTO muse_reads (account_id, tasks_since, base_done, base_failed)
               VALUES (?, ?, ?, ?)`,
            )
            .run(accountId, at, baseDone, baseFailed)
        } else {
          this.db
            .prepare(
              `UPDATE muse_reads SET tasks_since = ?, base_done = ?, base_failed = ?
               WHERE account_id = ?`,
            )
            .run(at, baseDone, baseFailed, accountId)
        }
        const upsert = this.db.prepare(
          `INSERT INTO muse_activity (account_id, task_key, seen_at, counted, failed)
           VALUES (?, ?, ?, 0, ?)
           ON CONFLICT(account_id, task_key) DO UPDATE SET
             counted = 0,
             failed = excluded.failed`,
        )
        const seen = new Set<string>()
        for (const task of tasks) {
          if (seen.has(task.key)) continue
          seen.add(task.key)
          upsert.run(accountId, task.key, at, task.failed ? 1 : 0)
        }
      } else {
        const rows = this.db
          .prepare('SELECT task_key FROM muse_activity WHERE account_id = ?')
          .all(accountId)
        const known = new Set(rows.map((row) => String((row as { task_key: unknown }).task_key)))
        const fresh = new Set(
          newVideoKeys(
            tasks.map((task) => task.key),
            known,
          ),
        )
        // Lần đầu trang có thể chưa hiện hết: việc có giờ trước lúc bắt đầu đếm thì không tính.
        const from = minuteKey(new Date(Date.parse(reads.tasks_since!) - TASK_SETTLE_MS))
        const counts = (key: string): boolean =>
          fresh.has(key) && !(DATED_KEY.test(key) && key.slice(0, from.length) < from)
        const upsert = this.db.prepare(
          `INSERT INTO muse_activity (account_id, task_key, seen_at, counted, failed)
           VALUES (?, ?, ?, ?, ?)
           ON CONFLICT(account_id, task_key) DO UPDATE SET failed = excluded.failed`,
        )
        const seen = new Set<string>()
        for (const task of tasks) {
          if (seen.has(task.key)) continue
          seen.add(task.key)
          upsert.run(accountId, task.key, at, counts(task.key) ? 1 : 0, task.failed ? 1 : 0)
        }
      }
      this.db.exec('COMMIT')
    } catch (err) {
      this.db.exec('ROLLBACK')
      throw err
    }
  }

  saveReads(accountId: number, reads: { videosFailed: boolean; tasksFailed: boolean }): void {
    this.db
      .prepare(
        `INSERT INTO muse_reads (account_id, videos_failed, tasks_failed) VALUES (?, ?, ?)
         ON CONFLICT(account_id) DO UPDATE SET
           videos_failed = excluded.videos_failed,
           tasks_failed = excluded.tasks_failed`,
      )
      .run(accountId, reads.videosFailed ? 1 : 0, reads.tasksFailed ? 1 : 0)
  }
}
