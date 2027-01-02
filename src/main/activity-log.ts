// Kho nhật ký thêm, sửa, xóa của chuông thông báo (bảng `activity`).
import type { DatabaseSync } from 'node:sqlite'
import {
  ACTIVITY_MAX_LIMIT,
  isStatusKind,
  type ActivityAction,
  type ActivityActor,
  type ActivityEntry,
  type ActivityField,
  type ActivityItem,
  type ActivityKind,
  type ActivityPage,
  type ActivityQuery,
} from '../shared/activity'

/** Giữ bấy nhiêu ngày gần nhất. */
export const ACTIVITY_RETENTION_DAYS = 90
/** Việc giống việc ngay trước trong khoảng này thì gộp thành một thông báo. */
export const ACTIVITY_MERGE_MS = 60_000
/** Sửa hoặc nhập cookie ngay sau khi thêm tài khoản là một phần của việc thêm, không ghi riêng. */
export const ACTIVITY_FRESH_MS = 10_000

type Row = Record<string, unknown>

const parseList = <T>(raw: unknown): T[] => {
  if (typeof raw !== 'string') return []
  try {
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? (parsed as T[]) : []
  } catch {
    return []
  }
}

const sameSet = <T>(a: T[], b: T[]): boolean => {
  const setA = new Set(a)
  return setA.size === b.length && b.every((v) => setA.has(v))
}

const union = <T>(old: T[], next: T[]): T[] => {
  const seen = new Set(old)
  const out = [...old]
  for (const v of next) {
    if (!seen.has(v)) {
      seen.add(v)
      out.push(v)
    }
  }
  return out
}

const nullableText = (value: unknown): string | null => (typeof value === 'string' ? value : null)

const nullableNumber = (value: unknown): number | null =>
  value === null || value === undefined ? null : Number(value)

const toItem = (row: Row): ActivityItem => ({
  id: Number(row.id),
  at: String(row.at),
  actor: String(row.actor) as ActivityActor,
  kind: String(row.kind) as ActivityKind,
  action: String(row.action) as ActivityAction,
  targetIds: parseList<number>(row.target_ids),
  name: String(row.name),
  typeName: nullableText(row.type_name),
  fields: parseList<ActivityField>(row.fields),
  amount: nullableNumber(row.amount),
  read: Number(row.read) === 1,
})

export class ActivityLog {
  constructor(
    private readonly db: DatabaseSync,
    private readonly onChange: () => void = () => undefined,
  ) {}

  record(entry: ActivityEntry, now = new Date()): void {
    if (entry.targetIds.length === 0) return
    const fresh =
      (entry.kind === 'account' && entry.action === 'update') ||
      (entry.kind === 'cookie' && entry.action === 'create')
    if (fresh && this.isPartOfAdd(entry, now)) return
    const last = this.db.prepare('SELECT * FROM activity ORDER BY id DESC LIMIT 1').get()
    if (last && this.canMerge(last, entry, now)) {
      this.merge(last, entry, now)
      this.onChange()
      return
    }
    const done = entry.actor === 'user' && !isStatusKind(entry.kind) ? 1 : 0
    this.db
      .prepare(
        `INSERT INTO activity
          (at, actor, kind, action, target_ids, name, type_name, fields, amount, seen, read)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        now.toISOString(),
        entry.actor,
        entry.kind,
        entry.action,
        JSON.stringify(entry.targetIds),
        entry.name,
        entry.typeName,
        JSON.stringify(entry.fields),
        entry.amount,
        done,
        done,
      )
    this.onChange()
  }

  /** Bỏ tài khoản khỏi các dòng "thêm" (thêm dở dang rồi hủy). */
  forget(accountId: number): void {
    const rows = this.db
      .prepare("SELECT id, target_ids FROM activity WHERE kind = 'account' AND action = 'create'")
      .all()
    let changed = false
    for (const row of rows) {
      const ids = parseList<number>(row.target_ids)
      if (!ids.includes(accountId)) continue
      const rest = ids.filter((id) => id !== accountId)
      if (rest.length === 0) {
        this.db.prepare('DELETE FROM activity WHERE id = ?').run(Number(row.id))
      } else {
        this.db
          .prepare('UPDATE activity SET target_ids = ? WHERE id = ?')
          .run(JSON.stringify(rest), Number(row.id))
      }
      changed = true
    }
    if (changed) this.onChange()
  }

  list(query: ActivityQuery): ActivityPage {
    const limit = Math.max(1, Math.min(ACTIVITY_MAX_LIMIT, Math.floor(query.limit)))
    const rows =
      query.accountId === null
        ? this.db.prepare('SELECT * FROM activity ORDER BY at DESC, id DESC LIMIT ?').all(limit)
        : this.db
            .prepare(
              `SELECT * FROM activity
               WHERE kind IN ('account', 'cookie')
                 AND EXISTS (
                   SELECT 1 FROM json_each(
                     CASE WHEN json_valid(activity.target_ids) THEN activity.target_ids ELSE '[]' END
                   )
                   WHERE json_each.value = ?
                 )
               ORDER BY at DESC, id DESC LIMIT ?`,
            )
            .all(query.accountId, limit)
    const unseenRow = this.db.prepare('SELECT COUNT(*) AS n FROM activity WHERE seen = 0').get()
    return {
      items: rows.map(toItem),
      unseen: Number(unseenRow?.n ?? 0),
    }
  }

  /** Đã mở bảng thông báo: số trên chuông về 0. */
  markSeen(): void {
    const res = this.db.prepare('UPDATE activity SET seen = 1 WHERE seen = 0').run()
    if (Number(res.changes) > 0) this.onChange()
  }

  /** null = mọi thông báo. */
  setRead(ids: number[] | null, read: boolean): void {
    if (ids !== null && ids.length === 0) return
    const idFilter = ids === null ? '' : ` AND id IN (${ids.map(() => '?').join(', ')})`
    const params = ids ?? []
    const res = read
      ? this.db
          .prepare(`UPDATE activity SET read = 1, seen = 1 WHERE (read = 0 OR seen = 0)${idFilter}`)
          .run(...params)
      : this.db.prepare(`UPDATE activity SET read = 0 WHERE read = 1${idFilter}`).run(...params)
    if (Number(res.changes) > 0) this.onChange()
  }

  remove(id: number): void {
    const res = this.db.prepare('DELETE FROM activity WHERE id = ?').run(id)
    if (Number(res.changes) > 0) this.onChange()
  }

  /** Xóa dòng cũ; trả số dòng đã xóa. */
  prune(now = new Date(), days = ACTIVITY_RETENTION_DAYS): number {
    const cutoff = new Date(now.getTime() - days * 24 * 60 * 60 * 1000).toISOString()
    const removed = Number(this.db.prepare('DELETE FROM activity WHERE at < ?').run(cutoff).changes)
    if (removed > 0) this.onChange()
    return removed
  }

  private isPartOfAdd(entry: ActivityEntry, now: Date): boolean {
    const cutoff = new Date(now.getTime() - ACTIVITY_FRESH_MS).toISOString()
    const rows = this.db
      .prepare(
        `SELECT target_ids FROM activity
         WHERE kind = 'account' AND action = 'create' AND actor = ? AND at >= ?`,
      )
      .all(entry.actor, cutoff)
    return rows.some((row) => {
      const ids = new Set(parseList<number>(row.target_ids))
      return entry.targetIds.every((id) => ids.has(id))
    })
  }

  private canMerge(row: Row, entry: ActivityEntry, now: Date): boolean {
    if (String(row.actor) !== entry.actor) return false
    if (String(row.kind) !== entry.kind) return false
    if (String(row.action) !== entry.action) return false
    // Mỗi video (hoặc playlist) một thông báo có tên.
    if (entry.kind === 'video') return false
    const cutoff = new Date(now.getTime() - ACTIVITY_MERGE_MS).toISOString()
    if (String(row.at) < cutoff) return false
    const seenByDefault = entry.actor === 'user' && !isStatusKind(entry.kind)
    if (!seenByDefault && (Number(row.seen) !== 0 || Number(row.read) !== 0)) return false
    if (sameSet(parseList<number>(row.target_ids), entry.targetIds)) return true
    if (entry.kind === 'cookie') return false
    return sameSet(parseList<ActivityField>(row.fields), entry.fields)
  }

  private merge(row: Row, entry: ActivityEntry, now: Date): void {
    const ids = union(parseList<number>(row.target_ids), entry.targetIds)
    const fields = union(parseList<ActivityField>(row.fields), entry.fields)
    const oldAmount = nullableNumber(row.amount)
    const amount =
      oldAmount === null && entry.amount === null ? null : (oldAmount ?? 0) + (entry.amount ?? 0)
    const oldType = nullableText(row.type_name)
    const typeName = oldType === entry.typeName ? oldType : null
    const name = ids.length === 1 ? entry.name : ''
    this.db
      .prepare(
        `UPDATE activity
         SET at = ?, target_ids = ?, name = ?, type_name = ?, fields = ?, amount = ?
         WHERE id = ?`,
      )
      .run(
        now.toISOString(),
        JSON.stringify(ids),
        name,
        typeName,
        JSON.stringify(fields),
        amount,
        Number(row.id),
      )
  }
}
