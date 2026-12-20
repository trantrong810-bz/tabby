import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type {
  Account,
  AccountColumnKey,
  AccountType,
  BulkAccountPatch,
  CookieFormat,
  MuseRow,
  TabStatus,
} from '../../../shared/types'
import {
  columnKeysFor,
  DEFAULT_ACCOUNT_COLUMNS,
  defaultColumnsFor,
} from '../../../shared/account-columns'
import { isMuseHome } from '../../../shared/muse-usage'
import {
  filterAccounts,
  nextSort,
  sortAccounts,
  toggleRange,
  type RowContext,
  type SortState,
  type StatusFilter,
} from '../accounts-table'
import { AccountsTable } from './AccountsTable'
import { BulkEditDialog } from './BulkEditDialog'
import { ColumnPicker } from './ColumnPicker'
import { ConfirmDialog } from './ConfirmDialog'
import { TypeIcon } from './TypeIcon'
import { CloseIcon, FilterIcon, ReloadIcon } from './icons'

export interface AccountsScreenProps {
  types: AccountType[]
  accounts: Account[]
  /** null = loại đầu tiên. */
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
  outOfCredit: 'sidebar.filterOutOfCredit',
}

type Pending = { kind: 'delete'; ids: number[] } | { kind: 'bulk'; ids: number[] } | null

/** Màn quản lý tài khoản: bảng theo loại, lọc, sắp xếp, chọn nhiều, sửa/xóa hàng loạt. */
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
  const [typeId, setTypeId] = useState<number | null>(initialTypeId ?? types[0]?.id ?? null)
  const [columns, setColumns] = useState<AccountColumnKey[]>([...DEFAULT_ACCOUNT_COLUMNS])
  const [text, setText] = useState('')
  const [statuses, setStatuses] = useState<ReadonlySet<StatusFilter>>(() => new Set())
  const [sort, setSort] = useState<SortState>(null)
  const [selected, setSelected] = useState<ReadonlySet<number>>(() => new Set())
  const [anchor, setAnchor] = useState<number | null>(null)
  const [menu, setMenu] = useState<'filter' | 'columns' | null>(null)
  const [pending, setPending] = useState<Pending>(null)
  const rootRef = useRef<HTMLElement>(null)
  const [cookieCounts, setCookieCounts] = useState<Record<number, number>>({})
  const [museRows, setMuseRows] = useState<Record<number, MuseRow>>({})
  const [museBusy, setMuseBusy] = useState(false)
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Loại đang xem bị xóa: sang loại đầu tiên còn lại (hoặc trống).
  const current = types.find((type) => type.id === typeId) ?? types[0] ?? null
  const currentId = current?.id ?? null
  const isMuse = current !== null && isMuseHome(current.homeUrl)
  const statusFilters = isMuse ? [...STATUS_FILTERS, 'outOfCredit' as const] : STATUS_FILTERS

  const chooseType = (id: number): void => {
    if (id === currentId) return
    setTypeId(id)
    setSelected(new Set())
    setAnchor(null)
    setStatuses((prev) => {
      if (!prev.has('outOfCredit')) return prev
      const next = new Set(prev)
      next.delete('outOfCredit')
      return next
    })
  }

  const loadCookies = useCallback((typeId: number): void => {
    void window.api
      .getCookieCounts(typeId)
      .then(setCookieCounts)
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    if (currentId !== null) loadCookies(currentId)
  }, [currentId, loadCookies])

  // Loại muse.ai: hiện số đã lưu ngay, rồi đọc lại từ muse.ai (main đọc tối đa 3 tài khoản cùng lúc).
  useEffect(() => {
    if (currentId === null || !isMuse) return
    let alive = true
    const apply = (rows: Record<number, MuseRow>): void => {
      if (alive) setMuseRows((prev) => ({ ...prev, ...rows }))
    }
    void window.api
      .getMuseUsage(currentId)
      .then(apply)
      .then(() => window.api.refreshMuseUsage(currentId))
      .then(apply)
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [currentId, isMuse])

  const refreshMuse = (typeId: number): void => {
    setMuseBusy(true)
    void window.api
      .refreshMuseUsage(typeId)
      .then((rows) => setMuseRows((prev) => ({ ...prev, ...rows })))
      .catch(() => undefined)
      .finally(() => setMuseBusy(false))
  }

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
    if (currentId === null) return
    let alive = true
    void window.api
      .getAccountColumns(currentId)
      .then((keys) => {
        if (alive) setColumns(keys)
      })
      .catch(() => undefined)
    return () => {
      alive = false
    }
  }, [currentId])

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

  const ctx: RowContext = useMemo(
    () => ({
      statusFor,
      memoryFor,
      cookiesFor: (id: number) => cookieCounts[id] ?? null,
      museFor: (id: number) => museRows[id] ?? null,
    }),
    [statusFor, memoryFor, cookieCounts, museRows],
  )
  const counts = useMemo(() => {
    const map = new Map<number, number>()
    for (const a of accounts) map.set(a.typeId, (map.get(a.typeId) ?? 0) + 1)
    return map
  }, [accounts])
  const rows = useMemo(() => {
    const ofType = accounts.filter((a) => a.typeId === currentId)
    return sortAccounts(filterAccounts(ofType, text, statuses, ctx), sort, ctx)
  }, [accounts, currentId, text, statuses, sort, ctx])
  const rowIds = useMemo(() => rows.map((a) => a.id), [rows])
  const pickedIds = rowIds.filter((id) => selected.has(id))

  const saveColumns = (keys: AccountColumnKey[]): void => {
    setColumns(keys)
    if (currentId !== null)
      void window.api
        .setAccountColumns(currentId, keys)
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

  const toggleAll = (): void => {
    if (rowIds.length === 0) return
    const all = rowIds.every((id) => selected.has(id))
    setSelected(all ? new Set() : new Set(rowIds))
  }

  const pickedAccounts = (): Account[] => rows.filter((a) => selected.has(a.id))

  if (current === null)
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
        <div className="accounts-types" role="tablist" aria-label={t('accounts.types')}>
          {types.map((type) => (
            <button
              key={type.id}
              type="button"
              role="tab"
              aria-selected={type.id === currentId}
              className={`accounts-type${type.id === currentId ? ' active' : ''}`}
              onClick={() => chooseType(type.id)}
            >
              <TypeIcon type={type} />
              <span>{type.name}</span>
              <span className="accounts-type-count">{counts.get(type.id) ?? 0}</span>
            </button>
          ))}
        </div>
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
            className={`btn btn-icon${statuses.size > 0 ? ' active' : ''}`}
            aria-label={t('sidebar.filterMenu')}
            title={t('sidebar.filterMenu')}
            aria-haspopup="menu"
            aria-expanded={menu === 'filter'}
            onClick={() => setMenu(menu === 'filter' ? null : 'filter')}
          >
            <FilterIcon />
          </button>
          {menu === 'filter' && (
            <div className="menu menu-list" role="menu" aria-label={t('sidebar.filterMenu')}>
              {statusFilters.map((f) => (
                <button
                  key={f}
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={statuses.has(f)}
                  className="menu-item"
                  onClick={() => toggleStatus(f)}
                >
                  {t(STATUS_LABEL[f])}
                </button>
              ))}
            </div>
          )}
        </div>
        {statuses.size > 0 && (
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
          </ul>
        )}
        {columns.includes('cookies') && (
          <button
            type="button"
            className="btn btn-icon accounts-columns"
            aria-label={t('accounts.refreshCookies')}
            title={t('accounts.refreshCookies')}
            onClick={() => loadCookies(current.id)}
          >
            <ReloadIcon />
          </button>
        )}
        {isMuse && (columns.includes('museUsage') || columns.includes('museCredit')) && (
          <button
            type="button"
            className="btn btn-icon accounts-columns"
            aria-label={t('accounts.refreshMuse')}
            title={t('accounts.refreshMuse')}
            aria-busy={museBusy}
            disabled={museBusy}
            onClick={() => refreshMuse(current.id)}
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
                available={columnKeysFor(current.homeUrl)}
                onReset={() => saveColumns(defaultColumnsFor(current.homeUrl))}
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
          currentTypeId={current.id}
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
