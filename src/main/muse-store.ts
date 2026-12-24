// Lưu hạn mức, video và tác vụ của tài khoản Muse (bảng muse_quota, muse_videos, muse_tasks).
import type { DatabaseSync } from 'node:sqlite'
import type { MuseQuota, MuseReadError, MuseUsage } from '../shared/types'
import { newVideoKeys } from './muse-parse'

export type StoredMuseUsage = Omit<MuseUsage, 'reading'>

const DAY_MS = 24 * 60 * 60 * 1000

interface QuotaRow {
  week_used: number | null
  week_resets_on: string | null
  extra_used: number | null
  extra_left: number | null
  read_at: string | null
  error: string | null
  counting_since: string | null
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
      tasksDone: Number(tasks?.done ?? 0),
      tasksFailed: Number(tasks?.failed ?? 0),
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
}
