import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type RefObject,
} from 'react'
import { flushSync } from 'react-dom'
import type { Point } from '../floating'
import type { RowLayout } from '../row-layout'
import {
  clickRow,
  contextRow,
  isMoveKey,
  moveRow,
  toggleRow,
  type RowSelection,
} from '../row-selection'

/** Chiều cao một hàng của bảng quản lý (px), khớp --table-row-height ở styles/tokens.css. */
export const TABLE_ROW_HEIGHT = 40
/** Hàng của tài khoản Muse khi có cột hạn mức, video hoặc tác vụ. */
export const MUSE_ROW_HEIGHT = 92
/** Bấm lại vào ô của hàng đang chọn: chờ chừng này để chắc không phải nhấp đúp (mở) rồi mới sửa. */
export const EDIT_DELAY_MS = 400

export interface EditingCell<K extends string> {
  id: number
  key: K
}

interface RowTableOptions<K extends string> {
  /** Id các hàng đang hiện, đúng thứ tự. */
  order: readonly number[]
  /** Vị trí hàng khi các hàng cao thấp khác nhau; không có = mọi hàng cao TABLE_ROW_HEIGHT. */
  layout?: RowLayout
  selection: RowSelection
  onSelection: (next: RowSelection) => void
  /** Các cột đang hiện sửa được, từ trái sang phải. */
  editable: readonly K[]
  /**
   * Enter, và nhấp đúp khi `doubleClick` là `'open'`. Không truyền = Enter không mở gì (bảng tài
   * khoản và bảng proxy: mở bằng menu chuột phải).
   */
  onOpen?: (id: number) => void
  /**
   * Nhấp đúp vào hàng: `'open'` (mặc định) mở; `'edit'` sửa ô vừa nhấp nếu ô đó sửa được, ô khác thì
   * không làm gì. Bảng tài khoản và bảng proxy dùng `'edit'` (chủ dự án, 2026-12-22 và 2026-12-24).
   */
  doubleClick?: 'open' | 'edit'
  /** Phím Delete. */
  onDelete: (ids: number[]) => void
}

export interface RowTable<K extends string> {
  tableRef: RefObject<HTMLTableElement | null>
  editing: EditingCell<K> | null
  /** Chữ đang gõ dở: hàng bị gỡ khỏi DOM khi cuộn vẫn không mất. */
  draft: RefObject<string | null>
  /** Đóng ô đang sửa; `step` ±1 thì sang ô sửa được kế bên; `refocus` đưa bàn phím về bảng. */
  endEdit: (cell: EditingCell<K>, step: -1 | 0 | 1, refocus: boolean) => void
  menuAt: Point | null
  closeMenu: () => void
  tableProps: Record<string, unknown>
  rowProps: (id: number) => {
    id: string
    'aria-selected': boolean
    className: string | undefined
    onMouseDown: (event: MouseEvent) => void
    onClick: (event: MouseEvent) => void
    onDoubleClick: (event: MouseEvent) => void
    onContextMenu: (event: MouseEvent) => void
  }
}

const isControl = (target: EventTarget): boolean =>
  (target as Element).closest('button, input, select, textarea, a, .menu-list') !== null
/** Ô đang nhận chữ: phím Delete, Ctrl+A, mũi tên thuộc về ô đó, không phải bảng. */
const takesText = (target: EventTarget): boolean =>
  (target as Element).closest('input:not([type="checkbox"]), select, textarea, .menu-list') !== null

/**
 * Bảng quản lý hoạt động như danh sách file của Windows (sửa giao diện đợt 4, mục 19–21): bấm / Ctrl /
 * Shift để chọn, ↑ ↓ Home End PageUp PageDown để duyệt, Ctrl + phím di chuyển chỉ đổi hàng đang đứng
 * (không đổi phần đã chọn), Space chọn / bỏ chọn hàng đang đứng, Ctrl+A chọn hết, Enter hoặc nhấp
 * đúp mở (hai bảng quản lý: không), Delete xóa, F2 hoặc bấm lại vào ô để sửa, chuột phải (hoặc phím
 * Menu, Shift+F10) mở menu.
 */
export function useRowTable<K extends string>({
  order,
  layout,
  selection,
  onSelection,
  editable,
  onOpen,
  onDelete,
  doubleClick = 'open',
}: RowTableOptions<K>): RowTable<K> {
  const base = useId()
  const tableRef = useRef<HTMLTableElement>(null)
  const [editing, setEditing] = useState<EditingCell<K> | null>(null)
  const [menuAt, setMenuAt] = useState<Point | null>(null)
  const draft = useRef<string | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastKey = useRef<string | null>(null)

  const cancelTimer = useCallback((): void => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
  }, [])
  useEffect(() => cancelTimer, [cancelTimer])

  const focusTable = (): void => tableRef.current?.focus({ preventScroll: true })

  /** Cuộn vừa đủ để thấy hàng (hàng có thể chưa vẽ). */
  const reveal = (id: number): void => {
    const table = tableRef.current
    const scroller = table?.parentElement
    const index = order.indexOf(id)
    if (!table || !scroller || index < 0) return
    const head = table.tHead?.offsetHeight ?? 0
    const top = layout?.tops[index] ?? index * TABLE_ROW_HEIGHT
    const bottom = head + (layout?.tops[index + 1] ?? top + TABLE_ROW_HEIGHT)
    if (top < scroller.scrollTop) scroller.scrollTop = top
    else if (scroller.clientHeight > 0 && bottom > scroller.scrollTop + scroller.clientHeight)
      scroller.scrollTop = bottom - scroller.clientHeight
  }

  const beginEdit = (id: number, key: K): void => {
    cancelTimer()
    draft.current = null
    lastKey.current = key
    reveal(id)
    setEditing({ id, key })
  }

  const endEdit = (cell: EditingCell<K>, step: -1 | 0 | 1, refocus: boolean): void => {
    const next = step === 0 ? undefined : editable[editable.indexOf(cell.key) + step]
    if (next !== undefined) {
      beginEdit(cell.id, next)
      return
    }
    // Lưu xong thì người dùng có thể đã mở ô khác: chỉ đóng đúng ô này.
    setEditing((now) => (now?.id === cell.id && now.key === cell.key ? null : now))
    if (refocus) focusTable()
  }

  // Esc hủy sửa dù con trỏ đang ở đâu, và không lan ra để đóng cả màn.
  useEffect(() => {
    if (editing === null) return
    const onKey = (event: globalThis.KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      // Gỡ ô trước rồi mới chuyển focus: chuyển trước thì ô thấy "mất focus" và lưu mất.
      flushSync(() => setEditing(null))
      tableRef.current?.focus({ preventScroll: true })
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [editing])

  const visibleSelected = (): number[] => order.filter((id) => selection.ids.has(id))
  const cursor =
    selection.cursor !== null && order.includes(selection.cursor)
      ? selection.cursor
      : (visibleSelected()[0] ?? null)

  const onKeyDown = (event: KeyboardEvent<HTMLTableElement>): void => {
    if (takesText(event.target)) return
    cancelTimer()
    const ctrl = event.ctrlKey || event.metaKey
    if (isMoveKey(event.key) && !event.altKey) {
      event.preventDefault()
      const height = tableRef.current?.parentElement?.clientHeight ?? 0
      const averageRow = layout && order.length > 0 ? layout.total / order.length : TABLE_ROW_HEIGHT
      const page = Math.max(1, Math.floor(height / averageRow) - 2)
      const next = moveRow({ ...selection, cursor }, order, event.key, event.shiftKey, page, ctrl)
      onSelection(next)
      if (next.cursor !== null) reveal(next.cursor)
      return
    }
    if (ctrl && !event.altKey && event.key.toLowerCase() === 'a') {
      event.preventDefault()
      onSelection({ ...selection, ids: new Set(order) })
      return
    }
    // Enter, Space, Delete trên một nút hay ô tick thuộc về nút đó.
    if (isControl(event.target)) return
    if (event.key === ' ' && cursor !== null) {
      event.preventDefault()
      onSelection(toggleRow(selection, cursor))
    } else if (event.key === 'Enter' && cursor !== null && onOpen) {
      event.preventDefault()
      onOpen(cursor)
    } else if (event.key === 'Delete') {
      const ids = visibleSelected()
      if (ids.length > 0) onDelete(ids)
    } else if (event.key === 'F2' && cursor !== null) {
      event.preventDefault()
      if (editable.length === 0) {
        onOpen?.(cursor)
        return
      }
      const key = editable.find((k) => k === lastKey.current) ?? editable[0]
      if (key !== undefined) beginEdit(cursor, key)
    }
  }

  /** Phím Menu / Shift+F10: sự kiện nổ trên chính bảng, mở menu cạnh hàng đang đứng. */
  const onTableContextMenu = (event: MouseEvent): void => {
    if (event.target !== event.currentTarget || cursor === null) return
    event.preventDefault()
    if (!selection.ids.has(cursor)) onSelection(contextRow(selection, cursor))
    const box = document.getElementById(`${base}-${cursor}`)?.getBoundingClientRect()
    setMenuAt({ x: (box?.left ?? 0) + 48, y: box?.bottom ?? 0 })
  }

  return {
    tableRef,
    editing,
    draft,
    endEdit,
    menuAt,
    closeMenu: () => {
      setMenuAt(null)
      focusTable()
    },
    tableProps: {
      ref: tableRef,
      role: 'grid',
      tabIndex: 0,
      'aria-multiselectable': true,
      'aria-activedescendant': cursor === null ? undefined : `${base}-${cursor}`,
      onKeyDown,
      onContextMenu: onTableContextMenu,
    },
    rowProps: (id) => ({
      id: `${base}-${id}`,
      'aria-selected': selection.ids.has(id),
      className:
        [selection.ids.has(id) && 'selected', id === cursor && 'cursor']
          .filter(Boolean)
          .join(' ') || undefined,
      onMouseDown: (event) => {
        // Shift/Ctrl+bấm và nhấp đúp là để chọn hàng, không bôi đen chữ.
        if (isControl(event.target)) return
        if (event.shiftKey || event.ctrlKey || event.metaKey || event.detail > 1) {
          event.preventDefault()
          focusTable()
        }
      },
      onClick: (event) => {
        cancelTimer()
        if (isControl(event.target)) return
        const ctrl = event.ctrlKey || event.metaKey
        const alone = selection.ids.size === 1 && selection.ids.has(id)
        const col = (event.target as Element).closest<HTMLElement>('[data-col]')?.dataset.col
        const key = editable.find((k) => k === col)
        lastKey.current = key ?? lastKey.current
        onSelection(clickRow(selection, order, id, { ctrl, shift: event.shiftKey }))
        if (alone && !ctrl && !event.shiftKey && event.detail <= 1 && key !== undefined)
          timer.current = setTimeout(() => beginEdit(id, key), EDIT_DELAY_MS)
      },
      onDoubleClick: (event) => {
        cancelTimer()
        if (isControl(event.target) || event.ctrlKey || event.metaKey || event.shiftKey) return
        if (doubleClick === 'open') {
          onOpen?.(id)
          return
        }
        const col = (event.target as Element).closest<HTMLElement>('[data-col]')?.dataset.col
        const key = editable.find((k) => k === col)
        if (key === undefined) return
        onSelection(clickRow(selection, order, id, { ctrl: false, shift: false }))
        beginEdit(id, key)
      },
      onContextMenu: (event) => {
        if (takesText(event.target)) return
        event.preventDefault()
        event.stopPropagation()
        cancelTimer()
        onSelection(contextRow(selection, id))
        setMenuAt({ x: event.clientX, y: event.clientY })
      },
    }),
  }
}
