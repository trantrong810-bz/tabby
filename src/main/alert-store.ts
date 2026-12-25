// Kho cảnh báo "Cần xử lý" (bảng `alerts`): mỗi việc một dòng, xử lý xong thì xóa dòng.
import type { DatabaseSync } from 'node:sqlite'
import type { AlertKind } from '../shared/alerts'

export interface AlertRow {
  kind: AlertKind
  targetId: number
  since: string
  /** Mức gấp; chỉ `proxyExpiry` có trên 1 (src/shared/alerts.ts, expiryStage). */
  stage: number
  seen: boolean
}

export class AlertStore {
  constructor(
    private readonly db: DatabaseSync,
    private readonly onChange: () => void = () => undefined,
  ) {}

  /** Báo một việc. true khi là việc mới hoặc sang mức gấp hơn (cần báo người dùng). */
  raise(kind: AlertKind, targetId: number, stage = 1, now = new Date()): boolean {
    const row = this.db
      .prepare('SELECT stage FROM alerts WHERE kind = ? AND target_id = ?')
      .get(kind, targetId)
    if (!row) {
      this.db
        .prepare(
          `INSERT INTO alerts (kind, target_id, since, stage, seen, dismissed)
           VALUES (?, ?, ?, ?, 0, 0)`,
        )
        .run(kind, targetId, now.toISOString(), stage)
      this.onChange()
      return true
    }
    const old = Number(row.stage)
    if (stage > old) {
      this.db
        .prepare(
          `UPDATE alerts SET stage = ?, since = ?, seen = 0, dismissed = 0
           WHERE kind = ? AND target_id = ?`,
        )
        .run(stage, now.toISOString(), kind, targetId)
      this.onChange()
      return true
    }
    if (stage < old) {
      this.db
        .prepare('UPDATE alerts SET stage = ? WHERE kind = ? AND target_id = ?')
        .run(stage, kind, targetId)
      this.onChange()
    }
    return false
  }

  /** Đã xử lý xong. */
  resolve(kind: AlertKind, targetId: number): void {
    const res = this.db
      .prepare('DELETE FROM alerts WHERE kind = ? AND target_id = ?')
      .run(kind, targetId)
    if (Number(res.changes) > 0) this.onChange()
  }

  /** Bỏ mọi cảnh báo loại này trừ các id trong `ids`. */
  keepOnly(kind: AlertKind, ids: ReadonlySet<number>): void {
    let changed = false
    for (const id of this.ids(kind)) {
      if (ids.has(id)) continue
      this.db.prepare('DELETE FROM alerts WHERE kind = ? AND target_id = ?').run(kind, id)
      changed = true
    }
    if (changed) this.onChange()
  }

  /** Người dùng gỡ: ẩn tới khi hết rồi bị lại, hoặc sang mức gấp hơn. */
  dismiss(kind: AlertKind, targetId: number): void {
    const res = this.db
      .prepare(
        `UPDATE alerts SET dismissed = 1
         WHERE kind = ? AND target_id = ? AND dismissed = 0`,
      )
      .run(kind, targetId)
    if (Number(res.changes) > 0) this.onChange()
  }

  /** Đã mở bảng thông báo. */
  markSeen(): void {
    const res = this.db.prepare('UPDATE alerts SET seen = 1 WHERE seen = 0').run()
    if (Number(res.changes) > 0) this.onChange()
  }

  /** Cảnh báo đang hiện (không kể đã gỡ), mới nhất trước. */
  list(): AlertRow[] {
    const rows = this.db
      .prepare(
        `SELECT kind, target_id, since, stage, seen FROM alerts
         WHERE dismissed = 0
         ORDER BY since DESC, kind, target_id`,
      )
      .all()
    return rows.map((row) => ({
      kind: String(row.kind) as AlertKind,
      targetId: Number(row.target_id),
      since: String(row.since),
      stage: Number(row.stage),
      seen: Number(row.seen) === 1,
    }))
  }

  /** Id đang có cảnh báo loại này, kể cả đã gỡ. */
  ids(kind: AlertKind): number[] {
    const rows = this.db
      .prepare('SELECT target_id FROM alerts WHERE kind = ? ORDER BY target_id')
      .all(kind)
    return rows.map((row) => Number(row.target_id))
  }
}
