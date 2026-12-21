import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
} from 'react'
import { useTranslation } from 'react-i18next'
import type { Account, AccountColumnKey, CookieFormat } from '../../../shared/types'
import { accountDisplayName } from '../../../shared/account-name'
import type { RowContext, SortState } from '../accounts-table'
import { formatMemory } from '../format'
import { clampColumnWidth, type ColumnWidths } from '../accounts-view-state'
import { CopyIcon, MoreIcon, PinIcon } from './icons'
import { TypeIcon } from './TypeIcon'

export const TABLE_ROW_HEIGHT = 36
const OVERSCAN = 8

export interface AccountsTableProps {
  /** Đã lọc và sắp. */
  accounts: Account[]
  /** Cột đang hiện, đúng thứ tự (cột chọn và Thao tác luôn có). */
  columns: AccountColumnKey[]
  sort: SortState
  onSort: (key: AccountColumnKey) => void
  selected: ReadonlySet<number>
  onToggle: (id: number, shift: boolean) => void
  /** Chọn/bỏ mọi dòng đang hiện. */
  onToggleAll: () => void
  ctx: RowContext
  /** "Đi tới" (và nhấp đúp): bật tài khoản và chuyển sang. */
  onOpen: (account: Account) => void
  /** "Bật": chạy tài khoản ở nền, vẫn ở lại màn này. */
  onTurnOn: (account: Account) => void
  onEdit: (account: Account) => void
  onCloseTab: (account: Account) => void
  onToggleAlwaysOn: (account: Account) => void
  onDelete: (account: Account) => void
  /** Chép cookie của tài khoản (cột Cookie). */
  onCopyCookies?: (account: Account, format: CookieFormat) => void
  /** Bấm tên proxy (cột Proxy): mở proxy đó ở màn Quản lý proxy. */
  onOpenProxy?: (proxyId: number) => void
  /** Vị trí cuộn lúc mở (khôi phục trạng thái làm việc). */
  initialScrollTop?: number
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
  selected,
  onToggle,
  onToggleAll,
  ctx,
  onOpen,
  onTurnOn,
  onEdit,
  onCloseTab,
  onToggleAlwaysOn,
  onDelete,
  onCopyCookies,
  onOpenProxy,
  initialScrollTop,
  onScrollChange,
  widths = {},
  onResize,
}: AccountsTableProps) {
  const { t, i18n } = useTranslation()
  const scrollRef = useRef<HTMLDivElement>(null)
  const allRef = useRef<HTMLInputElement>(null)
  const [range, setRange] = useState<{ start: number; end: number } | null>(null)
  const [openMenu, setOpenMenu] = useState<string | null>(null)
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
    if (initialScrollTop && initialScrollTop > 0) scroller.scrollTop = initialScrollTop
  }, [accounts.length, initialScrollTop])

  useEffect(() => {
    const scroller = scrollRef.current
    if (!scroller) return
    const report = (): void => scrollReport.current?.(scroller.scrollTop)
    scroller.addEventListener('scroll', report, { passive: true })
    return () => scroller.removeEventListener('scroll', report)
  }, [])

  const chosen = accounts.filter((a) => selected.has(a.id)).length
  const allChecked = accounts.length > 0 && chosen === accounts.length
  const someChecked = chosen > 0 && !allChecked

  useEffect(() => {
    if (allRef.current) allRef.current.indeterminate = someChecked
  }, [someChecked])

  useLayoutEffect(() => {
    const scroller = scrollRef.current
    if (!scroller) return
    const update = (): void => {
      const height = scroller.clientHeight
      if (height === 0) {
        setRange((prev) => (prev === null ? prev : null))
        return
      }
      const top = scroller.scrollTop
      const start = Math.max(0, Math.floor(top / TABLE_ROW_HEIGHT) - OVERSCAN)
      const end = Math.min(accounts.length, Math.ceil((top + height) / TABLE_ROW_HEIGHT) + OVERSCAN)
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
  }, [accounts.length])

  useEffect(() => {
    if (openMenu === null) return
    const close = (event: Event): void => {
      if (!(event.target as Element | null)?.closest?.('.row-menu')) setOpenMenu(null)
    }
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') setOpenMenu(null)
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
        return `#${account.id}`
      case 'label':
        return account.label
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
            {onOpenProxy ? (
              <button
                type="button"
                className="link-button"
                title={t('accounts.openProxy', { name: proxy.name })}
                onClick={(event) => {
                  event.stopPropagation()
                  onOpenProxy(proxy.id)
                }}
              >
                {proxy.name}
              </button>
            ) : (
              proxy.name
            )}
            {proxy.status === 'bad' && (
              <span className="table-proxy-bad">
                <span className="table-status-dot" aria-hidden="true" />
                {t('accounts.proxyBad')}
              </span>
            )}
          </span>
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
        return account.alwaysOn ? (
          <span className="table-pin">
            <PinIcon />
            {t('accounts.yes')}
          </span>
        ) : (
          ''
        )
      case 'cookies': {
        const n = ctx.cookiesFor?.(account.id) ?? null
        const key = `cookie:${account.id}`
        const name = accountDisplayName(account)
        return (
          <span className="table-cookies">
            <span>
              {n === null
                ? ''
                : n > 0
                  ? t('accounts.cookieCount', { count: n })
                  : t('accounts.noCookies')}
            </span>
            {onCopyCookies && (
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
                  <span className="menu menu-list" role="menu">
                    {(['json', 'header'] as const).map((format) => (
                      <button
                        key={format}
                        type="button"
                        role="menuitem"
                        className="menu-item"
                        onClick={() => {
                          setOpenMenu(null)
                          onCopyCookies(account, format)
                        }}
                      >
                        {t(format === 'json' ? 'accounts.copyJson' : 'accounts.copyHeader')}
                      </button>
                    ))}
                  </span>
                )}
              </span>
            )}
          </span>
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
      case 'updatedAt':
        return new Date(account.updatedAt).toLocaleString(i18n.language)
    }
  }

  const numeric = (key: AccountColumnKey): boolean => key === 'id' || key === 'memory'

  const onRowCheck = (id: number) => (event: MouseEvent<HTMLInputElement>) => {
    event.stopPropagation()
    onToggle(id, event.shiftKey)
  }

  return (
    <div className="accounts-table-scroll" ref={scrollRef}>
      <table className="table accounts-table" role="grid" aria-rowcount={accounts.length + 1}>
        <thead>
          <tr>
            <th className="col-select" scope="col">
              <input
                ref={allRef}
                type="checkbox"
                aria-label={t('accounts.selectAll')}
                checked={allChecked}
                disabled={accounts.length === 0}
                onChange={onToggleAll}
              />
            </th>
            {columns.map((key) => (
              <th
                key={key}
                scope="col"
                aria-sort={ariaSort(key)}
                className={`col-head${numeric(key) ? ' num' : ''}`}
                style={sizeStyle(key)}
                onClick={() => onSort(key)}
              >
                {/* Bấm cả ô tiêu đề là sắp xếp; nút để dùng bằng bàn phím (click nổi lên ô). */}
                <button type="button" className="table-sort">
                  {t(`accounts.col.${key}`)}
                  {sort?.key === key && (
                    <span aria-hidden="true">{sort.dir === 'asc' ? ' ↑' : ' ↓'}</span>
                  )}
                </button>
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
            <th className="col-actions" scope="col">
              {t('accounts.actions')}
            </th>
          </tr>
        </thead>
        <tbody>
          {start > 0 && <tr aria-hidden="true" style={{ height: start * TABLE_ROW_HEIGHT }} />}
          {visible.map((account, i) => {
            const name = accountDisplayName(account)
            const isOpen = ctx.statusFor(account.id) !== null
            return (
              <tr
                key={account.id}
                aria-rowindex={start + i + 2}
                aria-selected={selected.has(account.id)}
                className={selected.has(account.id) ? 'selected' : undefined}
                onDoubleClick={() => onOpen(account)}
              >
                <td className="col-select">
                  <input
                    type="checkbox"
                    aria-label={t('accounts.selectRow', { name })}
                    checked={selected.has(account.id)}
                    onClick={onRowCheck(account.id)}
                    onChange={() => undefined}
                  />
                </td>
                {columns.map((key) => (
                  <td
                    key={key}
                    className={numeric(key) ? 'num' : key === 'cookies' ? 'col-cookies' : undefined}
                    style={sizeStyle(key)}
                    title={
                      key === 'notes'
                        ? account.notes
                        : key === 'tags'
                          ? account.tags.join(', ')
                          : undefined
                    }
                  >
                    {cell(account, key)}
                  </td>
                ))}
                <td className="col-actions">
                  <button type="button" className="btn btn-sm" onClick={() => onTurnOn(account)}>
                    {t('accounts.turnOn')}
                  </button>
                  <button type="button" className="btn btn-sm" onClick={() => onOpen(account)}>
                    {t('accounts.goTo')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={() => onEdit(account)}
                  >
                    {t('common.edit')}
                  </button>
                  <div className="row-menu">
                    <button
                      type="button"
                      className="btn btn-icon btn-sm"
                      aria-label={t('sidebar.moreActions')}
                      title={t('sidebar.moreActions')}
                      aria-expanded={openMenu === `row:${account.id}`}
                      onClick={() =>
                        setOpenMenu(openMenu === `row:${account.id}` ? null : `row:${account.id}`)
                      }
                    >
                      <MoreIcon />
                    </button>
                    {openMenu === `row:${account.id}` && (
                      <div className="menu menu-list" role="menu">
                        {isOpen && (
                          <button
                            type="button"
                            role="menuitem"
                            className="menu-item"
                            onClick={() => {
                              setOpenMenu(null)
                              onCloseTab(account)
                            }}
                          >
                            {t('sidebar.closeTab')}
                          </button>
                        )}
                        <button
                          type="button"
                          role="menuitem"
                          className="menu-item"
                          onClick={() => {
                            setOpenMenu(null)
                            onToggleAlwaysOn(account)
                          }}
                        >
                          {account.alwaysOn ? t('accounts.alwaysOnOff') : t('accounts.alwaysOnOn')}
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          className="menu-item menu-item-danger"
                          onClick={() => {
                            setOpenMenu(null)
                            onDelete(account)
                          }}
                        >
                          {t('common.delete')}
                        </button>
                      </div>
                    )}
                  </div>
                </td>
              </tr>
            )
          })}
          {end < accounts.length && (
            <tr aria-hidden="true" style={{ height: (accounts.length - end) * TABLE_ROW_HEIGHT }} />
          )}
        </tbody>
      </table>
      {accounts.length === 0 && (
        <div className="empty-state">
          <p>{t('accounts.noRows')}</p>
        </div>
      )}
    </div>
  )
}
