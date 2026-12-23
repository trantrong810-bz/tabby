// Chọn hàng kiểu Windows Explorer (Chi tiết), dùng chung cho bảng tài khoản, bảng proxy và thanh bên.

export interface RowSelection {
  ids: ReadonlySet<number>
  /** Đầu cố định của đoạn khi Shift+bấm, Shift+↑/↓. */
  anchor: number | null
  /** Hàng đang đứng (đầu di chuyển). */
  cursor: number | null
}

export const EMPTY_SELECTION: RowSelection = { ids: new Set(), anchor: null, cursor: null }

export interface Modifiers {
  ctrl?: boolean
  shift?: boolean
}

function span(order: readonly number[], from: number, to: number): number[] {
  const a = order.indexOf(from)
  const b = order.indexOf(to)
  if (a < 0 || b < 0) return [to]
  return order.slice(Math.min(a, b), Math.max(a, b) + 1)
}

/** Bấm: chọn một. Ctrl: thêm/bớt. Shift: chọn đoạn từ hàng neo (thêm Ctrl thì giữ phần đã chọn). */
export function clickRow(
  sel: RowSelection,
  order: readonly number[],
  id: number,
  { ctrl = false, shift = false }: Modifiers = {},
): RowSelection {
  if (shift) {
    const anchor = sel.anchor !== null && order.includes(sel.anchor) ? sel.anchor : id
    const range = span(order, anchor, id)
    return { ids: new Set(ctrl ? [...sel.ids, ...range] : range), anchor, cursor: id }
  }
  if (ctrl) return toggleRow(sel, id)
  return { ids: new Set([id]), anchor: id, cursor: id }
}

export function toggleRow(sel: RowSelection, id: number): RowSelection {
  const ids = new Set(sel.ids)
  if (!ids.delete(id)) ids.add(id)
  return { ids, anchor: id, cursor: id }
}

/** Chuột phải: hàng đã chọn thì giữ cả nhóm; hàng khác thì chọn riêng hàng đó. */
export function contextRow(sel: RowSelection, id: number): RowSelection {
  return sel.ids.has(id) ? { ...sel, cursor: id } : { ids: new Set([id]), anchor: id, cursor: id }
}

export type MoveKey = 'ArrowUp' | 'ArrowDown' | 'Home' | 'End' | 'PageUp' | 'PageDown'
const MOVE_KEYS: readonly string[] = ['ArrowUp', 'ArrowDown', 'Home', 'End', 'PageUp', 'PageDown']
export const isMoveKey = (key: string): key is MoveKey => MOVE_KEYS.includes(key)

/**
 * Phím di chuyển: chọn hàng mới; Shift thì kéo dài đoạn từ hàng neo (thêm Ctrl thì giữ phần đã
 * chọn); Ctrl không Shift thì chỉ dời hàng đang đứng, không đổi phần đã chọn. Danh sách rỗng thì
 * giữ nguyên.
 */
export function moveRow(
  sel: RowSelection,
  order: readonly number[],
  key: MoveKey,
  shift = false,
  page = 10,
  ctrl = false,
): RowSelection {
  if (order.length === 0) return sel
  const last = order.length - 1
  const at = sel.cursor === null ? -1 : order.indexOf(sel.cursor)
  const step: Record<MoveKey, number> = {
    ArrowUp: at < 0 ? last : at - 1,
    ArrowDown: at + 1,
    Home: 0,
    End: last,
    PageUp: at - page,
    PageDown: at + page,
  }
  const id = order[Math.max(0, Math.min(last, step[key]))]!
  if (ctrl && !shift) return { ...sel, cursor: id }
  return clickRow(sel, order, id, { shift, ctrl })
}
