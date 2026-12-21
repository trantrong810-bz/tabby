import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type {
  Account,
  AccountColumnKey,
  AccountType,
  BulkAccountPatch,
  CookieFormat,
  TabStatus,
} from '../../../shared/types'
import { DEFAULT_ACCOUNT_COLUMNS, columnAppliesTo } from '../../../shared/account-columns'
import {
  filterAccounts,
  nextSort,
  sortAccounts,
  toggleRange,
  type RowContext,
  type SortState,
  type StatusFilter,
} from '../accounts-table'
import {
  loadColumnWidths,
  saveColumnWidths,
  type ColumnWidths,
  loadAccountsView,
  readSessionSelection,
  saveAccountsView,
  writeSessionSelection,
} from '../accounts-view-state'
import { AccountsTable } from './AccountsTable'
import { BulkEditDialog } from './BulkEditDialog'
import { ColumnPicker } from './ColumnPicker'
import { ConfirmDialog } from './ConfirmDialog'
import { FilterPanel } from './FilterPanel'
import { CloseIcon, FilterIcon, ReloadIcon } from './icons'

export interface AccountsScreenProps {
  types: AccountType[]
  accounts: Account[]
  /** Mở từ một loại ở thanh bên: chọn sẵn chip loại đó. null = giữ bộ lọc đã nhớ. */
  initialTypeId: number | null
  statusFor: (id: number) => TabStatus | null
  memoryFor: (id: number) => number | null
  /** App mở tab và đóng màn. */
  onOpenAccount: (account: Account) => void
  /** App mở hộp sửa một tài khoản. */
  onEditAccount: (account: Account) => void
  /** Dữ liệu đã đổi (sửa/xóa hàng loạt): App tải lại danh sách. */
  onDataChanged: () => void
  onClose: () => void
}

const STATUS_FILTERS: StatusFilter[] = ['open', 'sleeping', 'alwaysOn']
const STATUS_LABEL: Record<StatusFilter, string> = {
  open: 'sidebar.filterOpen',
  sleeping: 'sidebar.filterSleeping',
  alwaysOn: 'sidebar.filterAlwaysOn',
}

type Pending = { kind: 'delete'; ids: number[] } | { kind: 'bulk'; ids: number[] } | null

const SCROLL_SAVE_MS = 300

/**
 * Màn quản lý tài khoản: mọi tài khoản trong một bảng, lọc theo trạng thái và loại, sắp xếp, chọn
 * nhiều, sửa/xóa hàng loạt. Nhớ trạng thái làm việc (chữ tìm, chip, sắp xếp, vị trí cuộn; dòng đang
 * chọn chỉ khi app đang chạy).
 */
export function AccountsScreen({
  types,
  accounts,
  initialTypeId,
  statusFor,
  memoryFor,
  onOpenAccount,
  onEditAccount,
  onDataChanged,
  onClose,
}: AccountsScreenProps) {
  const { t } = useTranslation()
  const [saved] = useState(() => loadAccountsView(window.localStorage))
  const [columns, setColumns] = useState<AccountColumnKey[]>([...DEFAULT_ACCOUNT_COLUMNS])
  const [widths, setWidths] = useState<ColumnWidths>(() => loadColumnWidths(window.localStorage))
  const [text, setText] = useState(saved.text)
  const [statuses, setStatuses] = useState<ReadonlySet<StatusFilter>>(() => new Set(saved.statuses))
  const [typeIds, setTypeIds] = useState<ReadonlySet<number>>(
    () => new Set(initialTypeId !== null ? [initialTypeId] : saved.typeIds),
  )
  const [sort, setSort] = useState<SortState>(saved.sort)
  const [selected, setSelected] = useState<ReadonlySet<number>>(
    () => new Set(readSessionSelection().ids),
  )
  const [anchor, setAnchor] = useState<number | null>(() => readSessionSelection().anchor)
  const [menu, setMenu] = useState<'filter' | 'columns' | null>(null)
  const [pending, setPending] = useState<Pending>(null)
  const rootRef = useRef<HTMLElement>(null)
  const [cookieCounts, setCookieCounts] = useState<Record<number, number>>({})
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const scrollTop = useRef(saved.scrollTop)
  const scrollTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Chip của loại đã bị xóa không còn tác dụng: bỏ khỏi bộ lọc.
  const typeKey = types.map((type) => type.id).join(',')
  const activeTypeIds = useMemo(() => {
    const known = new Set(types.map((type) => type.id))
    return new Set([...typeIds].filter((id) => known.has(id)))
  }, [typeIds, types])

  const viewRef = useRef({ text, statuses, typeIds: activeTypeIds, sort })
  useLayoutEffect(() => {
    viewRef.current = { text, statuses, typeIds: activeTypeIds, sort }
  })
  const persist = useCallback((): void => {
    const v = viewRef.current
    saveAccountsView(window.localStorage, {
      text: v.text,
      statuses: [...v.statuses],
      typeIds: [...v.typeIds],
      sort: v.sort,
      scrollTop: scrollTop.current,
    })
  }, [])

  useEffect(persist, [text, statuses, typeIds, sort, persist])
  useEffect(() => writeSessionSelection({ ids: [...selected], anchor }), [selected, anchor])
  useEffect(
    () => () => {
      if (scrollTimer.current) clearTimeout(scrollTimer.current)
      persist()
    },
    [persist],
  )

  const onScrollChange = (top: number): void => {
    scrollTop.current = top
    if (scrollTimer.current) clearTimeout(scrollTimer.current)
    scrollTimer.current = setTimeout(persist, SCROLL_SAVE_MS)
  }

  const loadCookies = useCallback((ids: number[]): void => {
    void Promise.all(ids.map((id) => window.api.getCookieCounts(id).catch(() => ({}))))
      .then((parts) => setCookieCounts(Object.assign({}, ...parts) as Record<number, number>))
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    if (typeKey !== '') loadCookies(typeKey.split(',').map(Number))
  }, [typeKey, loadCookies])

  useEffect(
    () => () => {
      if (noticeTimer.current) clearTimeout(noticeTimer.current)
    },
    [],
  )

  const showNotice = (kind: 'success' | 'error', text: string): void => {
    setNotice({ kind, text })
    if (noticeTimer.current) clearTimeout(noticeTimer.current)
    noticeTimer.current = setTimeout(() => setNotice(null), 3000)
  }

  const copyCookies = (account: Account, format: CookieFormat): void => {
    void window.api
      .copyCookies(account.id, format)
      .then((count) => showNotice('success', t('accounts.copied', { count })))
      .catch(() => showNotice('error', t('accounts.copyFailed')))
  }

  useEffect(() => {
    let alive = true
    void window.api
      .getAccountColumns()
      .then((keys) => {
        if (alive) setColumns(keys)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [])

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || pending !== null) return
      if (menu !== null) setMenu(null)
      else onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menu, pending, onClose])

  useEffect(() => {
    if (menu === null) return
    const close = (event: Event): void => {
      if (!(event.target as Element | null)?.closest?.('.accounts-popover')) setMenu(null)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [menu])

  const typeNames = useMemo(() => new Map(types.map((type) => [type.id, type.name])), [types])
  const typeById = useMemo(() => new Map(types.map((type) => [type.id, type])), [types])
  const ctx: RowContext = useMemo(
    () => ({
      statusFor,
      memoryFor,
      cookiesFor: (id: number) => cookieCounts[id] ?? null,
      typeNameFor: (typeId: number) => typeNames.get(typeId) ?? '',
      typeFor: (typeId: number) => typeById.get(typeId),
      appliesTo: (account: Account, key: AccountColumnKey) => columnAppliesTo(key, account.typeId),
    }),
    [statusFor, memoryFor, cookieCounts, typeNames, typeById],
  )
  const rows = useMemo(() => {
    const known = accounts.filter((a) => typeNames.has(a.typeId))
    return sortAccounts(filterAccounts(known, text, statuses, ctx, activeTypeIds), sort, ctx)
  }, [accounts, typeNames, text, statuses, ctx, activeTypeIds, sort])
  const rowIds = useMemo(() => rows.map((a) => a.id), [rows])
  const pickedIds = rowIds.filter((id) => selected.has(id))

  const saveColumns = (keys: AccountColumnKey[]): void => {
    setColumns(keys)
    void window.api
      .setAccountColumns(keys)
      .then(setColumns)
      .catch(() => undefined)
  }

  const toggleStatus = (f: StatusFilter): void =>
    setStatuses((prev) => {
      const next = new Set(prev)
      if (next.has(f)) next.delete(f)
      else next.add(f)
      return next
    })

  const toggleType = (id: number): void =>
    setTypeIds(() => {
      const next = new Set(activeTypeIds)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const toggleAll = (): void => {
    if (rowIds.length === 0) return
    const all = rowIds.every((id) => selected.has(id))
    setSelected(all ? new Set() : new Set(rowIds))
  }

  const pickedAccounts = (): Account[] => rows.filter((a) => selected.has(a.id))
  const pickedTypeId = (ids: number[]): number | null => {
    const set = new Set(accounts.filter((a) => ids.includes(a.id)).map((a) => a.typeId))
    return set.size === 1 ? [...set][0]! : null
  }
  const hasChips = statuses.size > 0 || activeTypeIds.size > 0

  if (types.length === 0)
    return (
      <section className="accounts-screen" aria-label={t('accounts.title')} ref={rootRef}>
        <header className="accounts-header">
          <h1 className="accounts-title">{t('accounts.title')}</h1>
          <button
            type="button"
            className="btn btn-icon"
            aria-label={t('accounts.close')}
            title={t('accounts.close')}
            onClick={onClose}
          >
            <CloseIcon />
          </button>
        </header>
        <div className="empty-state">
          <p>{t('accounts.empty')}</p>
        </div>
      </section>
    )

  return (
    <section className="accounts-screen" aria-label={t('accounts.title')} ref={rootRef}>
      <header className="accounts-header">
        <h1 className="accounts-title">{t('accounts.title')}</h1>
        <button
          type="button"
          className="btn btn-icon"
          aria-label={t('accounts.close')}
          title={t('accounts.close')}
          onClick={onClose}
        >
          <CloseIcon />
        </button>
      </header>

      <div className="accounts-toolbar">
        <input
          className="input accounts-filter"
          type="search"
          aria-label={t('sidebar.filter')}
          placeholder={t('sidebar.filterPlaceholder')}
          value={text}
          spellCheck={false}
          autoComplete="off"
          onChange={(e) => setText(e.target.value)}
        />
        <div className="accounts-popover">
          <button
            type="button"
            className={`btn btn-icon${hasChips ? ' active' : ''}`}
            aria-label={t('sidebar.filterMenu')}
            title={t('sidebar.filterMenu')}
            aria-expanded={menu === 'filter'}
            onClick={() => setMenu(menu === 'filter' ? null : 'filter')}
          >
            <FilterIcon />
          </button>
          {menu === 'filter' && (
            <FilterPanel
              label={t('sidebar.filterMenu')}
              groups={[
                {
                  id: 'status',
                  label: t('filters.status'),
                  options: STATUS_FILTERS.map((f) => ({
                    key: f,
                    label: t(STATUS_LABEL[f]),
                    selected: statuses.has(f),
                  })),
                  onToggle: (key) => toggleStatus(key as StatusFilter),
                },
                {
                  id: 'type',
                  label: t('filters.accountType'),
                  options: types.map((type) => ({
                    key: String(type.id),
                    label: type.name,
                    selected: activeTypeIds.has(type.id),
                  })),
                  onToggle: (key) => toggleType(Number(key)),
                },
              ]}
            />
          )}
        </div>
        {hasChips && (
          <ul className="filter-chips" aria-label={t('sidebar.activeFilters')}>
            {[...statuses].map((f) => (
              <li key={f} className="chip">
                {t(STATUS_LABEL[f])}
                <button
                  type="button"
                  className="chip-remove"
                  aria-label={t('sidebar.removeFilter', { name: t(STATUS_LABEL[f]) })}
                  title={t('sidebar.removeFilter', { name: t(STATUS_LABEL[f]) })}
                  onClick={() => toggleStatus(f)}
                >
                  <CloseIcon />
                </button>
              </li>
            ))}
            {types
              .filter((type) => activeTypeIds.has(type.id))
              .map((type) => (
                <li key={`t${type.id}`} className="chip">
                  {type.name}
                  <button
                    type="button"
                    className="chip-remove"
                    aria-label={t('sidebar.removeFilter', { name: type.name })}
                    title={t('sidebar.removeFilter', { name: type.name })}
                    onClick={() => toggleType(type.id)}
                  >
                    <CloseIcon />
                  </button>
                </li>
              ))}
          </ul>
        )}
        {columns.includes('cookies') && (
          <button
            type="button"
            className="btn btn-icon accounts-columns"
            aria-label={t('accounts.refreshCookies')}
            title={t('accounts.refreshCookies')}
            onClick={() => loadCookies(types.map((type) => type.id))}
          >
            <ReloadIcon />
          </button>
        )}
        <div className="accounts-popover accounts-columns">
          <button
            type="button"
            className="btn"
            aria-haspopup="dialog"
            aria-expanded={menu === 'columns'}
            onClick={() => setMenu(menu === 'columns' ? null : 'columns')}
          >
            {t('accounts.columnsButton')}
          </button>
          {menu === 'columns' && (
            <div className="menu accounts-columns-panel">
              <ColumnPicker
                columns={columns}
                onChange={saveColumns}
                onReset={() => saveColumns([...DEFAULT_ACCOUNT_COLUMNS])}
              />
            </div>
          )}
        </div>
      </div>

      {notice && (
        <p
          className={`notice notice-${notice.kind} accounts-notice`}
          role={notice.kind === 'error' ? 'alert' : 'status'}
        >
          {notice.text}
        </p>
      )}

      {pickedIds.length > 0 && (
        <div
          className="selection-bar accounts-bulk"
          role="region"
          aria-label={t('selection.label')}
        >
          <span className="selection-bar-count" role="status">
            {t('selection.count', { count: pickedIds.length })}
          </span>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              for (const a of pickedAccounts()) void window.api.openTabInBackground(a.id)
            }}
          >
            {t('accounts.openTabs')}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => {
              for (const a of pickedAccounts())
                if (statusFor(a.id) !== null) void window.api.closeTab(a.id)
            }}
          >
            {t('accounts.closeTabs')}
          </button>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setPending({ kind: 'bulk', ids: pickedIds })}
          >
            {t('common.edit')}
          </button>
          <button
            type="button"
            className="btn btn-sm btn-danger"
            onClick={() => setPending({ kind: 'delete', ids: pickedIds })}
          >
            {t('common.delete')}
          </button>
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => setSelected(new Set())}
          >
            {t('selection.clear')}
          </button>
        </div>
      )}

      <AccountsTable
        accounts={rows}
        columns={columns}
        sort={sort}
        onSort={(key) => setSort((prev) => nextSort(prev, key))}
        selected={selected}
        onToggle={(id, shift) => {
          setSelected((prev) => toggleRange(prev, rowIds, anchor, id, shift))
          setAnchor(id)
        }}
        onToggleAll={toggleAll}
        ctx={ctx}
        initialScrollTop={saved.scrollTop}
        onScrollChange={onScrollChange}
        widths={widths}
        onResize={(key, width) => {
          setWidths((prev) => {
            const next = { ...prev }
            if (width === null) delete next[key]
            else next[key] = width
            saveColumnWidths(window.localStorage, next)
            return next
          })
        }}
        onOpen={onOpenAccount}
        onTurnOn={(a) => void window.api.openTabInBackground(a.id)}
        onEdit={onEditAccount}
        onCloseTab={(a) => void window.api.closeTab(a.id)}
        onToggleAlwaysOn={(a) => {
          void window.api
            .setAccountLifecycle(a.id, { alwaysOn: !a.alwaysOn })
            .then(onDataChanged)
            .catch(() => undefined)
        }}
        onDelete={(a) => setPending({ kind: 'delete', ids: [a.id] })}
        onCopyCookies={copyCookies}
      />

      {pending?.kind === 'delete' && (
        <ConfirmDialog
          title={t('accounts.deleteTitle')}
          message={t('accounts.deleteMessage', { count: pending.ids.length })}
          onConfirm={async () => {
            await window.api.removeAccounts(pending.ids)
            setSelected((prev) => new Set([...prev].filter((id) => !pending.ids.includes(id))))
            setPending(null)
            onDataChanged()
          }}
          onCancel={() => setPending(null)}
        />
      )}
      {pending?.kind === 'bulk' && (
        <BulkEditDialog
          count={pending.ids.length}
          types={types}
          currentTypeId={pickedTypeId(pending.ids)}
          onSubmit={async (patch: BulkAccountPatch) => {
            const n = await window.api.updateAccounts(pending.ids, patch)
            onDataChanged()
            return n
          }}
          onClose={() => setPending(null)}
        />
      )}
    </section>
  )
}
