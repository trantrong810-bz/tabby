import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { useTranslation } from 'react-i18next'
import type {
  Account,
  AccountType,
  AiTabActivity,
  TabState,
  TabStatus,
} from '../../../shared/types'
import { accountDisplayName } from '../../../shared/account-name'
import { accountMatches, normalizeText } from '../../../shared/text'
import { MAX_BROWSER_NAME, validateBrowserName } from '../../../shared/validation'
import { aiState } from '../ai-text'
import { browserRows, type BrowserRow, type OpenBrowser } from '../browser-list'
import { browserMenuItems } from '../browser-menu'
import { AiMark } from './AiMark'
import { CellEditor } from './CellEditor'
import { BlankIcon, CheckIcon, CloseIcon, FilterIcon, PinIcon, PlusIcon } from './icons'
import { FilterPanel } from './FilterPanel'
import { MenuList, type MenuEntry } from './MenuList'
import { TypeIcon } from './TypeIcon'
import type { Point } from '../floating'
import { isMoveKey, moveRow } from '../row-selection'

/** Chiều cao một hàng gồm khe 2px (= --sidebar-row-height). Danh sách chỉ vẽ các hàng đang nhìn thấy. */
export const ROW_HEIGHT = 38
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
  /** AI đang dùng trình duyệt này (icon ngay trước chấm trạng thái); null nếu không. */
  aiFor?: (browserId: number) => AiTabActivity | null
  /** Các việc của menu chuột phải: đang chọn nhiều thì nhận cả nhóm (đợt 4, mục 7A). */
  onCloseBrowsers: (accounts: Account[]) => void
  onSetAlwaysOn: (accounts: Account[], alwaysOn: boolean) => void
  /** "Tới quản lý tài khoản": mở màn quản lý, chọn sẵn các tài khoản này. */
  onManageAccounts: (accounts: Account[]) => void
  /** Phần đặt giữa đầu thanh bên và danh sách (ô tìm nhanh). */
  children?: ReactNode
  /** Chữ lọc danh sách (theo ID, tên, tên đăng nhập, ghi chú, nhãn). */
  filter?: string
  onFilterChange?: (filter: string) => void
  /** Tài khoản đang được chọn nhiều (Ctrl/Shift + bấm, Ctrl+A). */
  selectedIds?: ReadonlySet<number>
  onSelectionChange?: (ids: Set<number>) => void
  /** Báo các tài khoản đang khớp bộ lọc: App chỉ đếm và đóng trong số này (đợt 4, mục 6A). */
  onMatchingChange?: (ids: ReadonlySet<number>) => void
  onSelectAccount: (account: Account) => void
  /** Trình duyệt "Trống" đang mở (`tab.blank` có giá trị), chưa thuộc tài khoản nào. */
  blanks?: readonly TabState[]
  /** Nút +: mở trình duyệt "Trống" ở trang chủ của loại vừa chọn. */
  onOpenBlank: (type: AccountType) => void
  onSelectBlank?: (tab: TabState) => void
  onCloseBlank?: (tab: TabState) => void
  /** Mọi trình duyệt đang mở; cái có từ hai tài khoản thì có dòng riêng, tài khoản thụt vào dưới. */
  browsers?: readonly OpenBrowser[]
  onSelectBrowser?: (browser: OpenBrowser) => void
  onCloseBrowser?: (browser: OpenBrowser) => void
  /** Đưa tài khoản vào trình duyệt đang xem. */
  onOpenHere?: (account: Account) => void
  /** Đặt tên trình duyệt đang có `browserId`; '' là về tên mặc định. */
  onRenameBrowser?: (browserId: number, name: string) => Promise<void>
}

/** Bộ lọc trạng thái (chip). Bộ lọc loại dùng id loại. Không lưu khi tắt app. */
type StatusFilter = 'sleeping' | 'alwaysOn'
const STATUS_FILTERS: StatusFilter[] = ['sleeping', 'alwaysOn']
const STATUS_LABEL: Record<StatusFilter, string> = {
  sleeping: 'sidebar.filterSleeping',
  alwaysOn: 'sidebar.filterAlwaysOn',
}

const EMPTY_SET: ReadonlySet<number> = new Set()
const NO_BLANKS: readonly TabState[] = []
const NO_BROWSERS: readonly OpenBrowser[] = []

/** Chấm trạng thái cuối hàng: đang chạy, hoặc mờ khi ngủ hay đã đóng để trả RAM. */
function StatusDot({ status }: { status: TabStatus | null }) {
  const { t } = useTranslation()
  if (status === null) return null
  if (status === 'active' || status === 'running')
    return <span className="status-dot" role="img" aria-label={t('palette.tabOpen')} />
  const label = status === 'sleeping' ? t('tabs.sleeping') : t('tabs.unloaded')
  return <span className="status-dot resting" role="img" aria-label={label} title={label} />
}

function AiRowMark({ ai }: { ai: AiTabActivity | null }) {
  return ai && <AiMark state={aiState(ai)} />
}

/**
 * Thanh bên tối: tên app, phần giữa (children), rồi "Trình duyệt riêng": mọi trình duyệt đang mở (kể cả
 * ngủ, chạy nền) trong một danh sách, xếp theo số thứ tự, có icon loại trước ID. Trình duyệt "Trống" có
 * icon của loại chọn lúc mở. Nền xanh: đang mở ở khung phải; viền xanh: đang chọn. Tài khoản chưa mở và loại tài khoản nằm ở màn Quản lý tài khoản.
 * Trình duyệt có từ hai tài khoản: một dòng mang tên tab đầu tiên, các tài khoản thụt vào dưới.
 * Trình duyệt được đặt tên (chuột phải hoặc F2) thì hàng của nó mang tên đó.
 * Danh sách chỉ vẽ phần đang nhìn thấy.
 * Bấm: chọn. Bấm đúp, Enter: đi tới. Ctrl+bấm: chọn/bỏ chọn. Shift+bấm: chọn một dải. Ctrl+A: chọn mọi
 * tài khoản đang hiện. Esc: bỏ chọn. ↑/↓: duyệt, Shift+↑/↓: chọn thêm.
 */
export function Sidebar(props: SidebarProps) {
  const {
    types,
    accounts,
    selectedAccountId,
    slotFor,
    tabStatusFor,
    aiFor,
    onCloseBrowsers,
    onSetAlwaysOn,
    onManageAccounts,
    children,
    filter = '',
    onFilterChange,
    selectedIds = EMPTY_SET,
    onSelectionChange,
    onMatchingChange,
    onSelectAccount,
    blanks = NO_BLANKS,
    onOpenBlank,
    onSelectBlank,
    onCloseBlank,
    browsers = NO_BROWSERS,
    onSelectBrowser,
    onCloseBrowser,
    onOpenHere,
    onRenameBrowser,
  } = props

  const { t } = useTranslation()
  const blankName = t('sidebar.blank')
  const [openMenu, setOpenMenu] = useState<string | null>(null)
  /** Điểm bấm chuột phải của menu đang mở. */
  const [menuAt, setMenuAt] = useState<Point | null>(null)
  // Tài khoản đang được chọn bằng một cú bấm (chỉ tô sáng, chưa mở): rà soát UI 2026-12-21, mục 6.
  const [focusedId, setFocusedId] = useState<number | null>(null)
  /** `key` của hàng đang sửa tên trình duyệt. */
  const [renaming, setRenaming] = useState<string | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const anchorRef = useRef<number | null>(null)
  const focusKeyRef = useRef<string | null>(null)
  const [range, setRange] = useState<{ start: number; end: number } | null>(null)

  const [statusFilters, setStatusFilters] = useState<ReadonlySet<StatusFilter>>(() => new Set())
  const [typeFilters, setTypeFilters] = useState<ReadonlySet<number>>(() => new Set())
  const hasChips = statusFilters.size > 0 || typeFilters.size > 0
  const clearChips = (): void => {
    setStatusFilters(new Set())
    setTypeFilters(new Set())
  }
  const filtering = filter.trim() !== '' || hasChips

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

  const nameBySlot = useMemo(() => new Map(browsers.map((b) => [b.slot, b.name ?? ''])), [browsers])
  /** Tên trình duyệt chứa chữ đang lọc thì hiện mọi tài khoản trong đó. */
  const nameMatches = useCallback(
    (slot: number | null): boolean => {
      const q = normalizeText(filter.trim())
      return q !== '' && normalizeText(nameBySlot.get(slot ?? 0) ?? '').includes(q)
    },
    [filter, nameBySlot],
  )

  /** Tài khoản đang mở khớp bộ lọc. */
  const shownAccounts = useMemo(
    () =>
      accounts.filter((account) => {
        if (!accountMatches(account, filter) && !nameMatches(slotFor(account.id))) return false
        if (typeFilters.size > 0 && !typeFilters.has(account.typeId)) return false
        if (statusFilters.has('sleeping')) {
          const status = tabStatusFor?.(account.id) ?? null
          if (status !== 'sleeping' && status !== 'unloaded') return false
        }
        return !statusFilters.has('alwaysOn') || account.alwaysOn
      }),
    [accounts, filter, nameMatches, slotFor, typeFilters, statusFilters, tabStatusFor],
  )

  /** Trình duyệt "Trống" khớp bộ lọc: tìm theo chữ "Trống" và tiêu đề trang; loại là loại chọn lúc mở. */
  const shownBlanks = useMemo(() => {
    const q = normalizeText(filter.trim())
    return blanks.filter((tab) => {
      const text = normalizeText(`${blankName} ${tab.title}`)
      if (q !== '' && !text.includes(q) && !nameMatches(tab.slot)) return false
      if (typeFilters.size > 0 && !typeFilters.has(tab.blank?.typeId ?? 0)) return false
      if (statusFilters.has('alwaysOn')) return false
      return (
        !statusFilters.has('sleeping') || tab.status === 'sleeping' || tab.status === 'unloaded'
      )
    })
  }, [blanks, blankName, filter, nameMatches, typeFilters, statusFilters])

  const rows = useMemo(
    () => browserRows(shownAccounts, shownBlanks, slotFor, browsers),
    [shownAccounts, shownBlanks, slotFor, browsers],
  )
  const viewedSlot =
    browsers.find((b) => selectedAccountId !== null && b.ids.includes(selectedAccountId))?.slot ??
    null
  const typeById = useMemo(() => new Map(types.map((type) => [type.id, type])), [types])

  /** Mọi tài khoản khớp bộ lọc theo thứ tự hiện. */
  const matchingIds = useMemo(
    () => rows.flatMap((row) => (row.kind === 'account' ? [row.account.id] : [])),
    [rows],
  )
  /** Các hàng đang hiện để duyệt bằng phím; "Trống" và dòng trình duyệt là id âm, không chọn nhiều được. */
  const visibleAccountIds = useMemo(
    () =>
      rows.map((row) =>
        row.kind === 'account' ? row.account.id : row.kind === 'blank' ? row.tab.id : row.id,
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

  // Sau ↑/↓ (duyệt): đưa focus tới đúng hàng, kể cả khi hàng vừa được vẽ.
  useEffect(() => {
    const key = focusKeyRef.current
    if (key === null) return
    const button = listRef.current?.querySelector<HTMLElement>(`[data-row-key="${key}"] .nav-row`)
    if (button) {
      button.focus()
      focusKeyRef.current = null
    }
  }, [rows, range, renaming])

  const start = range === null ? 0 : Math.min(range.start, rows.length)
  const end = range === null ? rows.length : Math.min(range.end, rows.length)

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
    // Bấm một lần chỉ chọn tài khoản; mở bằng bấm đúp, Enter hoặc chuột phải › Đi tới.
    if (selectedIds.size > 0) select([])
    setFocusedId(account.id)
  }

  const openAccount = (account: Account): void => {
    if (selectedIds.size > 0) select([])
    setFocusedId(account.id)
    setOpenMenu(null)
    onSelectAccount(account)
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
    const target = event.target as Element
    if (target.closest('.cell-editor')) {
      // Đang gõ tên: các phím là của ô chữ, chỉ Esc bỏ việc sửa.
      if (event.key !== 'Escape') return
      event.preventDefault()
      event.stopPropagation()
      focusKeyRef.current = renaming
      setRenaming(null)
      return
    }
    if (event.key === 'F2' && !event.altKey) {
      const key = target.closest<HTMLElement>('[data-row-key]')?.dataset.rowKey
      const row = rows.find((r) => r.key === key)
      if (row && canRename(row)) {
        event.preventDefault()
        setRenaming(row.key)
      }
      return
    }
    const ctrl = event.ctrlKey || event.metaKey
    const onRow = (event.target as Element).closest('.nav-row') !== null
    if (onRow && isMoveKey(event.key) && !event.altKey && !ctrl) {
      // ↑ ↓ duyệt, Shift+↑ ↓ chọn thêm: giống hai bảng quản lý (đợt 4, mục 21).
      event.preventDefault()
      const rowKey = (event.target as Element).closest<HTMLElement>('[data-row-key]')?.dataset
        .rowKey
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

  /** Tài khoản nằm trong trình duyệt có dòng riêng thì đặt tên ở dòng đó. */
  const canRename = (row: BrowserRow): boolean =>
    onRenameBrowser !== undefined && (row.kind === 'browser' || !row.child)

  /** Ô sửa tên trình duyệt, ngay tại hàng của nó. */
  const renderRenaming = (row: BrowserRow) => {
    const first = row.kind === 'browser' ? row.browser.strip[0]!.tab : null
    const blank = row.kind === 'blank' ? row.tab : first
    const account =
      row.kind === 'account' ? row.account : accounts.find((a) => a.id === (blank?.id ?? 0))
    const type = typeById.get(account?.typeId ?? blank?.blank?.typeId ?? 0)
    return (
      <li key={row.key} data-row-key={row.key} className="account-item focused">
        <div className="nav-row account-row renaming">
          {renderSlot(row.slot, false)}
          {type ? <TypeIcon type={type} /> : <BlankIcon />}
          <CellEditor
            kind="text"
            label={t('sidebar.nameLabel', { slot: row.slot })}
            value={nameBySlot.get(row.slot) ?? ''}
            placeholder={account ? accountDisplayName(account) : blankName}
            maxLength={MAX_BROWSER_NAME}
            onSave={async (name) =>
              onRenameBrowser?.(account?.id ?? blank!.id, validateBrowserName(name))
            }
            errorText={(err) => (err instanceof Error ? err.message : String(err))}
            onEnd={(_step, refocus) => {
              if (refocus) focusKeyRef.current = row.key
              setRenaming(null)
            }}
          />
        </div>
      </li>
    )
  }

  /** Menu chuột phải (cả phím Menu, Shift+F10). Đóng thì trả bàn phím về hàng nếu nó đang ở menu. */
  const renderMenu = (key: string, rowKey: string, items: MenuEntry[]) =>
    openMenu === key && (
      <div className="row-menu" data-open-menu="">
        <MenuList
          className="menu"
          floating
          at={menuAt}
          items={items}
          onClose={() => {
            const row = listRef.current?.querySelector<HTMLElement>(`[data-row-key="${rowKey}"]`)
            if (row?.contains(document.activeElement))
              row.querySelector<HTMLElement>('.nav-row')?.focus({ preventScroll: true })
            setOpenMenu(null)
          }}
        />
      </div>
    )

  /** Số thứ tự ở đầu hàng; hàng thụt vào thì số đã có ở dòng trình duyệt phía trên. */
  const renderSlot = (slot: number, child: boolean) => {
    const label = <span className="sr-only">{t('sidebar.slot', { slot })}</span>
    if (child) return label
    return (
      <span className="row-slot">
        {label}
        <span aria-hidden="true">{slot}</span>
      </span>
    )
  }

  /** Dòng của trình duyệt có nhiều tài khoản: mang tên tab đầu tiên, chỉ mở và đóng cả trình duyệt. */
  const renderBrowser = ({ key, slot, id, browser }: Extract<BrowserRow, { kind: 'browser' }>) => {
    const first = browser.strip[0]!.tab
    const account = accounts.find((a) => a.id === first.id)
    const type = typeById.get(account?.typeId ?? first.blank?.typeId ?? 0)
    const name = browser.name ?? (account ? accountDisplayName(account) : blankName)
    const focused = focusedId === id
    const menuKey = `account:${id}`
    const focus = (): void => {
      if (selectedIds.size > 0) select([])
      setFocusedId(id)
    }
    const open = (): void => {
      focus()
      setOpenMenu(null)
      onSelectBrowser?.(browser)
    }
    return (
      <li
        key={key}
        data-row-key={key}
        className={`account-item browser-item${focused ? ' focused' : ''}`}
        onContextMenu={(event) => {
          event.preventDefault()
          focus()
          setMenuAt({ x: event.clientX, y: event.clientY })
          setOpenMenu(menuKey)
        }}
      >
        <button
          type="button"
          className="nav-row account-row"
          title={t('sidebar.browserTitle', { slot, name, count: browser.ids.length })}
          aria-pressed={focused || undefined}
          onClick={() => {
            anchorRef.current = id
            focus()
          }}
          onDoubleClick={open}
          onKeyDown={(event) => {
            if (event.key !== 'Enter' || event.altKey) return
            event.preventDefault()
            open()
          }}
        >
          {renderSlot(slot, false)}
          {type ? (
            <TypeIcon type={type} />
          ) : account ? (
            <span className="row-icon-gap" aria-hidden="true" />
          ) : (
            <BlankIcon />
          )}
          {type && <span className="sr-only">{type.name}</span>}
          <span className="nav-row-label account-label">{name}</span>
          <span className="sr-only">
            {t('sidebar.accountsInside', { count: browser.ids.length })}
          </span>
        </button>
        {renderMenu(menuKey, key, [
          { label: t('accounts.goTo'), onSelect: open },
          { label: t('sidebar.menu.rename'), onSelect: () => setRenaming(key) },
          { label: t('sidebar.menu.closeBrowser'), onSelect: () => onCloseBrowser?.(browser) },
        ])}
      </li>
    )
  }

  /** Hàng trình duyệt "Trống": bấm, bấm đúp, Enter và chuột phải như tài khoản, nhưng chỉ mở và đóng. */
  const renderBlank = (row: Extract<BrowserRow, { kind: 'blank' }>) => {
    const { key, tab, child } = row
    const name = child ? '' : (nameBySlot.get(tab.slot) ?? '')
    const current = tab.id === selectedAccountId
    const focused = focusedId === tab.id
    const menuKey = `account:${tab.id}`
    const open = (): void => {
      if (selectedIds.size > 0) select([])
      setFocusedId(tab.id)
      setOpenMenu(null)
      onSelectBlank?.(tab)
    }
    // Loại đã chọn lúc bấm nút +.
    const type = typeById.get(tab.blank?.typeId ?? 0)
    const inside = tab.title.trim() === '' ? blankName : `${blankName}: ${tab.title}`
    const title = name === '' ? inside : `${name} (${inside})`
    return (
      <li
        key={key}
        data-row-key={key}
        className={`account-item${child ? ' child' : ''}${current ? ' selected viewing' : ''}${focused ? ' focused' : ''}`}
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
          {renderSlot(tab.slot, child)}
          {type ? <TypeIcon type={type} /> : <BlankIcon />}
          {type && <span className="sr-only">{type.name}</span>}
          {name === '' ? (
            <span className="nav-row-label account-label blank-label">{blankName}</span>
          ) : (
            <span className="nav-row-label account-label">
              {name}
              <span className="sr-only"> ({blankName})</span>
            </span>
          )}
          <AiRowMark ai={aiFor?.(tab.id) ?? null} />
          <StatusDot status={tab.status} />
        </button>
        {renderMenu(menuKey, key, [
          { label: t('accounts.goTo'), onSelect: open },
          ...(canRename(row)
            ? [{ label: t('sidebar.menu.rename'), onSelect: () => setRenaming(key) }]
            : []),
          { label: t('sidebar.menu.close'), onSelect: () => onCloseBlank?.(tab) },
        ])}
      </li>
    )
  }

  const renderRow = (row: BrowserRow) => {
    if (renaming === row.key) return renderRenaming(row)
    if (row.kind === 'browser') return renderBrowser(row)
    if (row.kind === 'blank') return renderBlank(row)
    const { account, slot, child } = row
    const name = child ? '' : (nameBySlot.get(slot) ?? '')
    const own = accountDisplayName(account)
    const type = typeById.get(account.typeId)
    const current = account.id === selectedAccountId
    const picked = selectedIds.has(account.id)
    const status = tabStatusFor?.(account.id) ?? null
    const focused = focusedId === account.id && !picked
    const viewing = current && status !== null
    let className = 'account-item'
    if (child) className += ' child'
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
          title={(name === '' ? '' : `${name} · `) + (type ? `${type.name}: ${own}` : own)}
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
          {renderSlot(slot, child)}
          {type ? <TypeIcon type={type} /> : <span className="row-icon-gap" aria-hidden="true" />}
          {type && <span className="sr-only">{type.name}</span>}
          {picked && <CheckIcon />}
          <span className="nav-row-label account-label">
            {name === '' ? own : name}
            {name !== '' && <span className="sr-only"> ({own})</span>}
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
          <AiRowMark ai={aiFor?.(account.id) ?? null} />
          <StatusDot status={status} />
        </button>
        {renderMenu(
          menuKey,
          row.key,
          browserMenuItems(t, picked ? accounts.filter((a) => selectedIds.has(a.id)) : [account], {
            onManage: onManageAccounts,
            onOpen: openAccount,
            onOpenHere: slot === viewedSlot ? undefined : onOpenHere,
            onClose: onCloseBrowsers,
            onSetAlwaysOn,
            onRename: canRename(row) ? () => setRenaming(row.key) : undefined,
          }),
        )}
      </li>
    )
  }

  return (
    <div className="sidebar-content" ref={rootRef}>
      {/* Tên app và ô tìm Ctrl+K đứng yên khi cuộn danh sách. */}
      <div className="sidebar-top">
        <div className="sidebar-header">
          <h1>{t('app.title')}</h1>
        </div>

        {children}
      </div>

      {/* Chỉ danh sách cuộn, phần đầu đứng yên, nên thanh cuộn không chạy đè lên tên app và ô tìm
          (rà soát giao diện đợt 3, mục 13). */}
      <div className="sidebar-scroll" ref={scrollRef}>
        <section className="account-tree" aria-labelledby="browsers-heading">
          <div className="browsers-head">
            <h2 className="nav-heading" id="browsers-heading">
              {t('sidebar.browsersHeading')}
            </h2>
            {types.length > 0 && (
              <div className="row-menu" data-open-menu={openMenu === 'new' ? '' : undefined}>
                <button
                  type="button"
                  className="btn btn-icon btn-sm open-blank"
                  aria-label={t('sidebar.openBlank')}
                  title={t('sidebar.openBlank')}
                  aria-haspopup="menu"
                  aria-expanded={openMenu === 'new'}
                  onClick={() => toggleMenu('new')}
                >
                  <PlusIcon />
                </button>
                {openMenu === 'new' && (
                  <MenuList
                    className="menu"
                    floating
                    items={types.map((type) => ({
                      key: String(type.id),
                      label: type.name,
                      icon: <TypeIcon type={type} />,
                      onSelect: () => onOpenBlank(type),
                    }))}
                    onClose={() => setOpenMenu(null)}
                  />
                )}
              </div>
            )}
          </div>
          {types.length === 0 ? (
            <p className="sidebar-empty browsers-empty">{t('sidebar.empty')}</p>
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
              {rows.length === 0 && !filtering && (
                <p className="sidebar-empty browsers-empty">{t('sidebar.noBrowsers')}</p>
              )}
              <ul
                ref={listRef}
                className="tree-rows"
                aria-labelledby="browsers-heading"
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
