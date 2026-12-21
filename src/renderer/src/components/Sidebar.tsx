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
import type { Account, AccountType, TabStatus } from '../../../shared/types'
import { accountDisplayName } from '../../../shared/account-name'
import { accountMatches } from '../../../shared/text'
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
import { TypeIcon } from './TypeIcon'

/** Chiều cao một hàng (= --row-height). Danh sách chỉ vẽ các hàng đang nhìn thấy. */
export const ROW_HEIGHT = 30
/** Số hàng vẽ thêm phía trên/dưới vùng nhìn thấy để cuộn không bị trống. */
const OVERSCAN = 12

interface SidebarProps {
  types: AccountType[]
  accounts: Account[]
  selectedAccountId: number | null
  /** Trạng thái tab của tài khoản (chấm ở cuối hàng, bộ lọc); null nếu chưa mở. */
  tabStatusFor?: (accountId: number) => TabStatus | null
  /** Đóng tab của tài khoản (menu ⋯ của hàng, chỉ khi đang mở). */
  onCloseTab?: (account: Account) => void
  /** Phần đặt giữa đầu thanh bên và cây tài khoản (ô tìm nhanh, tab đang mở). */
  children?: ReactNode
  /** Chữ lọc danh sách (theo ID, tên, tên đăng nhập, ghi chú, nhãn). */
  filter?: string
  onFilterChange?: (filter: string) => void
  /** Tài khoản đang được chọn nhiều (Ctrl/Shift + bấm, Ctrl+A). */
  selectedIds?: ReadonlySet<number>
  onSelectionChange?: (ids: Set<number>) => void
  onSelectAccount: (account: Account) => void
  onAddType: () => void
  onAddAccount: (type: AccountType) => void
  onEditType: (type: AccountType) => void
  onDeleteType: (type: AccountType) => void
  /** Mở màn Quản lý tài khoản ở loại này (menu ⋯ của loại). */
  onManageType?: (type: AccountType) => void
  onEditAccount: (account: Account) => void
  onDeleteAccount: (account: Account) => void
  /** Thứ tự mới của mọi tài khoản trong một loại (kéo thả, Alt+↑/↓). */
  onReorderAccounts?: (typeId: number, ids: number[]) => void
  /** Thứ tự mới của mọi loại. */
  onReorderTypes?: (ids: number[]) => void
}

/** Bộ lọc trạng thái (chip). Bộ lọc loại dùng id loại. Không lưu khi tắt app. */
type StatusFilter = 'open' | 'sleeping' | 'alwaysOn'
const STATUS_FILTERS: StatusFilter[] = ['open', 'sleeping', 'alwaysOn']
const STATUS_LABEL: Record<StatusFilter, string> = {
  open: 'sidebar.filterOpen',
  sleeping: 'sidebar.filterSleeping',
  alwaysOn: 'sidebar.filterAlwaysOn',
}

type Row =
  | { kind: 'type'; key: string; type: AccountType; count: number; expanded: boolean }
  | { kind: 'account'; key: string; account: Account }

type Drag = { kind: 'type'; id: number } | { kind: 'account'; id: number; typeId: number }
type DropMark = { key: string; after: boolean }

const EMPTY_SET: ReadonlySet<number> = new Set()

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

/**
 * Thanh bên tối: tên app + nút thêm loại, phần giữa (children), rồi "Tất cả tài khoản" nhóm theo loại.
 * Danh sách phẳng (hàng loại + hàng tài khoản) chỉ vẽ phần đang nhìn thấy để mượt với 1000 tài khoản.
 * Bấm: mở tab. Ctrl+bấm: chọn/bỏ chọn. Shift+bấm: chọn một dải. Ctrl+A: chọn mọi tài khoản đang hiện
 * (đang lọc thì chọn hết kết quả lọc). Esc: bỏ chọn. Kéo thả hoặc Alt+↑/↓ để sắp xếp (khi không lọc).
 */
export function Sidebar(props: SidebarProps) {
  const {
    types,
    accounts,
    selectedAccountId,
    tabStatusFor,
    onCloseTab,
    children,
    filter = '',
    onFilterChange,
    selectedIds = EMPTY_SET,
    onSelectionChange,
    onSelectAccount,
    onAddType,
    onAddAccount,
    onEditType,
    onDeleteType,
    onManageType,
    onEditAccount,
    onDeleteAccount,
    onReorderAccounts,
    onReorderTypes,
  } = props

  const { t } = useTranslation()
  const [collapsedTypes, setCollapsedTypes] = useState<Set<number>>(() => new Set())
  const [openMenu, setOpenMenu] = useState<string | null>(null)
  // Tài khoản đang được chọn bằng một cú bấm (chỉ tô sáng, chưa mở): rà soát UI 2026-12-21, mục 6.
  const [focusedId, setFocusedId] = useState<number | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const anchorRef = useRef<number | null>(null)
  const dragRef = useRef<Drag | null>(null)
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

  /** Tài khoản đang hiện theo bộ lọc, nhóm theo loại (giữ thứ tự sort_order). */
  const byType = useMemo(() => {
    const map = new Map<number, Account[]>()
    const text = filter.trim() !== ''
    for (const account of accounts) {
      if (text && !accountMatches(account, filter)) continue
      if (typeFilters.size > 0 && !typeFilters.has(account.typeId)) continue
      if (statusFilters.size > 0) {
        const status = tabStatusFor?.(account.id) ?? null
        if (statusFilters.has('open') && status === null) continue
        if (statusFilters.has('sleeping') && status !== 'sleeping' && status !== 'unloaded')
          continue
        if (statusFilters.has('alwaysOn') && !account.alwaysOn) continue
      }
      const list = map.get(account.typeId)
      if (list) list.push(account)
      else map.set(account.typeId, [account])
    }
    return map
  }, [accounts, filter, typeFilters, statusFilters, tabStatusFor])

  const rows = useMemo<Row[]>(() => {
    const result: Row[] = []
    for (const type of types) {
      const list = byType.get(type.id) ?? []
      if (filtering && list.length === 0) continue
      const expanded = filtering || !collapsedTypes.has(type.id)
      result.push({ kind: 'type', key: `t${type.id}`, type, count: list.length, expanded })
      if (expanded)
        for (const account of list) result.push({ kind: 'account', key: `a${account.id}`, account })
    }
    return result
  }, [types, byType, filtering, collapsedTypes])

  /** Mọi tài khoản khớp bộ lọc theo thứ tự hiện (kể cả trong loại đang thu gọn). */
  const matchingIds = useMemo(
    () => types.flatMap((type) => (byType.get(type.id) ?? []).map((a) => a.id)),
    [types, byType],
  )
  const visibleAccountIds = useMemo(
    () => rows.flatMap((row) => (row.kind === 'account' ? [row.account.id] : [])),
    [rows],
  )

  // Chỉ vẽ các hàng trong vùng nhìn thấy của thanh bên (phần tử cuộn là .sidebar-content).
  useLayoutEffect(() => {
    const scroller = rootRef.current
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

  // Sau khi sắp xếp bằng Alt+↑/↓: đưa focus về đúng hàng vừa di chuyển.
  useEffect(() => {
    const key = focusKeyRef.current
    if (key === null) return
    const button = listRef.current?.querySelector<HTMLElement>(`[data-row-key="${key}"] .nav-row`)
    if (button) {
      button.focus()
      focusKeyRef.current = null
    }
  }, [rows])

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
    setOpenMenu((prev) => (prev === key ? null : key))
  }

  const select = (ids: Iterable<number>): void => onSelectionChange?.(new Set(ids))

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

  const typeAccountIds = (typeId: number): number[] =>
    accounts.filter((a) => a.typeId === typeId).map((a) => a.id)

  const reorderAccount = (account: Account, targetId: number, after: boolean): void => {
    const ids = typeAccountIds(account.typeId)
    const next = moveId(ids, account.id, targetId, after)
    if (!sameOrder(ids, next)) onReorderAccounts?.(account.typeId, next)
  }

  const reorderType = (typeId: number, targetId: number, after: boolean): void => {
    const ids = types.map((type) => type.id)
    const next = moveId(ids, typeId, targetId, after)
    if (!sameOrder(ids, next)) onReorderTypes?.(next)
  }

  const onListKeyDown = (event: KeyboardEvent<HTMLUListElement>): void => {
    if ((event.ctrlKey || event.metaKey) && !event.altKey && event.key.toLowerCase() === 'a') {
      event.preventDefault()
      select(matchingIds)
    } else if (event.key === 'Escape' && selectedIds.size > 0 && openMenu === null) {
      event.preventDefault()
      select([])
    }
  }

  /** Alt+↑/↓ trên hàng: đổi chỗ với hàng cùng cấp kề bên. */
  const onRowKeyDown = (event: KeyboardEvent, row: Row): void => {
    if (!canReorder || !event.altKey || (event.key !== 'ArrowUp' && event.key !== 'ArrowDown'))
      return
    event.preventDefault()
    const up = event.key === 'ArrowUp'
    if (row.kind === 'account') {
      const ids = typeAccountIds(row.account.typeId)
      const index = ids.indexOf(row.account.id)
      const target = ids[up ? index - 1 : index + 1]
      if (target === undefined) return
      focusKeyRef.current = row.key
      reorderAccount(row.account, target, !up)
    } else {
      const ids = types.map((type) => type.id)
      const index = ids.indexOf(row.type.id)
      const target = ids[up ? index - 1 : index + 1]
      if (target === undefined) return
      focusKeyRef.current = row.key
      reorderType(row.type.id, target, !up)
    }
  }

  const dragProps = (row: Row) => {
    if (!canReorder) return {}
    const accepts = (drag: Drag | null): boolean =>
      drag !== null &&
      (row.kind === 'type'
        ? drag.kind === 'type' && drag.id !== row.type.id
        : drag.kind === 'account' &&
          drag.typeId === row.account.typeId &&
          drag.id !== row.account.id)
    return {
      draggable: true,
      onDragStart: (event: DragEvent) => {
        dragRef.current =
          row.kind === 'type'
            ? { kind: 'type', id: row.type.id }
            : { kind: 'account', id: row.account.id, typeId: row.account.typeId }
        event.dataTransfer.effectAllowed = 'move'
        event.dataTransfer.setData('text/plain', row.key)
        setOpenMenu(null)
      },
      onDragOver: (event: DragEvent) => {
        if (!accepts(dragRef.current)) return
        event.preventDefault()
        event.dataTransfer.dropEffect = 'move'
        const box = event.currentTarget.getBoundingClientRect()
        const after = event.clientY > box.top + box.height / 2
        setDropMark((prev) =>
          prev?.key === row.key && prev.after === after ? prev : { key: row.key, after },
        )
      },
      onDragLeave: (event: DragEvent) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null))
          setDropMark((prev) => (prev?.key === row.key ? null : prev))
      },
      onDrop: (event: DragEvent) => {
        const drag = dragRef.current
        if (!accepts(drag) || drag === null) return
        event.preventDefault()
        const box = event.currentTarget.getBoundingClientRect()
        const after = event.clientY > box.top + box.height / 2
        if (drag.kind === 'type' && row.kind === 'type') reorderType(drag.id, row.type.id, after)
        if (drag.kind === 'account' && row.kind === 'account') {
          const account = accounts.find((a) => a.id === drag.id)
          if (account) reorderAccount(account, row.account.id, after)
        }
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
    onEdit: () => void,
    onDelete: () => void,
    onCloseTabItem?: () => void,
    onManage?: () => void,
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
        aria-expanded={openMenu === key}
        onClick={() => toggleMenu(key)}
      >
        <MoreIcon />
      </button>
      {openMenu === key && (
        <div className="menu menu-list">
          {onOpen && (
            <button
              type="button"
              className="menu-item"
              onClick={() => {
                onOpen()
                setOpenMenu(null)
              }}
            >
              {t('sidebar.open')}
            </button>
          )}
          {onManage && (
            <button
              type="button"
              className="menu-item"
              onClick={() => {
                onManage()
                setOpenMenu(null)
              }}
            >
              {t('sidebar.manageType')}
            </button>
          )}
          {onCloseTabItem && (
            <button
              type="button"
              className="menu-item"
              onClick={() => {
                onCloseTabItem()
                setOpenMenu(null)
              }}
            >
              {t('sidebar.closeTab')}
            </button>
          )}
          <button
            type="button"
            className="menu-item"
            onClick={() => {
              onEdit()
              setOpenMenu(null)
            }}
          >
            {t('common.edit')}
          </button>
          <button
            type="button"
            className="menu-item menu-item-danger"
            onClick={() => {
              onDelete()
              setOpenMenu(null)
            }}
          >
            {t('common.delete')}
          </button>
        </div>
      )}
    </div>
  )

  const dropClass = (row: Row): string =>
    dropMark?.key === row.key ? (dropMark.after ? ' drop-after' : ' drop-before') : ''

  const renderRow = (row: Row) => {
    if (row.kind === 'type') {
      const { type, count, expanded } = row
      return (
        <li
          key={row.key}
          data-row-key={row.key}
          className={`type-row${dropClass(row)}`}
          {...dragProps(row)}
        >
          <button
            type="button"
            className="nav-row type-toggle"
            title={expanded ? t('sidebar.collapse') : t('sidebar.expand')}
            aria-expanded={expanded}
            onClick={() => toggleType(type.id)}
            onKeyDown={(event) => onRowKeyDown(event, row)}
          >
            {expanded ? <ChevronDownIcon /> : <ChevronRightIcon />}
            <TypeIcon type={type} />
            <span className="nav-row-label type-name">{type.name}</span>
            <span className="nav-row-meta type-count">{count}</span>
          </button>
          <button
            type="button"
            className="btn btn-icon btn-sm add-account"
            aria-label={t('sidebar.addAccount')}
            title={t('sidebar.addAccount')}
            onClick={() => onAddAccount(type)}
          >
            <PlusIcon />
          </button>
          {renderMenu(
            `type:${type.id}`,
            () => onEditType(type),
            () => onDeleteType(type),
            undefined,
            onManageType ? () => onManageType(type) : undefined,
          )}
        </li>
      )
    }
    const { account } = row
    const current = account.id === selectedAccountId
    const picked = selectedIds.has(account.id)
    const status = tabStatusFor?.(account.id) ?? null
    const running = status === 'active' || status === 'running'
    const resting = status === 'sleeping' || status === 'unloaded'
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
        className={className + dropClass(row)}
        {...dragProps(row)}
        onContextMenu={(event) => {
          event.preventDefault()
          if (!selectedIds.has(account.id)) {
            if (selectedIds.size > 0) select([])
            setFocusedId(account.id)
          }
          setOpenMenu(menuKey)
        }}
      >
        <button
          type="button"
          className="nav-row account-row"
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
              return
            }
            onRowKeyDown(event, row)
          }}
        >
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
          {running && <span className="status-dot" role="img" aria-label={t('palette.tabOpen')} />}
          {resting && (
            <span
              className="status-dot resting"
              role="img"
              aria-label={status === 'sleeping' ? t('tabs.sleeping') : t('tabs.unloaded')}
              title={status === 'sleeping' ? t('tabs.sleeping') : t('tabs.unloaded')}
            />
          )}
        </button>
        {renderMenu(
          menuKey,
          () => onEditAccount(account),
          () => onDeleteAccount(account),
          status !== null && onCloseTab ? () => onCloseTab(account) : undefined,
          undefined,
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

      <section className="account-tree" aria-labelledby="all-accounts-heading">
        <h2 className="nav-heading" id="all-accounts-heading">
          {t('sidebar.allAccounts')}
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
                  aria-label={t('sidebar.filter')}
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
                <span role="status">{t('sidebar.matches', { count: matchingIds.length })}</span>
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
              aria-labelledby="all-accounts-heading"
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
  )
}
