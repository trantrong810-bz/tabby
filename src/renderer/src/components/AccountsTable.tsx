import { proxyOptions, typeOptions } from './icon-options'
import {
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type PointerEvent,
} from 'react'
import { useTranslation } from 'react-i18next'
import type { Account, AccountColumnKey, AccountType, ProxyServer } from '../../../shared/types'
import { MUSE_COLUMN_KEYS } from '../../../shared/account-columns'
import { accountDisplayName } from '../../../shared/account-name'
import type { RowContext, SortState } from '../accounts-table'
import { formatMemory } from '../format'
import { clampColumnWidth, type ColumnWidths } from '../accounts-view-state'
import {
  accountCellText,
  checkAccountCell,
  isEditableColumn,
  type EditableColumn,
} from '../account-cells'
import { rowLayout, visibleRows } from '../row-layout'
import { MUSE_ROW_HEIGHT, TABLE_ROW_HEIGHT, useRowTable } from '../hooks/useRowTable'
import { EMPTY_SELECTION, type RowSelection } from '../row-selection'
import { CellEditor } from './CellEditor'
import { Tooltip } from './Tooltip'
import { EmptyState } from './EmptyState'
import { InfoTip } from './InfoTip'
import { ProxyDot } from './ProxyDot'
import { CheckIcon, CopyIcon } from './icons'
import { cookieExportItems, type OnCookieExport } from '../cookie-export'
import { MuseLoginMark, MuseQuotaCell, MuseTasksCell, MuseVideosCell } from './MuseCells'
import { MenuList, type MenuEntry } from './MenuList'
import { TypeIcon } from './TypeIcon'

const OVERSCAN = 8

export interface AccountsTableProps {
  /** Đã lọc và sắp. */
  accounts: Account[]
  /** Cột đang hiện, đúng thứ tự; cột ID luôn đứng đầu (có dấu ✓ khi hàng được chọn). */
  columns: AccountColumnKey[]
  sort: SortState
  onSort: (key: AccountColumnKey) => void
  selection: RowSelection
  onSelection: (next: RowSelection) => void
  ctx: RowContext
  /** Danh sách chọn khi sửa ô Loại, ô Proxy. */
  types?: AccountType[]
  proxies?: ProxyServer[]
  onToggleAlwaysOn: (account: Account) => void
  /** Ô tick cột "Cho AI sử dụng (MCP)". */
  onToggleMcp: (account: Account) => void
  /** Phím Delete. */
  onDelete: (accounts: Account[]) => void
  /** Menu chuột phải cho các tài khoản đang chọn. */
  menuItems: (accounts: Account[]) => MenuEntry[]
  /** Lưu một ô; xong khi danh sách đã tải lại. */
  onSaveCell: (account: Account, key: EditableColumn, value: string) => Promise<void>
  /** Bảng không có hàng nào: chưa có tài khoản, hay bộ lọc không khớp. */
  empty?: { title: string; hint?: string }
  /** Chép cookie của tài khoản (cột Cookie). */
  onExportCookies?: (account: Account, ...args: Parameters<OnCookieExport>) => void
  /** Bấm số cookie: mở hộp Cookie đầy đủ của tài khoản (xem, sửa, nhập, xuất). */
  onOpenCookies?: (account: Account) => void
  /** Vị trí cuộn lúc mở (khôi phục trạng thái làm việc). */
  initialScrollTop?: number
  /** Lúc mở thì cuộn tới tài khoản này thay cho `initialScrollTop`. */
  revealId?: number | null
  /** Báo vị trí cuộn mỗi khi cuộn. */
  onScrollChange?: (top: number) => void
  /** Độ rộng cột đã kéo (px); không có = tự động. */
  widths?: ColumnWidths
  /** Kéo mép cột xong (px), hoặc null khi nhấp đúp mép để về mặc định. */
  onResize?: (key: AccountColumnKey, width: number | null) => void
}

/** Bảng tài khoản: chỉ vẽ dòng trong khung nhìn, tiêu đề dính trên cùng. */
export function AccountsTable({
  accounts,
  columns,
  sort,
  onSort,
  selection,
  onSelection,
  ctx,
  types = [],
  proxies = [],
  onToggleAlwaysOn,
  onToggleMcp,
  onDelete,
  menuItems,
  onSaveCell,
  empty,
  onExportCookies,
  onOpenCookies,
  initialScrollTop,
  revealId = null,
  onScrollChange,
  widths = {},
  onResize,
}: AccountsTableProps) {
  const { t, i18n } = useTranslation()
  const scrollRef = useRef<HTMLDivElement>(null)
  const [range, setRange] = useState<{ start: number; end: number } | null>(null)
  const [openMenu, setOpenMenu] = useState<string | null>(null)
  // Chú thích cột Video hôm nay: hiện khi rê chuột vào ô tiêu đề hoặc focus nút bên trong.
  const videosTipId = useId()
  const [videosTipOpen, setVideosTipOpen] = useState(false)
  const pick = (ids: Iterable<number>): Account[] => {
    const set = new Set(ids)
    return accounts.filter((a) => set.has(a.id))
  }
  // Hàng Muse cao để đủ hai thanh hạn mức; ẩn cả ba cột Muse thì cao như hàng thường.
  const tall = columns.some((key) => MUSE_COLUMN_KEYS.includes(key))
  const { appliesTo } = ctx
  const layout = useMemo(
    () =>
      rowLayout(
        accounts.map((a) =>
          tall && appliesTo?.(a, 'museQuota') === true ? MUSE_ROW_HEIGHT : TABLE_ROW_HEIGHT,
        ),
      ),
    [accounts, tall, appliesTo],
  )
  const heightOf = (index: number): number => layout.tops[index + 1]! - layout.tops[index]!
  const table = useRowTable<EditableColumn>({
    layout,
    order: accounts.map((a) => a.id),
    selection,
    onSelection,
    editable: columns.filter(isEditableColumn),
    // Enter và nhấp đúp không mở tài khoản (chủ dự án, 2026-12-22): mở bằng "Đi tới" ở menu.
    onDelete: (ids) => onDelete(pick(ids)),
    doubleClick: 'edit',
  })
  /** Độ rộng đang kéo (chưa lưu). */
  const [dragging, setDragging] = useState<{ key: AccountColumnKey; width: number } | null>(null)
  const widthOf = (key: AccountColumnKey): number | undefined =>
    dragging?.key === key ? dragging.width : widths[key]
  const sizeStyle = (key: AccountColumnKey) => {
    const w = widthOf(key)
    return w === undefined ? undefined : { width: w, minWidth: w, maxWidth: w }
  }

  const startResize = (key: AccountColumnKey) => (event: PointerEvent<HTMLSpanElement>) => {
    event.preventDefault()
    event.stopPropagation()
    const th = event.currentTarget.closest('th')
    const startWidth = widthOf(key) ?? th?.getBoundingClientRect().width ?? 0
    const startX = event.clientX
    let width = clampColumnWidth(startWidth)
    const move = (e: globalThis.PointerEvent): void => {
      width = clampColumnWidth(startWidth + e.clientX - startX)
      setDragging({ key, width })
    }
    const up = (e: globalThis.PointerEvent): void => {
      width = clampColumnWidth(startWidth + e.clientX - startX)
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      setDragging(null)
      onResize?.(key, width)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }
  const scrollReport = useRef(onScrollChange)
  useEffect(() => {
    scrollReport.current = onScrollChange
  })
  const restored = useRef(false)

  // Khôi phục vị trí cuộn một lần, khi đã có dòng để cuộn tới.
  useLayoutEffect(() => {
    const scroller = scrollRef.current
    if (restored.current || !scroller || accounts.length === 0) return
    restored.current = true
    const at = revealId === null ? -1 : accounts.findIndex((a) => a.id === revealId)
    // Để tài khoản nằm khoảng giữa bảng, thấy được cả hàng xung quanh.
    if (at >= 0) scroller.scrollTop = Math.max(0, layout.tops[at]! - scroller.clientHeight / 2)
    else if (initialScrollTop && initialScrollTop > 0) scroller.scrollTop = initialScrollTop
  }, [accounts, layout, initialScrollTop, revealId])

  useEffect(() => {
    const scroller = scrollRef.current
    if (!scroller) return
    const report = (): void => scrollReport.current?.(scroller.scrollTop)
    scroller.addEventListener('scroll', report, { passive: true })
    return () => scroller.removeEventListener('scroll', report)
  }, [])

  useLayoutEffect(() => {
    const scroller = scrollRef.current
    if (!scroller) return
    const update = (): void => {
      const height = scroller.clientHeight
      if (height === 0) {
        setRange((prev) => (prev === null ? prev : null))
        return
      }
      const { start, end } = visibleRows(layout, scroller.scrollTop, height, OVERSCAN)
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
  }, [layout])

  useEffect(() => {
    if (openMenu === null) return
    const close = (event: Event): void => {
      if (!(event.target as Element | null)?.closest?.('.row-menu')) setOpenMenu(null)
    }
    // Esc chỉ đóng menu, không lan lên window để đóng luôn cả màn đang mở (rà soát giao diện đợt 2).
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      setOpenMenu(null)
    }
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', onKey)
    }
  }, [openMenu])

  const start = range === null ? 0 : Math.min(range.start, accounts.length)
  const end = range === null ? accounts.length : Math.min(range.end, accounts.length)
  const visible = accounts.slice(start, end)

  const ariaSort = (key: AccountColumnKey): 'ascending' | 'descending' | undefined =>
    sort?.key === key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined

  const cell = (account: Account, key: AccountColumnKey) => {
    if (ctx.appliesTo && !ctx.appliesTo(account, key))
      return <span className="table-na">{t('accounts.notApplicable')}</span>
    switch (key) {
      case 'id':
        return (
          <>
            {selection.ids.has(account.id) && <CheckIcon />}
            {`#${account.id}`}
          </>
        )
      case 'nickname':
        return account.nickname
      case 'type': {
        const type = ctx.typeFor?.(account.typeId)
        const name = ctx.typeNameFor?.(account.typeId) ?? type?.name ?? ''
        return (
          <span className="table-type">
            {type && <TypeIcon type={type} />}
            <span>{name}</span>
          </span>
        )
      }
      case 'username':
        return account.username ?? ''
      case 'proxy': {
        if (account.proxyId === null)
          return <span className="table-muted">{t('accounts.noProxy')}</span>
        const proxy = ctx.proxyFor?.(account.proxyId)
        if (!proxy) return ''
        return (
          <span className="table-proxy">
            <ProxyDot status={proxy.status} />
            <span className="table-proxy-name">{proxy.name}</span>
            {proxy.status === 'bad' && (
              <span className="table-proxy-bad">{t('accounts.proxyBad')}</span>
            )}
          </span>
        )
      }
      case 'museQuota':
      case 'museVideos':
      case 'museTasks': {
        const usage = ctx.museFor?.(account.id)
        if (!usage) return ''
        if (key === 'museQuota') return <MuseQuotaCell usage={usage} />
        return key === 'museVideos' ? (
          <MuseVideosCell usage={usage} />
        ) : (
          <MuseTasksCell usage={usage} />
        )
      }
      case 'tags':
        return account.tags.join(', ')
      case 'notes':
        return account.notes.split('\n')[0] ?? ''
      case 'status': {
        const status = ctx.statusFor(account.id)
        return (
          <span className={`table-status status-${status ?? 'closed'}`}>
            <span className="table-status-dot" aria-hidden="true" />
            {t(`accounts.status.${status ?? 'closed'}`)}
          </span>
        )
      }
      case 'alwaysOn':
        // Chỉ có bật/tắt nên là ô tick, sửa ngay trong bảng (chủ dự án, rà soát giao diện đợt 2).
        return (
          <input
            type="checkbox"
            className="table-check"
            aria-label={t('accounts.alwaysOnToggle', { name: accountDisplayName(account) })}
            title={t('accounts.col.alwaysOn')}
            checked={account.alwaysOn}
            onChange={() => onToggleAlwaysOn(account)}
            onDoubleClick={(event) => event.stopPropagation()}
          />
        )
      case 'mcp': {
        const type = ctx.typeFor?.(account.typeId)
        const off = type?.mcpEnabled === false
        const box = (
          <input
            type="checkbox"
            className="table-check"
            aria-label={t('accounts.mcpToggle', { name: accountDisplayName(account) })}
            title={off ? undefined : t('accounts.col.mcp')}
            checked={account.mcpEnabled}
            disabled={off}
            onChange={() => onToggleMcp(account)}
            onDoubleClick={(event) => event.stopPropagation()}
          />
        )
        if (!off) return box
        const name = ctx.typeNameFor?.(account.typeId) ?? type?.name ?? ''
        return <span title={t('accounts.mcpTypeOff', { type: name })}>{box}</span>
      }
      case 'cookies': {
        const n = ctx.cookiesFor?.(account.id) ?? null
        const key = `cookie:${account.id}`
        const name = accountDisplayName(account)
        const usage = ctx.museFor?.(account.id)
        const cookies = (
          <span className="table-cookies">
            {onOpenCookies && n !== null ? (
              <button
                type="button"
                className="link-button"
                aria-label={t('accounts.openCookies', { name })}
                title={t('accounts.openCookies', { name })}
                onClick={() => onOpenCookies(account)}
              >
                {n > 0 ? t('accounts.cookieCount', { count: n }) : t('accounts.noCookies')}
              </button>
            ) : (
              <span>
                {n === null
                  ? ''
                  : n > 0
                    ? t('accounts.cookieCount', { count: n })
                    : t('accounts.noCookies')}
              </span>
            )}
            {onExportCookies && (
              <span className="row-menu">
                <button
                  type="button"
                  className="btn btn-icon btn-sm"
                  aria-label={t('accounts.copyCookies', { name })}
                  title={t('accounts.copyCookies', { name })}
                  aria-haspopup="menu"
                  aria-expanded={openMenu === key}
                  disabled={!n}
                  onClick={() => setOpenMenu(openMenu === key ? null : key)}
                >
                  <CopyIcon />
                </button>
                {openMenu === key && (
                  <MenuList
                    className="menu"
                    floating
                    onClose={() => setOpenMenu(null)}
                    items={cookieExportItems(t, (...args) => onExportCookies(account, ...args))}
                  />
                )}
              </span>
            )}
          </span>
        )
        if (!usage) return cookies
        return (
          <div className="muse-cell">
            <MuseLoginMark usage={usage} />
            {cookies}
          </div>
        )
      }
      case 'secrets':
        return [
          account.hasPassword ? t('accounts.password') : null,
          account.hasTotp ? t('accounts.totp') : null,
        ]
          .filter(Boolean)
          .join(', ')
      case 'memory': {
        const kb = ctx.memoryFor(account.id)
        return kb === null ? '' : formatMemory(kb, i18n.language)
      }
      case 'createdAt':
        return account.createdAt === null ? (
          <span className="table-na">{t('accounts.createdUnknown')}</span>
        ) : (
          new Date(account.createdAt).toLocaleString(i18n.language)
        )
      case 'updatedAt':
        return new Date(account.updatedAt).toLocaleString(i18n.language)
    }
  }

  const numeric = (key: AccountColumnKey): boolean => key === 'id' || key === 'memory'
  // Mỗi cột có class col-<khóa> để đặt độ rộng mặc định trong styles/manage-table.css (9A, rà soát giao diện đợt 3).
  const cellClass = (key: AccountColumnKey): string => {
    if (key === 'id') return 'num col-id'
    if (key === 'memory') return 'num col-memory'
    if (key === 'alwaysOn') return 'col-check col-alwaysOn'
    if (key === 'mcp') return 'col-check col-mcp'
    return `col-${key}`
  }

  /** Rê chuột thấy đủ chữ của ô bị cắt "…". */
  const cellTitle = (account: Account, key: AccountColumnKey): string | undefined => {
    if (key === 'notes') return account.notes || undefined
    if (key === 'tags') return account.tags.join(', ') || undefined
    if (key === 'nickname') return account.nickname || undefined
    if (key === 'username') return account.username ?? undefined
    return undefined
  }

  const editor = (account: Account, key: EditableColumn) => {
    const at = { id: account.id, key }
    return (
      <CellEditor
        kind={key === 'notes' ? 'notes' : key === 'type' || key === 'proxy' ? 'select' : 'text'}
        label={`${t(`accounts.col.${key}`)}: ${accountDisplayName(account)}`}
        value={accountCellText(account, key)}
        draft={table.draft.current}
        onDraft={(value) => {
          table.draft.current = value
        }}
        options={key === 'type' ? typeOptions(types) : proxyOptions(proxies, t)}
        validate={(value) => (checkAccountCell(key, value) ? null : t(`form.errors.${key}`))}
        onSave={(value) => onSaveCell(account, key, value)}
        errorText={() => t('accounts.saveCellFailed')}
        onEnd={(step, refocus) => table.endEdit(at, step, refocus)}
      />
    )
  }

  return (
    <div
      className="accounts-table-scroll"
      ref={scrollRef}
      onClick={(event) => {
        // Bấm vào khoảng trống dưới các hàng: bỏ chọn, như Windows.
        if (event.target === event.currentTarget) onSelection(EMPTY_SELECTION)
      }}
    >
      <table
        {...table.tableProps}
        className="table accounts-table"
        aria-label={t('accounts.title')}
        aria-rowcount={accounts.length + 1}
      >
        <thead>
          <tr>
            {columns.map((key) => (
              <th
                key={key}
                scope="col"
                aria-sort={ariaSort(key)}
                className={`col-head${numeric(key) ? ' num' : ''}${key === 'id' ? ' col-id' : ''}${key === 'alwaysOn' || key === 'mcp' ? ' col-check' : ''}`}
                style={sizeStyle(key)}
                onClick={() => onSort(key)}
                onMouseEnter={key === 'museVideos' ? () => setVideosTipOpen(true) : undefined}
                onMouseLeave={key === 'museVideos' ? () => setVideosTipOpen(false) : undefined}
                onFocus={key === 'museVideos' ? () => setVideosTipOpen(true) : undefined}
                onBlur={key === 'museVideos' ? () => setVideosTipOpen(false) : undefined}
              >
                {/* Bấm cả ô tiêu đề là sắp xếp; nút để dùng bằng bàn phím (click nổi lên ô). */}
                <button
                  type="button"
                  className="table-sort"
                  aria-describedby={key === 'museVideos' && videosTipOpen ? videosTipId : undefined}
                >
                  {t(`accounts.col.${key}`)}
                  {sort?.key === key && (
                    <span aria-hidden="true">{sort.dir === 'asc' ? ' ↑' : ' ↓'}</span>
                  )}
                </button>
                {key === 'mcp' && (
                  <InfoTip label={t('accounts.mcpInfoLabel')} text={t('accounts.mcpInfo')} />
                )}
                {key === 'museVideos' && videosTipOpen && (
                  <Tooltip
                    id={videosTipId}
                    text={t('muse.videosHead')}
                    onClose={() => setVideosTipOpen(false)}
                  />
                )}
                {onResize && (
                  <span
                    className="col-resize"
                    role="separator"
                    aria-orientation="vertical"
                    aria-label={t('accounts.resizeColumn', { name: t(`accounts.col.${key}`) })}
                    title={t('accounts.resizeHint')}
                    onPointerDown={startResize(key)}
                    onClick={(event) => event.stopPropagation()}
                    onDoubleClick={(event) => {
                      event.stopPropagation()
                      onResize(key, null)
                    }}
                  />
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {start > 0 && <tr aria-hidden="true" style={{ height: layout.tops[start] }} />}
          {visible.map((account, i) => {
            const editing = table.editing?.id === account.id ? table.editing.key : null
            const row = table.rowProps(account.id)
            const isTall = heightOf(start + i) === MUSE_ROW_HEIGHT
            return (
              <tr
                key={account.id}
                aria-rowindex={start + i + 2}
                {...row}
                className={[row.className, isTall && 'tall'].filter(Boolean).join(' ') || undefined}
              >
                {columns.map((key) => {
                  const edit = isEditableColumn(key)
                  const open = edit && editing === key
                  return (
                    <td
                      key={key}
                      data-col={key}
                      className={`${cellClass(key)}${edit ? ' editable' : ''}${open ? ' editing' : ''}`}
                      style={sizeStyle(key)}
                      title={open ? undefined : cellTitle(account, key)}
                    >
                      {open ? editor(account, key) : cell(account, key)}
                    </td>
                  )
                })}
              </tr>
            )
          })}
          {end < accounts.length && (
            <tr aria-hidden="true" style={{ height: layout.total - layout.tops[end]! }} />
          )}
        </tbody>
      </table>
      {accounts.length === 0 && empty && <EmptyState title={empty.title} hint={empty.hint} />}
      {table.menuAt && (
        <MenuList
          className="menu"
          at={table.menuAt}
          onClose={table.closeMenu}
          items={menuItems(pick(selection.ids))}
        />
      )}
    </div>
  )
}
