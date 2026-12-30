import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type RefObject,
} from 'react'
import type { Account } from '../../../shared/types'
import type { BrowserRow } from '../browser-list'
import { isMoveKey, moveRow } from '../row-selection'
import { ROW_HEIGHT } from './useVisibleRows'

interface SidebarSelectionInput {
  rows: readonly BrowserRow[]
  /** Mọi tài khoản khớp bộ lọc (Ctrl+A). */
  matchingIds: readonly number[]
  selectedIds: ReadonlySet<number>
  onSelectionChange: ((ids: Set<number>) => void) | undefined
  scrollRef: RefObject<HTMLDivElement | null>
  listRef: RefObject<HTMLUListElement | null>
  /** Các hàng đang được vẽ. */
  start: number
  end: number
  /** Đang mở menu: phím là của menu. */
  menuOpen: boolean
  /** `key` của hàng đang sửa tên. */
  renaming: string | null
  onRename: (key: string | null) => void
  canRename: (row: BrowserRow) => boolean
}

/** Chọn và duyệt các hàng ở thanh bên bằng chuột và bàn phím. */
export function useSidebarSelection({
  rows,
  matchingIds,
  selectedIds,
  onSelectionChange,
  scrollRef,
  listRef,
  start,
  end,
  menuOpen,
  renaming,
  onRename,
  canRename,
}: SidebarSelectionInput) {
  // Tài khoản đang được chọn bằng một cú bấm (chỉ tô sáng, chưa mở): rà soát UI 2026-12-21, mục 6.
  const [focusedId, setFocusedId] = useState<number | null>(null)
  const anchorRef = useRef<number | null>(null)
  const focusKeyRef = useRef<string | null>(null)

  /** Các hàng đang hiện để duyệt bằng phím; "Trống" và dòng trình duyệt là id âm, không chọn nhiều được. */
  const visibleAccountIds = useMemo(
    () =>
      rows.map((row) =>
        row.kind === 'account' ? row.account.id : row.kind === 'blank' ? row.tab.id : row.id,
      ),
    [rows],
  )

  // Sau ↑/↓ (duyệt): đưa focus tới đúng hàng, kể cả khi hàng vừa được vẽ.
  useEffect(() => {
    const key = focusKeyRef.current
    if (key === null) return
    const button = listRef.current?.querySelector<HTMLElement>(`[data-row-key="${key}"] .nav-row`)
    if (button) {
      button.focus()
      focusKeyRef.current = null
    }
  }, [rows, start, end, renaming, listRef])

  const select = (ids: Iterable<number>): void =>
    onSelectionChange?.(new Set([...ids].filter((id) => id > 0)))

  /** Tô sáng một hàng, bỏ nhóm đang chọn. */
  const focusOnly = (id: number): void => {
    if (selectedIds.size > 0) select([])
    setFocusedId(id)
  }

  /** Bấm hàng "Trống" hoặc dòng trình duyệt: không chọn nhiều được. */
  const onRowClick = (id: number): void => {
    anchorRef.current = id
    focusOnly(id)
  }

  const onAccountClick = (event: MouseEvent, account: Account): void => {
    const additive = event.ctrlKey || event.metaKey
    if (event.shiftKey) {
      const anchor = anchorRef.current ?? account.id
      const from = visibleAccountIds.indexOf(anchor)
      const to = visibleAccountIds.indexOf(account.id)
      if (from >= 0 && to >= 0) {
        const span = visibleAccountIds.slice(Math.min(from, to), Math.max(from, to) + 1)
        select(additive ? [...selectedIds, ...span] : span)
        anchorRef.current = anchor
        return
      }
    }
    anchorRef.current = account.id
    if (additive) {
      const next = new Set(selectedIds)
      if (next.has(account.id)) next.delete(account.id)
      else next.add(account.id)
      select(next)
      return
    }
    // Bấm một lần chỉ chọn tài khoản; mở bằng bấm đúp, Enter hoặc chuột phải › Đi tới.
    focusOnly(account.id)
  }

  /** Đưa bàn phím tới hàng của tài khoản, cuộn vừa đủ để thấy. */
  const focusAccount = (id: number): void => {
    const key = `a${id}`
    const index = rows.findIndex((row) => row.key === key)
    const scroller = scrollRef.current
    const list = listRef.current
    if (index < 0 || !scroller || !list) return
    const box = scroller.getBoundingClientRect()
    const top = list.getBoundingClientRect().top + index * ROW_HEIGHT
    if (top < box.top) scroller.scrollTop -= box.top - top
    else if (top + ROW_HEIGHT > box.bottom) scroller.scrollTop += top + ROW_HEIGHT - box.bottom
    const button = list.querySelector<HTMLElement>(`[data-row-key="${key}"] .nav-row`)
    if (button) button.focus({ preventScroll: true })
    else focusKeyRef.current = key
  }

  const onListKeyDown = (event: KeyboardEvent<HTMLUListElement>): void => {
    if (menuOpen) return
    const target = event.target as Element
    if (target.closest('.cell-editor')) {
      // Đang gõ tên: các phím là của ô chữ, chỉ Esc bỏ việc sửa.
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      focusKeyRef.current = renaming
      onRename(null)
      return
    }
    if (event.key === 'F2' && !event.altKey) {
      const key = target.closest<HTMLElement>('[data-row-key]')?.dataset.rowKey
      const row = rows.find((r) => r.key === key)
      if (row && canRename(row)) {
        event.preventDefault()
        onRename(row.key)
      }
      return
    }
    const ctrl = event.ctrlKey || event.metaKey
    const onRow = target.closest('.nav-row') !== null
    if (onRow && isMoveKey(event.key) && !event.altKey && !ctrl) {
      // ↑ ↓ duyệt, Shift+↑ ↓ chọn thêm: giống hai bảng quản lý (đợt 4, mục 21).
      event.preventDefault()
      const rowKey = target.closest<HTMLElement>('[data-row-key]')?.dataset.rowKey
      const cursor = rowKey === undefined ? null : Number(rowKey.slice(1))
      const next = moveRow(
        { ids: selectedIds, anchor: anchorRef.current ?? cursor, cursor },
        visibleAccountIds,
        event.key,
        event.shiftKey,
      )
      if (next.cursor === null) return
      anchorRef.current = next.anchor
      select(event.shiftKey ? next.ids : [])
      setFocusedId(next.cursor)
      focusAccount(next.cursor)
    } else if (ctrl && !event.altKey && event.key.toLowerCase() === 'a') {
      event.preventDefault()
      select(matchingIds)
    } else if (event.key === 'Escape' && selectedIds.size > 0) {
      event.preventDefault()
      select([])
    }
  }

  return {
    focusedId,
    select,
    focusOnly,
    onRowClick,
    onAccountClick,
    onListKeyDown,
    /** Lần vẽ tới đưa bàn phím về hàng này. */
    refocusRow: (key: string): void => {
      focusKeyRef.current = key
    },
  }
}
