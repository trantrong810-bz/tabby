// Thay đổi của một danh sách có id, mới nhất trước: main chỉ gửi dòng vừa đổi, không gửi lại cả danh sách.
// CHỈ CLAUDE sửa file này.

export interface ListChange<T> {
  /** Dòng mới hoặc vừa đổi. */
  rows: T[]
  /** Id các dòng đã bỏ. */
  gone: number[]
}

/** Ghép thay đổi vào danh sách; dòng chưa có thì vào đúng chỗ theo id, lớn trước. */
export function applyChange<T extends { id: number }>(
  list: readonly T[],
  { rows, gone }: ListChange<T>,
): T[] {
  const changed = new Map(rows.map((row) => [row.id, row]))
  const dropped = new Set(gone)
  const kept: T[] = []
  for (const old of list) {
    if (dropped.has(old.id)) continue
    kept.push(changed.get(old.id) ?? old)
    changed.delete(old.id)
  }
  const added = [...changed.values()].filter((row) => !dropped.has(row.id))
  return added.length === 0 ? kept : [...added, ...kept].sort((a, b) => b.id - a.id)
}
