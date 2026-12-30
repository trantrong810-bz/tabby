import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type {
  Account,
  AccountType,
  AiTabActivity,
  TabState,
  TabStatus,
} from '../../../shared/types'
import { accountDisplayName } from '../../../shared/account-name'
import { MAX_BROWSER_NAME, validateBrowserName } from '../../../shared/validation'
import { browserRows, type BrowserRow, type OpenBrowser } from '../browser-list'
import { browserMenuItems } from '../browser-menu'
import type { Point } from '../floating'
import { useSidebarFilters } from '../hooks/useSidebarFilters'
import { useSidebarSelection } from '../hooks/useSidebarSelection'
import { ROW_HEIGHT, useVisibleRows } from '../hooks/useVisibleRows'
import { CellEditor } from './CellEditor'
import { BlankIcon, CheckIcon, PinIcon, PlusIcon } from './icons'
import { MenuList } from './MenuList'
import { SidebarFilters } from './SidebarFilters'
import { AiRowMark, RowSlot, SidebarRow, StatusDot } from './SidebarRow'
import { TypeIcon } from './TypeIcon'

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

const EMPTY_SET: ReadonlySet<number> = new Set()
const NO_BLANKS: readonly TabState[] = []
const NO_BROWSERS: readonly OpenBrowser[] = []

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
  /** `key` của hàng đang sửa tên trình duyệt. */
  const [renaming, setRenaming] = useState<string | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)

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

  const filters = useSidebarFilters({
    accounts,
    blanks,
    browsers,
    filter,
    slotFor,
    tabStatusFor,
  })
  const { nameBySlot, shownAccounts, shownBlanks } = filters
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
  useEffect(() => {
    onMatchingChange?.(new Set(matchingIds))
  }, [matchingIds, onMatchingChange])

  /** Tài khoản nằm trong trình duyệt có dòng riêng thì đặt tên ở dòng đó. */
  const canRename = (row: BrowserRow): boolean =>
    onRenameBrowser !== undefined && (row.kind === 'browser' || !row.child)

  const { scrollRef, listRef, start, end } = useVisibleRows(rows.length)
  const { focusedId, select, focusOnly, onRowClick, onAccountClick, onListKeyDown, refocusRow } =
    useSidebarSelection({
      rows,
      matchingIds,
      selectedIds,
      onSelectionChange,
      scrollRef,
      listRef,
      start,
      end,
      menuOpen: openMenu !== null,
      renaming,
      onRename: setRenaming,
      canRename,
    })

  const toggleMenu = (key: string): void => {
    setMenuAt(null)
    setOpenMenu((prev) => (prev === key ? null : key))
  }

  const openAccount = (account: Account): void => {
    focusOnly(account.id)
    setOpenMenu(null)
    onSelectAccount(account)
  }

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
          <RowSlot slot={row.slot} />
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
              if (refocus) refocusRow(row.key)
              setRenaming(null)
            }}
          />
        </div>
      </li>
    )
  }

  /** Menu chuột phải của hàng `id`; `onPick` chạy trước khi menu mở. */
  const menuProps = (id: number, onPick: () => void) => ({
    menuOpen: openMenu === `account:${id}`,
    menuAt,
    onContextMenu: (at: Point): void => {
      onPick()
      setMenuAt(at)
      setOpenMenu(`account:${id}`)
    },
    onCloseMenu: (): void => setOpenMenu(null),
  })

  /** Dòng của trình duyệt có nhiều tài khoản: mang tên tab đầu tiên, chỉ mở và đóng cả trình duyệt. */
  const renderBrowser = ({ key, slot, id, browser }: Extract<BrowserRow, { kind: 'browser' }>) => {
    const first = browser.strip[0]!.tab
    const account = accounts.find((a) => a.id === first.id)
    const type = typeById.get(account?.typeId ?? first.blank?.typeId ?? 0)
    const name = browser.name ?? (account ? accountDisplayName(account) : blankName)
    const focused = focusedId === id
    const open = (): void => {
      focusOnly(id)
      setOpenMenu(null)
      onSelectBrowser?.(browser)
    }
    return (
      <SidebarRow
        key={key}
        {...menuProps(id, () => focusOnly(id))}
        rowKey={key}
        className={`account-item browser-item${focused ? ' focused' : ''}`}
        title={t('sidebar.browserTitle', { slot, name, count: browser.ids.length })}
        focused={focused}
        onClick={() => onRowClick(id)}
        onOpen={open}
        menuItems={[
          { label: t('accounts.goTo'), onSelect: open },
          { label: t('sidebar.menu.rename'), onSelect: () => setRenaming(key) },
          { label: t('sidebar.menu.closeBrowser'), onSelect: () => onCloseBrowser?.(browser) },
        ]}
      >
        <RowSlot slot={slot} />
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
      </SidebarRow>
    )
  }

  /** Hàng trình duyệt "Trống": bấm, bấm đúp, Enter và chuột phải như tài khoản, nhưng chỉ mở và đóng. */
  const renderBlank = (row: Extract<BrowserRow, { kind: 'blank' }>) => {
    const { key, tab, child } = row
    const name = child ? '' : (nameBySlot.get(tab.slot) ?? '')
    const current = tab.id === selectedAccountId
    const focused = focusedId === tab.id
    const open = (): void => {
      focusOnly(tab.id)
      setOpenMenu(null)
      onSelectBlank?.(tab)
    }
    // Loại đã chọn lúc bấm nút +.
    const type = typeById.get(tab.blank?.typeId ?? 0)
    const inside = tab.title.trim() === '' ? blankName : `${blankName}: ${tab.title}`
    const title = name === '' ? inside : `${name} (${inside})`
    return (
      <SidebarRow
        key={key}
        {...menuProps(tab.id, () => focusOnly(tab.id))}
        rowKey={key}
        className={`account-item${child ? ' child' : ''}${current ? ' selected viewing' : ''}${focused ? ' focused' : ''}`}
        title={title}
        current={current}
        focused={focused}
        onClick={() => onRowClick(tab.id)}
        onOpen={open}
        menuItems={[
          { label: t('accounts.goTo'), onSelect: open },
          ...(canRename(row)
            ? [{ label: t('sidebar.menu.rename'), onSelect: () => setRenaming(key) }]
            : []),
          { label: t('sidebar.menu.close'), onSelect: () => onCloseBlank?.(tab) },
        ]}
      >
        <RowSlot slot={tab.slot} child={child} />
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
      </SidebarRow>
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
    return (
      <SidebarRow
        key={row.key}
        {...menuProps(account.id, () => {
          // Bấm chuột phải trong nhóm đang chọn thì giữ cả nhóm.
          if (!picked) focusOnly(account.id)
        })}
        rowKey={row.key}
        className={className}
        title={(name === '' ? '' : `${name} · `) + (type ? `${type.name}: ${own}` : own)}
        current={current}
        focused={focused}
        onClick={(event) => onAccountClick(event, account)}
        onOpen={() => openAccount(account)}
        multiSelect
        menuItems={browserMenuItems(
          t,
          picked ? accounts.filter((a) => selectedIds.has(a.id)) : [account],
          {
            onManage: onManageAccounts,
            onOpen: openAccount,
            onOpenHere: slot === viewedSlot ? undefined : onOpenHere,
            onClose: onCloseBrowsers,
            onSetAlwaysOn,
            onRename: canRename(row) ? () => setRenaming(row.key) : undefined,
          },
        )}
      >
        <RowSlot slot={slot} child={child} />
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
      </SidebarRow>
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
              <SidebarFilters
                types={types}
                filters={filters}
                filter={filter}
                onFilterChange={onFilterChange}
                menuOpen={openMenu === 'filter'}
                onToggleMenu={() => toggleMenu('filter')}
                matchCount={matchingIds.length + shownBlanks.length}
                onSelectMatches={
                  matchingIds.length > 0 && onSelectionChange
                    ? () => select(matchingIds)
                    : undefined
                }
              />
              {rows.length === 0 && !filters.filtering && (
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
