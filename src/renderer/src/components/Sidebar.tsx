import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import type { Account, AccountType, TabState, TabStatus } from '../../../shared/types'
import { accountDisplayName } from '../../../shared/account-name'
import { accountMatches, normalizeText } from '../../../shared/text'
import { openByType } from '../browser-list'
import {
  CheckIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CloseIcon,
  FilterIcon,
  MoreIcon,
  PinIcon,
  PlusIcon,
} from './icons'
import { FilterPanel } from './FilterPanel'
import { MenuList, type MenuEntry } from './MenuList'
import { accountMenuItems } from '../account-menu'
import { TypeIcon } from './TypeIcon'
import type { Point } from '../floating'
import { isMoveKey, moveRow } from '../row-selection'

/** Chiều cao một hàng (= --row-height). Danh sách chỉ vẽ các hàng đang nhìn thấy. */
export const ROW_HEIGHT = 30
/** Số hàng vẽ thêm phía trên/dưới vùng nhìn thấy để cuộn không bị trống. */
const OVERSCAN = 12

interface SidebarProps {
  types: AccountType[]
  accounts: Account[]
  selectedAccountId: number | null
  /** Số thứ tự trình duyệt riêng của tài khoản; null nếu chưa mở (không hiện ở thanh bên). */
  slotFor: (accountId: number) => number | null
  /** Trạng thái tab của tài khoản (chấm ở cuối hàng, bộ lọc); null nếu chưa mở. */
  tabStatusFor?: (accountId: number) => TabStatus | null
  /** Các việc của menu tài khoản: đang chọn nhiều thì nhận cả nhóm (đợt 4, mục 7A). */
  onCloseTab?: (accounts: Account[]) => void
  /** "Bật": mở tab chạy nền, không chuyển sang. */
  onTurnOnAccount?: (accounts: Account[]) => void
  onSetAlwaysOn?: (accounts: Account[], alwaysOn: boolean) => void
  /** Phần đặt giữa đầu thanh bên và cây tài khoản (ô tìm nhanh, tab đang mở). */
  children?: ReactNode
  /** Chữ lọc danh sách (theo ID, tên, tên đăng nhập, ghi chú, nhãn). */
  filter?: string
  onFilterChange?: (filter: string) => void
  /** Tài khoản đang được chọn nhiều (Ctrl/Shift + bấm, Ctrl+A). */
  selectedIds?: ReadonlySet<number>
  onSelectionChange?: (ids: Set<number>) => void
  /** Báo các tài khoản đang khớp bộ lọc: App chỉ đếm và xóa trong số này (đợt 4, mục 6A). */
  onMatchingChange?: (ids: ReadonlySet<number>) => void
  onSelectAccount: (account: Account) => void
  onAddType: () => void
  /** Trình duyệt "Trống" đang mở (`tab.blank` có giá trị), nằm cùng tài khoản đang mở của loại. */
  blanks?: readonly TabState[]
  onOpenBlank: (type: AccountType) => void
  onSelectBlank?: (tab: TabState) => void
  onCloseBlank?: (tab: TabState) => void
  onEditType: (type: AccountType) => void
  onDeleteType: (type: AccountType) => void
  /** Mở màn Quản lý tài khoản ở loại này (menu ⋯ của loại). */
  onManageType?: (type: AccountType) => void
  onEditAccount: (accounts: Account[]) => void
  onDeleteAccount: (accounts: Account[]) => void
  /** Thứ tự mới của mọi loại (kéo thả, Alt+↑/↓). */
  onReorderTypes?: (ids: number[]) => void
}

/** Bộ lọc trạng thái (chip). Bộ lọc loại dùng id loại. Không lưu khi tắt app. */
type StatusFilter = 'sleeping' | 'alwaysOn'
const STATUS_FILTERS: StatusFilter[] = ['sleeping', 'alwaysOn']
const STATUS_LABEL: Record<StatusFilter, string> = {
  sleeping: 'sidebar.filterSleeping',
  alwaysOn: 'sidebar.filterAlwaysOn',
}

type Row =
  | { kind: 'type'; key: string; type: AccountType; count: number; expanded: boolean }
  | { kind: 'account'; key: string; account: Account }
  | { kind: 'blank'; key: string; tab: TabState }

type DropMark = { key: string; after: boolean }

const EMPTY_SET: ReadonlySet<number> = new Set()
const NO_BLANKS: readonly TabState[] = []

/** Đưa `id` tới trước/sau `targetId` trong `ids`. */
function moveId(ids: number[], id: number, targetId: number, after: boolean): number[] {
  const rest = ids.filter((x) => x !== id)
  const index = rest.indexOf(targetId)
  if (index < 0) return ids
  rest.splice(after ? index + 1 : index, 0, id)
  return rest
}

function sameOrder(a: number[], b: number[]): boolean {
  return a.length === b.length && a.every((x, i) => x === b[i])
}

/** Chấm trạng thái cuối hàng: đang chạy, hoặc mờ khi ngủ hay đã đóng để trả RAM. */
function StatusDot({ status }: { status: TabStatus | null }) {
  const { t } = useTranslation()
  if (status === null) return null
  if (status === 'active' || status === 'running')
    return <span className="status-dot" role="img" aria-label={t('palette.tabOpen')} />
  const label = status === 'sleeping' ? t('tabs.sleeping') : t('tabs.unloaded')
  return <span className="status-dot resting" role="img" aria-label={label} title={label} />
}

/**
 * Thanh bên tối: tên app + nút thêm loại, phần giữa (children), rồi "Loại tài khoản": mọi loại, dưới mỗi
 * loại chỉ có trình duyệt riêng đang mở (kể cả ngủ, chạy nền), xếp theo số thứ tự. Tài khoản chưa mở nằm
 * ở màn Quản lý tài khoản. Danh sách phẳng chỉ vẽ phần đang nhìn thấy.
 * Bấm: mở tab. Ctrl+bấm: chọn/bỏ chọn. Shift+bấm: chọn một dải. Ctrl+A: chọn mọi tài khoản đang hiện
 * (đang lọc thì chọn hết kết quả lọc). Esc: bỏ chọn.
 * ↑/↓: duyệt, Shift+↑/↓: chọn thêm, Enter: mở, Delete: xóa. Kéo thả hoặc Alt+↑/↓ để sắp xếp loại (khi không lọc).
 */
export function Sidebar(props: SidebarProps) {
  const {
    types,
    accounts,
    selectedAccountId,
    slotFor,
    tabStatusFor,
    onCloseTab,
    onTurnOnAccount,
    onSetAlwaysOn,
    children,
    filter = '',
    onFilterChange,
    selectedIds = EMPTY_SET,
    onSelectionChange,
    onMatchingChange,
    onSelectAccount,
    onAddType,
    blanks = NO_BLANKS,
    onOpenBlank,
    onSelectBlank,
    onCloseBlank,
    onEditType,
    onDeleteType,
    onManageType,
    onEditAccount,
    onDeleteAccount,
    onReorderTypes,
  } = props

  const { t } = useTranslation()
  const blankName = t('sidebar.blank')
  const [collapsedTypes, setCollapsedTypes] = useState<Set<number>>(() => new Set())
  const [openMenu, setOpenMenu] = useState<string | null>(null)
  /** Điểm bấm chuột phải của menu tài khoản đang mở; null = mở bằng nút ⋯. */
  const [menuAt, setMenuAt] = useState<Point | null>(null)
  // Tài khoản đang được chọn bằng một cú bấm (chỉ tô sáng, chưa mở): rà soát UI 2026-12-21, mục 6.
  const [focusedId, setFocusedId] = useState<number | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const anchorRef = useRef<number | null>(null)
  /** Loại đang được kéo. */
  const dragRef = useRef<number | null>(null)
  const focusKeyRef = useRef<string | null>(null)
  const [dropMark, setDropMark] = useState<DropMark | null>(null)
  const [range, setRange] = useState<{ start: number; end: number } | null>(null)

  const [statusFilters, setStatusFilters] = useState<ReadonlySet<StatusFilter>>(() => new Set())
  const [typeFilters, setTypeFilters] = useState<ReadonlySet<number>>(() => new Set())
  const hasChips = statusFilters.size > 0 || typeFilters.size > 0
  const clearChips = (): void => {
    setStatusFilters(new Set())
    setTypeFilters(new Set())
  }
  const filtering = filter.trim() !== '' || hasChips
  const canReorder = !filtering

  const toggleStatusFilter = (f: StatusFilter): void =>
    setStatusFilters((prev) => {
      const next = new Set(prev)
      if (!next.delete(f)) next.add(f)
      return next
    })
  const toggleTypeFilter = (id: number): void =>
    setTypeFilters((prev) => {
      const next = new Set(prev)
      if (!next.delete(id)) next.add(id)
      return next
    })

  // Bấm ra ngoài hoặc Esc thì đóng menu.
  useEffect(() => {
    if (openMenu === null) return
    const onPointer = (event: PointerEvent): void => {
      const menu = rootRef.current?.querySelector('[data-open-menu]')
      if (menu && !menu.contains(event.target as Node)) setOpenMenu(null)
    }
    // Esc chỉ đóng menu, không lan lên window để đóng luôn cả màn đang mở (rà soát giao diện đợt 2).
    const onKey = (event: globalThis.KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      setOpenMenu(null)
    }
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [openMenu])

  const totals = useMemo(() => {
    const map = new Map<number, number>()
    for (const { typeId } of accounts) map.set(typeId, (map.get(typeId) ?? 0) + 1)
    return map
  }, [accounts])

  /** Trình duyệt đang mở khớp bộ lọc, nhóm theo loại, xếp theo số thứ tự. */
  const byType = useMemo(() => {
    const shown = accounts.filter((account) => {
      if (!accountMatches(account, filter)) return false
      if (typeFilters.size > 0 && !typeFilters.has(account.typeId)) return false
      if (statusFilters.has('sleeping')) {
        const status = tabStatusFor?.(account.id) ?? null
        if (status !== 'sleeping' && status !== 'unloaded') return false
      }
      return !statusFilters.has('alwaysOn') || account.alwaysOn
    })
    return openByType(shown, slotFor)
  }, [accounts, filter, typeFilters, statusFilters, tabStatusFor, slotFor])

  /** Trình duyệt "Trống" khớp bộ lọc: tìm theo chữ "Trống" và tiêu đề trang. */
  const shownBlanks = useMemo(() => {
    const q = normalizeText(filter.trim())
    return blanks.filter((tab) => {
      const { typeId } = tab.blank!
      if (q !== '' && !normalizeText(`${blankName} ${tab.title}`).includes(q)) return false
      if (typeFilters.size > 0 && !typeFilters.has(typeId)) return false
      if (statusFilters.has('alwaysOn')) return false
      return (
        !statusFilters.has('sleeping') || tab.status === 'sleeping' || tab.status === 'unloaded'
      )
    })
  }, [blanks, blankName, filter, typeFilters, statusFilters])

  const rows = useMemo<Row[]>(() => {
    const result: Row[] = []
    for (const type of types) {
      const list = byType.get(type.id) ?? []
      const own = shownBlanks.filter((tab) => tab.blank!.typeId === type.id)
      if (filtering && list.length === 0 && own.length === 0) continue
      const expanded = filtering || !collapsedTypes.has(type.id)
      const count = totals.get(type.id) ?? 0
      result.push({ kind: 'type', key: `t${type.id}`, type, count, expanded })
      if (!expanded) continue
      const open: { slot: number; row: Row }[] = [
        ...list.map((account) => ({
          slot: slotFor(account.id) ?? 0,
          row: { kind: 'account' as const, key: `a${account.id}`, account },
        })),
        ...own.map((tab) => ({
          slot: tab.slot,
          row: { kind: 'blank' as const, key: `a${tab.id}`, tab },
        })),
      ]
      open.sort((a, b) => a.slot - b.slot)
      result.push(...open.map((item) => item.row))
    }
    return result
  }, [types, byType, totals, filtering, collapsedTypes, shownBlanks, slotFor])

  /** Mọi tài khoản khớp bộ lọc theo thứ tự hiện (kể cả trong loại đang thu gọn). */
  const matchingIds = useMemo(
    () => types.flatMap((type) => (byType.get(type.id) ?? []).map((a) => a.id)),
    [types, byType],
  )
  /** Các hàng đang hiện để duyệt bằng phím; trình duyệt "Trống" là id âm, không chọn nhiều được. */
  const visibleAccountIds = useMemo(
    () =>
      rows.flatMap((row) =>
        row.kind === 'account' ? [row.account.id] : row.kind === 'blank' ? [row.tab.id] : [],
      ),
    [rows],
  )

  useEffect(() => {
    onMatchingChange?.(new Set(matchingIds))
  }, [matchingIds, onMatchingChange])

  // Chỉ vẽ các hàng trong vùng nhìn thấy của thanh bên (phần tử cuộn là .sidebar-scroll).
  useLayoutEffect(() => {
    const scroller = scrollRef.current
    const list = listRef.current
    if (!scroller || !list) return
    const update = (): void => {
      const height = scroller.clientHeight
      if (height === 0) {
        // Chưa có bố cục (test, cửa sổ ẩn): vẽ hết.
        setRange((prev) => (prev === null ? prev : null))
        return
      }
      const top = list.getBoundingClientRect().top - scroller.getBoundingClientRect().top
      const start = Math.max(0, Math.floor(-top / ROW_HEIGHT) - OVERSCAN)
      const end = Math.min(rows.length, Math.ceil((height - top) / ROW_HEIGHT) + OVERSCAN)
      setRange((prev) =>
        prev !== null && prev.start === start && prev.end === end ? prev : { start, end },
      )
    }
    update()
    scroller.addEventListener('scroll', update, { passive: true })
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update)
    observer?.observe(scroller)
    return () => {
      scroller.removeEventListener('scroll', update)
      observer?.disconnect()
    }
  }, [rows.length])

  // Sau Alt+↑/↓ (sắp xếp) hoặc ↑/↓ (duyệt): đưa focus tới đúng hàng, kể cả khi hàng vừa được vẽ.
  useEffect(() => {
    const key = focusKeyRef.current
    if (key === null) return
    const button = listRef.current?.querySelector<HTMLElement>(`[data-row-key="${key}"] .nav-row`)
    if (button) {
      button.focus()
      focusKeyRef.current = null
    }
  }, [rows, range])

  const start = range === null ? 0 : Math.min(range.start, rows.length)
  const end = range === null ? rows.length : Math.min(range.end, rows.length)

  const toggleType = (id: number): void => {
    setCollapsedTypes((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  const toggleMenu = (key: string): void => {
    setMenuAt(null)
    setOpenMenu((prev) => (prev === key ? null : key))
  }

  const select = (ids: Iterable<number>): void =>
    onSelectionChange?.(new Set([...ids].filter((id) => id > 0)))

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
    // Bấm một lần chỉ chọn tài khoản; mở bằng bấm đúp, Enter, nút Mở hoặc chuột phải › Mở.
    if (selectedIds.size > 0) select([])
    setFocusedId(account.id)
  }

  const openAccount = (account: Account): void => {
    if (selectedIds.size > 0) select([])
    setFocusedId(account.id)
    setOpenMenu(null)
    onSelectAccount(account)
  }

  const reorderType = (typeId: number, targetId: number, after: boolean): void => {
    const ids = types.map((type) => type.id)
    const next = moveId(ids, typeId, targetId, after)
    if (!sameOrder(ids, next)) onReorderTypes?.(next)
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
    if (openMenu !== null) return
    const ctrl = event.ctrlKey || event.metaKey
    const onRow = (event.target as Element).closest('.nav-row') !== null
    if (onRow && isMoveKey(event.key) && !event.altKey && !ctrl) {
      // ↑ ↓ duyệt, Shift+↑ ↓ chọn thêm: giống hai bảng quản lý (đợt 4, mục 21).
      event.preventDefault()
      const rowKey = (event.target as Element).closest<HTMLElement>('[data-row-key]')?.dataset
        .rowKey
      const at = rows.findIndex((row) => row.key === rowKey)
      let cursor = rowKey?.startsWith('a') ? Number(rowKey.slice(1)) : null
      if (cursor === null && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
        // Đang đứng ở hàng loại: ↑/↓ tới tài khoản gần nhất phía đó.
        const near = (
          event.key === 'ArrowDown' ? rows.slice(at + 1) : rows.slice(0, at).reverse()
        ).find((row) => row.kind !== 'type')
        if (near === undefined) return
        cursor = near.kind === 'account' ? near.account.id : near.tab.id
        select([])
        anchorRef.current = cursor
        setFocusedId(cursor)
        focusAccount(cursor)
        return
      }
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
    } else if (onRow && event.key === 'Delete') {
      const list = accounts.filter((a) =>
        selectedIds.size > 0 ? selectedIds.has(a.id) : a.id === focusedId,
      )
      if (list.length === 0) return
      event.preventDefault()
      onDeleteAccount(list)
    } else if (
      (event.ctrlKey || event.metaKey) &&
      !event.altKey &&
      event.key.toLowerCase() === 'a'
    ) {
      event.preventDefault()
      select(matchingIds)
    } else if (event.key === 'Escape' && selectedIds.size > 0 && openMenu === null) {
      event.preventDefault()
      select([])
    }
  }

  /** Alt+↑/↓ trên hàng loại: đổi chỗ với loại kề bên. */
  const onTypeKeyDown = (event: KeyboardEvent, type: AccountType): void => {
    if (!canReorder || !event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown'))
      return
    event.preventDefault()
    const up = event.key === 'ArrowUp'
    const ids = types.map((item) => item.id)
    const index = ids.indexOf(type.id)
    const target = ids[up ? index - 1 : index + 1]
    if (target === undefined) return
    focusKeyRef.current = `t${type.id}`
    reorderType(type.id, target, !up)
  }

  const dragProps = (key: string, typeId: number) => {
    if (!canReorder) return {}
    return {
      draggable: true,
      onDragStart: (event: DragEvent) => {
        dragRef.current = typeId
        event.dataTransfer.effectAllowed = 'move'
        event.dataTransfer.setData('text/plain', key)
        setOpenMenu(null)
      },
      onDragOver: (event: DragEvent) => {
        if (dragRef.current === null || dragRef.current === typeId) return
        event.preventDefault()
        event.dataTransfer.dropEffect = 'move'
        const box = event.currentTarget.getBoundingClientRect()
        const after = event.clientY > box.top + box.height / 2
        setDropMark((prev) => (prev?.key === key && prev.after === after ? prev : { key, after }))
      },
      onDragLeave: (event: DragEvent) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setDropMark((prev) => (prev?.key === key ? null : prev))
      },
      onDrop: (event: DragEvent) => {
        const drag = dragRef.current
        if (drag === null || drag === typeId) return
        event.preventDefault()
        const box = event.currentTarget.getBoundingClientRect()
        const after = event.clientY > box.top + box.height / 2
        reorderType(drag, typeId, after)
        dragRef.current = null
        setDropMark(null)
      },
      onDragEnd: () => {
        dragRef.current = null
        setDropMark(null)
      },
    }
  }

  const renderMenu = (
    key: string,
    items: MenuEntry[],
    onOpen?: () => void,
    hideOpenButton = false,
  ) => (
    <div className="row-menu" data-open-menu={openMenu === key ? '' : undefined}>
      {onOpen && !hideOpenButton && (
        <button type="button" className="btn btn-sm open-account" onClick={onOpen}>
          {t('sidebar.open')}
        </button>
      )}
      <button
        type="button"
        className="btn btn-icon btn-sm more-actions"
        aria-label={t('sidebar.moreActions')}
        title={t('sidebar.moreActions')}
        aria-haspopup="menu"
        aria-expanded={openMenu === key}
        onClick={() => toggleMenu(key)}
      >
        <MoreIcon />
      </button>
      {openMenu === key && (
        <MenuList
          className="menu"
          floating
          at={menuAt}
          items={items}
          onClose={() => setOpenMenu(null)}
        />
      )}
    </div>
  )

  const dropClass = (row: Row): string =>
    dropMark?.key === row.key ? (dropMark.after ? ' drop-after' : ' drop-before') : ''

  /** Hàng trình duyệt "Trống": bấm, bấm đúp, Enter và chuột phải như tài khoản, nhưng chỉ mở và đóng. */
  const renderBlank = (key: string, tab: TabState) => {
    const current = tab.id === selectedAccountId
    const focused = focusedId === tab.id
    const menuKey = `account:${tab.id}`
    const open = (): void => {
      if (selectedIds.size > 0) select([])
      setFocusedId(tab.id)
      setOpenMenu(null)
      onSelectBlank?.(tab)
    }
    const title = tab.title.trim() === '' ? blankName : `${blankName}: ${tab.title}`
    return (
      <li
        key={key}
        data-row-key={key}
        className={`account-item${current ? ' selected viewing' : ''}${focused ? ' focused' : ''}`}
        onContextMenu={(event) => {
          event.preventDefault()
          if (selectedIds.size > 0) select([])
          setFocusedId(tab.id)
          setMenuAt({ x: event.clientX, y: event.clientY })
          setOpenMenu(menuKey)
        }}
      >
        <button
          type="button"
          className="nav-row account-row"
          title={title}
          aria-current={current ? 'true' : undefined}
          aria-pressed={focused || undefined}
          onClick={() => {
            anchorRef.current = tab.id
            if (selectedIds.size > 0) select([])
            setFocusedId(tab.id)
          }}
          onDoubleClick={open}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.altKey) return
            event.preventDefault()
            open()
          }}
        >
          <span className="row-slot">
            <span className="sr-only">{t('sidebar.slot', { slot: tab.slot })}</span>
            <span aria-hidden="true">{tab.slot}</span>
          </span>
          <span className="nav-row-label account-label blank-label">{blankName}</span>
          <StatusDot status={tab.status} />
        </button>
        {renderMenu(
          menuKey,
          [
            { label: t('accounts.goTo'), onSelect: open },
            { label: t('sidebar.closeTab'), onSelect: () => onCloseBlank?.(tab) },
          ],
          open,
          current,
        )}
      </li>
    )
  }

  const renderRow = (row: Row) => {
    if (row.kind === 'type') {
      const { type, count, expanded } = row
      return (
        <li
          key={row.key}
          data-row-key={row.key}
          className={`type-row${dropClass(row)}`}
          {...dragProps(row.key, type.id)}
        >
          <button
            type="button"
            className="nav-row type-toggle"
            title={expanded ? t('sidebar.collapse') : t('sidebar.expand')}
            aria-expanded={expanded}
            onClick={() => toggleType(type.id)}
            onKeyDown={(event) => onTypeKeyDown(event, type)}
          >
            {expanded ? <ChevronDownIcon /> : <ChevronRightIcon />}
            <TypeIcon type={type} />
            <span className="nav-row-label type-name">{type.name}</span>
            <span className="nav-row-meta type-count">{count}</span>
          </button>
          <button
            type="button"
            className="btn btn-icon btn-sm open-blank"
            aria-label={t('sidebar.openBlank')}
            title={t('sidebar.openBlank')}
            onClick={() => onOpenBlank(type)}
          >
            <PlusIcon />
          </button>
          {renderMenu(`type:${type.id}`, [
            ...(onManageType
              ? [{ label: t('sidebar.manageType'), onSelect: () => onManageType(type) }]
              : []),
            { label: t('common.edit'), onSelect: () => onEditType(type) },
            { label: t('common.delete'), onSelect: () => onDeleteType(type), danger: true },
          ])}
        </li>
      )
    }
    if (row.kind === 'blank') return renderBlank(row.key, row.tab)
    const { account } = row
    const slot = slotFor(account.id)
    const current = account.id === selectedAccountId
    const picked = selectedIds.has(account.id)
    const status = tabStatusFor?.(account.id) ?? null
    const focused = focusedId === account.id && !picked
    const viewing = current && status !== null
    let className = 'account-item'
    if (current) className += ' selected'
    if (viewing) className += ' viewing'
    if (picked) className += ' picked'
    if (focused) className += ' focused'
    const menuKey = `account:${account.id}`
    return (
      <li
        key={row.key}
        data-row-key={row.key}
        className={className}
        onContextMenu={(event) => {
          event.preventDefault()
          if (!selectedIds.has(account.id)) {
            if (selectedIds.size > 0) select([])
            setFocusedId(account.id)
          }
          setMenuAt({ x: event.clientX, y: event.clientY })
          setOpenMenu(menuKey)
        }}
      >
        <button
          type="button"
          className="nav-row account-row"
          title={accountDisplayName(account)}
          aria-current={current ? 'true' : undefined}
          aria-pressed={focused || undefined}
          onClick={(event) => onAccountClick(event, account)}
          onDoubleClick={(event) => {
            if (event.ctrlKey || event.metaKey || event.shiftKey) return
            openAccount(account)
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.altKey) {
              event.preventDefault()
              openAccount(account)
            }
          }}
        >
          <span className="row-slot">
            <span className="sr-only">{t('sidebar.slot', { slot })}</span>
            <span aria-hidden="true">{slot}</span>
          </span>
          {picked && <CheckIcon />}
          <span className="nav-row-label account-label">
            {accountDisplayName(account)}
            {picked && <span className="sr-only"> ({t('sidebar.picked')})</span>}
          </span>
          {account.alwaysOn && (
            <span
              className="row-pin"
              role="img"
              aria-label={t('tabs.alwaysOn')}
              title={t('tabs.alwaysOn')}
            >
              <PinIcon />
            </span>
          )}
          <StatusDot status={status} />
        </button>
        {renderMenu(
          menuKey,
          // Cùng mục, cùng thứ tự với chuột phải trong bảng Quản lý tài khoản.
          accountMenuItems(
            t,
            picked ? accounts.filter((a) => selectedIds.has(a.id)) : [account],
            (id) => (tabStatusFor?.(id) ?? null) !== null,
            {
              onOpen: openAccount,
              onTurnOn: onTurnOnAccount,
              onEdit: onEditAccount,
              onCloseTab,
              onSetAlwaysOn,
              onDelete: onDeleteAccount,
            },
          ),
          () => openAccount(account),
          // Tài khoản đang mở và đang xem thì không cần nút "Mở" (rà soát giao diện đợt 2, mục 9A).
          viewing,
        )}
      </li>
    )
  }

  return (
    <div className="sidebar-content" ref={rootRef}>
      {/* Tên app, nút thêm loại và ô tìm Ctrl+K đứng yên khi cuộn danh sách. */}
      <div className="sidebar-top">
        <div className="sidebar-header">
          <h1>{t('app.title')}</h1>
          <button
            type="button"
            className="btn btn-icon btn-sm add-type"
            aria-label={t('sidebar.addType')}
            title={t('sidebar.addType')}
            onClick={onAddType}
          >
            <PlusIcon />
          </button>
        </div>

        {children}
      </div>

      {/* Chỉ danh sách cuộn, phần đầu đứng yên, nên thanh cuộn không chạy đè lên tên app và ô tìm
          (rà soát giao diện đợt 3, mục 13). */}
      <div className="sidebar-scroll" ref={scrollRef}>
        <section className="account-tree" aria-labelledby="account-types-heading">
          <h2 className="nav-heading" id="account-types-heading">
            {t('sidebar.typesHeading')}
          </h2>
          {types.length === 0 ? (
            <div className="sidebar-empty-wrap">
              <p className="sidebar-empty">{t('sidebar.empty')}</p>
              <button type="button" className="btn btn-primary add-type-empty" onClick={onAddType}>
                {t('sidebar.addType')}
              </button>
            </div>
          ) : (
            <>
              {onFilterChange && (
                <div className="tree-filter">
                  <input
                    type="search"
                    className="tree-filter-input"
                    aria-label={t('sidebar.filterBrowsers')}
                    placeholder={t('sidebar.filterPlaceholder')}
                    spellCheck={false}
                    autoComplete="off"
                    value={filter}
                    onChange={(event) => onFilterChange(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Escape' && filter !== '') {
                        event.preventDefault()
                        onFilterChange('')
                      }
                    }}
                  />
                  {filter.trim() !== '' && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-icon btn-sm"
                      aria-label={t('sidebar.clearFilter')}
                      title={t('sidebar.clearFilter')}
                      onClick={() => onFilterChange('')}
                    >
                      <CloseIcon />
                    </button>
                  )}
                  <div
                    className="filter-menu"
                    data-open-menu={openMenu === 'filter' ? '' : undefined}
                  >
                    <button
                      type="button"
                      className={`btn btn-ghost btn-icon btn-sm filter-button${hasChips ? ' active' : ''}`}
                      aria-label={t('sidebar.filterMenu')}
                      title={t('sidebar.filterMenu')}
                      aria-expanded={openMenu === 'filter'}
                      onClick={() => toggleMenu('filter')}
                    >
                      <FilterIcon />
                    </button>
                    {openMenu === 'filter' && (
                      <FilterPanel
                        floating
                        label={t('sidebar.filterMenu')}
                        onClearAll={hasChips ? clearChips : undefined}
                        groups={[
                          {
                            id: 'status',
                            label: t('filters.status'),
                            options: STATUS_FILTERS.map((f) => ({
                              key: f,
                              label: t(STATUS_LABEL[f]),
                              selected: statusFilters.has(f),
                            })),
                            onToggle: (key) => toggleStatusFilter(key as StatusFilter),
                          },
                          {
                            id: 'type',
                            label: t('filters.accountType'),
                            options: types.map((type) => ({
                              key: String(type.id),
                              label: type.name,
                              selected: typeFilters.has(type.id),
                              icon: <TypeIcon type={type} />,
                            })),
                            onToggle: (key) => toggleTypeFilter(Number(key)),
                          },
                        ]}
                      />
                    )}
                  </div>
                </div>
              )}
              {hasChips && (
                <div className="filter-chips-row">
                  <ul className="filter-chips" aria-label={t('sidebar.activeFilters')}>
                    {[...statusFilters].map((f) => (
                      <li key={f} className="chip">
                        {t(STATUS_LABEL[f])}
                        <button
                          type="button"
                          className="chip-remove"
                          aria-label={t('sidebar.removeFilter', { name: t(STATUS_LABEL[f]) })}
                          title={t('sidebar.removeFilter', { name: t(STATUS_LABEL[f]) })}
                          onClick={() => toggleStatusFilter(f)}
                        >
                          <CloseIcon />
                        </button>
                      </li>
                    ))}
                    {types
                      .filter((type) => typeFilters.has(type.id))
                      .map((type) => (
                        <li key={`t${type.id}`} className="chip chip-with-icon">
                          <TypeIcon type={type} />
                          {type.name}
                          <button
                            type="button"
                            className="chip-remove"
                            aria-label={t('sidebar.removeFilter', { name: type.name })}
                            title={t('sidebar.removeFilter', { name: type.name })}
                            onClick={() => toggleTypeFilter(type.id)}
                          >
                            <CloseIcon />
                          </button>
                        </li>
                      ))}
                  </ul>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm chips-clear"
                    onClick={clearChips}
                  >
                    {t('filters.clearAll')}
                  </button>
                </div>
              )}
              {filtering && (
                <div className="tree-filter-status">
                  <span role="status">
                    {t('sidebar.matches', { count: matchingIds.length + shownBlanks.length })}
                  </span>
                  {matchingIds.length > 0 && onSelectionChange && (
                    <button
                      type="button"
                      className="btn btn-ghost btn-sm"
                      onClick={() => select(matchingIds)}
                    >
                      {t('sidebar.selectAllMatches')}
                    </button>
                  )}
                </div>
              )}
              <ul
                ref={listRef}
                className="tree-rows"
                aria-labelledby="account-types-heading"
                style={{
                  paddingTop: start * ROW_HEIGHT,
                  paddingBottom: (rows.length - end) * ROW_HEIGHT,
                }}
                onKeyDown={onListKeyDown}
              >
                {rows.slice(start, end).map(renderRow)}
              </ul>
            </>
          )}
        </section>
      </div>
    </div>
  )
}
