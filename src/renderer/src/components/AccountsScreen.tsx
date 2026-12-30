import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type {
  Account,
  AccountColumnKey,
  AccountType,
  BulkAccountPatch,
  ProxyServer,
  TabStatus,
} from '../../../shared/types'
import {
  DEFAULT_ACCOUNT_COLUMNS,
  MUSE_COLUMN_KEYS,
  columnAppliesTo,
} from '../../../shared/account-columns'
import { accountDisplayName } from '../../../shared/account-name'
import { isMuseUrl } from '../../../shared/muse'
import { saveAccountCell } from '../account-cells'
import { accountMenuItems } from '../account-menu'
import {
  commonTypeId,
  filterAccounts,
  nextSort,
  sortAccounts,
  type RowContext,
} from '../accounts-table'
import { loadColumnWidths, saveColumnWidths, type ColumnWidths } from '../accounts-view-state'
import type { OnCookieExport } from '../cookie-export'
import { useAccountsView } from '../hooks/useAccountsView'
import { useCookieCounts } from '../hooks/useCookieCounts'
import { useMuseUsage } from '../hooks/useMuseUsage'
import { useNotice } from '../hooks/useNotice'
import { EMPTY_SELECTION } from '../row-selection'
import { AccountExportDialog } from './AccountExportDialog'
import { AccountImportDialog } from './AccountImportDialog'
import { AccountsFilterChips } from './AccountsFilters'
import { AccountsTable } from './AccountsTable'
import { AccountsToolbar, type AccountsMenu } from './AccountsToolbar'
import { BulkEditDialog } from './BulkEditDialog'
import { withFixedColumn } from './ColumnPicker'
import { CookieDialog } from './CookieDialog'
import { FloatingNotice } from './FloatingNotice'
import { CloseIcon } from './icons'
import { TableStatusBar } from './TableStatusBar'

export interface AccountsScreenProps {
  types: AccountType[]
  accounts: Account[]
  /** Chọn sẵn chip loại này. null = giữ bộ lọc đã nhớ. */
  initialTypeId: number | null
  /** Danh sách proxy dùng chung (cột Proxy, bộ lọc Proxy). */
  proxies: ProxyServer[]
  /**
   * Mở từ số tài khoản ở màn Quản lý proxy: chỉ lọc theo proxy này (bỏ các bộ lọc khác).
   * null = giữ bộ lọc đã nhớ.
   */
  initialProxyId?: number | null
  /** "Chọn tất cả kết quả" ở Ctrl+K, "Tới quản lý tài khoản" ở thanh bên: tìm sẵn chữ này, bỏ mọi bộ lọc, chọn sẵn các tài khoản. */
  initialSearch?: { text: string; ids: number[]; only?: boolean } | null
  /** "Xem lịch sử" ở menu chuột phải. */
  onHistory?: (account: Account) => void
  /** "Mở proxy" ở menu chuột phải: mở màn Quản lý proxy với hộp sửa proxy đó. */
  onOpenProxy?: (proxyId: number) => void
  statusFor: (id: number) => TabStatus | null
  memoryFor: (id: number) => number | null
  /** App mở tab và đóng màn. */
  onOpenAccount: (account: Account) => void
  /** Đưa tài khoản vào trình duyệt đang xem; không có khi chưa xem trình duyệt nào. */
  onOpenHere?: (account: Account) => void
  /** Tài khoản đã ở trong trình duyệt đang xem. */
  isHere?: (accountId: number) => boolean
  /** App mở hộp sửa một tài khoản. */
  onEditAccount: (account: Account) => void
  /** Xóa (chuyển vào Thùng rác, không hỏi lại); App hiện thanh "Hoàn tác". */
  onTrashAccounts: (accounts: Account[]) => Promise<void>
  /** "Thêm tài khoản": mở hộp thêm, chọn sẵn loại nếu bộ lọc đang chỉ một loại (null = loại đầu). */
  onAddAccount: (typeId: number | null) => void
  /** Nút "Loại tài khoản": App mở hộp thêm, sửa, xóa, sắp xếp loại. */
  onManageTypes: () => void
  /** Dữ liệu đã đổi (sửa/xóa hàng loạt): App tải lại danh sách. */
  onDataChanged: () => void | Promise<void>
  onClose: () => void
  /** false khi không dùng mã PIN: xuất tài khoản chỉ hỏi xác nhận. */
  pinEnabled?: boolean
}

type Pending = { kind: 'bulk'; ids: number[] } | null

/**
 * Màn quản lý tài khoản: mọi tài khoản trong một bảng, lọc theo trạng thái và loại, sắp xếp, chọn
 * nhiều, sửa/xóa hàng loạt. Nhớ trạng thái làm việc (chữ tìm, chip, sắp xếp, vị trí cuộn; dòng đang
 * chọn chỉ khi app đang chạy).
 */
export function AccountsScreen({
  types,
  accounts,
  initialTypeId,
  proxies,
  initialProxyId = null,
  initialSearch = null,
  onOpenProxy,
  onHistory,
  statusFor,
  memoryFor,
  onOpenAccount,
  onOpenHere,
  isHere,
  onEditAccount,
  onTrashAccounts,
  onAddAccount,
  onManageTypes,
  onDataChanged,
  onClose,
  pinEnabled = true,
}: AccountsScreenProps) {
  const { t } = useTranslation()
  const view = useAccountsView({
    types,
    proxies,
    initialTypeId,
    initialProxyId,
    initialSearch,
  })
  const { selection, setSelection, setRecentIds } = view
  const [columns, setColumnsRaw] = useState<AccountColumnKey[]>(() =>
    withFixedColumn(DEFAULT_ACCOUNT_COLUMNS),
  )
  // Cột ID luôn hiện và đứng đầu, kể cả với lựa chọn cột đã lưu từ bản cũ.
  const setColumns = (keys: readonly AccountColumnKey[]): void =>
    setColumnsRaw(withFixedColumn(keys))
  const [widths, setWidths] = useState<ColumnWidths>(() => loadColumnWidths(window.localStorage))
  const [menu, setMenu] = useState<AccountsMenu>(null)
  const [pending, setPending] = useState<Pending>(null)
  const { cookieCounts, loadCookies } = useCookieCounts(types, accounts)
  const muse = useMuseUsage(accounts.map((a) => a.id).join(','))
  /** Hộp nhập tài khoản đang mở. */
  const [importOpen, setImportOpen] = useState(false)
  /** Hộp xuất: ID theo thứ tự bảng; 'selected' = hàng đang chọn, 'shown' = mọi hàng đang hiện. */
  const [exportFor, setExportFor] = useState<{
    ids: number[]
    scope: 'selected' | 'shown'
  } | null>(null)
  /** Hộp Cookie đầy đủ mở từ cột Cookie. */
  const [cookieFor, setCookieFor] = useState<Account | null>(null)
  const { notice, showNotice } = useNotice(3000)
  const exportCookies = (
    account: Account,
    ...[target, format]: Parameters<OnCookieExport>
  ): void => {
    void (
      target === 'copy'
        ? window.api.copyCookies(account.id, format)
        : window.api.saveAccountCookiesFile(account.id, format)
    )
      .then((count) => {
        // null = đã hủy hộp lưu file.
        if (count !== null)
          showNotice(
            'success',
            t(target === 'copy' ? 'accounts.copied' : 'accounts.savedCookies', { count }),
          )
      })
      .catch(() =>
        showNotice('error', t(target === 'copy' ? 'accounts.copyFailed' : 'cookies.exportFailed')),
      )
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
    if (menu === null) return
    const close = (event: Event): void => {
      if (!(event.target as Element | null)?.closest?.('.accounts-popover')) setMenu(null)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [menu])

  const typeNames = useMemo(() => new Map(types.map((type) => [type.id, type.name])), [types])
  const typeById = useMemo(() => new Map(types.map((type) => [type.id, type])), [types])
  const proxyById = useMemo(() => new Map(proxies.map((p) => [p.id, p])), [proxies])
  const museTypeIds = useMemo(
    () => new Set(types.filter((type) => isMuseUrl(type.homeUrl)).map((type) => type.id)),
    [types],
  )
  const isMuse = useCallback(
    (account: Account): boolean => museTypeIds.has(account.typeId),
    [museTypeIds],
  )
  /** Không có tài khoản Muse nào thì ba cột Muse không hiện (vẫn giữ trong lựa chọn cột). */
  const hasMuse = accounts.some(isMuse)
  const shownColumns = useMemo(
    () => (hasMuse ? columns : columns.filter((key) => !MUSE_COLUMN_KEYS.includes(key))),
    [columns, hasMuse],
  )
  const ctx: RowContext = useMemo(
    () => ({
      statusFor,
      memoryFor,
      cookiesFor: (id: number) => cookieCounts[id] ?? null,
      museFor: (id: number) => muse[id],
      typeNameFor: (typeId: number) => typeNames.get(typeId) ?? '',
      typeFor: (typeId: number) => typeById.get(typeId),
      typeOrderFor: (typeId: number) => typeById.get(typeId)?.sortOrder ?? 0,
      proxyFor: (proxyId: number) => proxyById.get(proxyId),
      appliesTo: (account: Account, key: AccountColumnKey) => columnAppliesTo(key, isMuse(account)),
    }),
    [statusFor, memoryFor, cookieCounts, muse, isMuse, typeNames, typeById, proxyById],
  )
  const rows = useMemo(() => {
    const known = accounts.filter((a) => typeNames.has(a.typeId))
    const proxy = { flags: view.proxyFlags, ids: view.proxyIds }
    const shown = filterAccounts(
      known,
      view.text,
      view.statuses,
      ctx,
      view.typeIds,
      proxy,
      view.has,
    )
    const recent = view.recentIds === null ? shown : shown.filter((a) => view.recentIds!.has(a.id))
    return sortAccounts(recent, view.sort, ctx)
  }, [
    accounts,
    typeNames,
    view.text,
    view.statuses,
    ctx,
    view.typeIds,
    view.proxyFlags,
    view.proxyIds,
    view.has,
    view.sort,
    view.recentIds,
  ])
  const rowIds = useMemo(() => rows.map((a) => a.id), [rows])
  // Chỉ tính hàng đang hiện: tài khoản bị bộ lọc ẩn không bị sửa hay xóa theo.
  const pickedIds = rowIds.filter((id) => selection.ids.has(id))
  const pickedCount = pickedIds.length
  const trash = (list: Account[]): void => {
    const gone = new Set(list.map((a) => a.id))
    setSelection((prev) => ({ ...prev, ids: new Set([...prev.ids].filter((id) => !gone.has(id))) }))
    void onTrashAccounts(list)
  }
  const turnOn = (list: Account[]): void => {
    for (const a of list) void window.api.openTabInBackground(a.id)
  }
  const closeTabs = (list: Account[]): void => {
    for (const a of list) void window.api.closeTab(a.id)
  }
  const edit = (list: Account[]): void => {
    if (list.length === 1) onEditAccount(list[0]!)
    else setPending({ kind: 'bulk', ids: list.map((a) => a.id) })
  }
  const setAlwaysOn = (list: Account[], alwaysOn: boolean): void => {
    void window.api
      .updateAccounts(
        list.map((a) => a.id),
        { alwaysOn },
      )
      .then(onDataChanged)
      .catch(() => showNotice('error', t('accounts.bulk.failed')))
  }

  /** Cho / không cho AI sử dụng. Lỗi giữa chừng vẫn tải lại để ô tick đúng với dữ liệu đã lưu. */
  const setMcp = (list: Account[], enabled: boolean): void => {
    void Promise.allSettled(list.map((a) => window.api.setAccountMcp(a.id, enabled))).then(
      (results) => {
        if (results.some((r) => r.status === 'rejected'))
          showNotice('error', t('accounts.mcpFailed'))
        return onDataChanged()
      },
    )
  }

  // Esc: đóng bảng lọc/cột, rồi bỏ chọn, rồi mới đóng màn (ô đang sửa và menu tự xử lý trước).
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      // Hộp nhập và hộp Cookie tự xử lý Esc của chúng; hộp do App mở (Thêm, Sửa, Xóa) cũng vậy.
      if (
        document.querySelector('dialog[open]') !== null ||
        event.key !== 'Escape' ||
        pending !== null ||
        importOpen ||
        cookieFor !== null ||
        exportFor !== null
      )
        return
      if (menu !== null) setMenu(null)
      else if (pickedCount > 0) setSelection(EMPTY_SELECTION)
      else onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [menu, pending, pickedCount, onClose, importOpen, cookieFor, exportFor, setSelection])

  const saveColumns = (keys: AccountColumnKey[]): void => {
    setColumns(keys)
    void window.api
      .setAccountColumns(keys)
      .then(setColumns)
      .catch(() => undefined)
  }

  const picked = rows.filter((a) => selection.ids.has(a.id))
  /** Xuất: hàng đang chọn (đang hiện); chưa chọn hàng nào thì mọi hàng đang hiện (chủ dự án chọn 2A). */
  const openExport = (): void =>
    setExportFor(
      pickedIds.length > 0
        ? { ids: pickedIds, scope: 'selected' }
        : { ids: rowIds, scope: 'shown' },
    )
  /** Menu chuột phải: các hàng của menu, theo thứ tự đang hiện trên bảng. */
  const exportAccounts = (list: Account[]): void => {
    const wanted = new Set(list.map((a) => a.id))
    setExportFor({ ids: rowIds.filter((id) => wanted.has(id)), scope: 'selected' })
  }
  const exportSaved = (result: {
    count: number
    droppedCookies: number
    skippedCookieRows: number
  }): void => {
    setExportFor(null)
    const parts = [t('accountExport.saved', { count: result.count })]
    if (result.droppedCookies > 0)
      parts.push(t('accountExport.droppedCookies', { count: result.droppedCookies }))
    if (result.skippedCookieRows > 0)
      parts.push(t('accountExport.skippedCookieRows', { count: result.skippedCookieRows }))
    showNotice('success', parts.join(' '))
  }
  /** Đóng hộp nhập: tài khoản vừa nhập có cookie mới, đếm lại để cột Cookie có số. */
  const closeImport = (): void => {
    setImportOpen(false)
    loadCookies(types.map((type) => type.id))
  }

  if (types.length === 0)
    return (
      <section className="accounts-screen" aria-label={t('accounts.title')}>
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
          <button type="button" className="btn" onClick={onManageTypes}>
            {t('accountTypes.title')}
          </button>
        </div>
      </section>
    )

  return (
    <section className="accounts-screen" aria-label={t('accounts.title')}>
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

      <AccountsToolbar
        view={view}
        types={types}
        proxies={proxies}
        menu={menu}
        onMenu={setMenu}
        columns={columns}
        onColumns={saveColumns}
        onReloadCookies={() => loadCookies(types.map((type) => type.id))}
        onManageTypes={onManageTypes}
        onImport={() => setImportOpen(true)}
        onExport={openExport}
        canExport={rows.length > 0}
        onAddAccount={onAddAccount}
      />
      <AccountsFilterChips view={view} types={types} />
      <AccountsTable
        accounts={rows}
        columns={shownColumns}
        sort={view.sort}
        onSort={(key) => view.setSort((prev) => nextSort(prev, key))}
        selection={selection}
        onSelection={setSelection}
        types={types}
        proxies={proxies}
        ctx={ctx}
        initialScrollTop={view.initialScrollTop}
        revealId={initialSearch?.ids[0] ?? null}
        onScrollChange={view.onScrollChange}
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
        onToggleAlwaysOn={(a) => {
          void window.api
            .setAccountLifecycle(a.id, { alwaysOn: !a.alwaysOn })
            .then(onDataChanged)
            .catch(() => undefined)
        }}
        onToggleMcp={(a) => setMcp([a], !a.mcpEnabled)}
        onDelete={trash}
        menuItems={(list) =>
          accountMenuItems(t, list, (id) => statusFor(id) !== null, {
            onOpen: onOpenAccount,
            onOpenHere: list[0] && isHere?.(list[0].id) ? undefined : onOpenHere,
            onTurnOn: turnOn,
            onEdit: edit,
            onCloseTab: closeTabs,
            onSetAlwaysOn: setAlwaysOn,
            onSetMcp: setMcp,
            onReadMuse: (picked) => void window.api.readMuseUsage(picked.map((a) => a.id)),
            isMuse,
            onDelete: trash,
            onOpenProxy,
            onHistory,
            onExport: exportAccounts,
          })
        }
        onSaveCell={async (account, key, value) => {
          await saveAccountCell(account, key, value)
          await onDataChanged()
        }}
        empty={
          accounts.length === 0
            ? { title: t('accounts.noAccounts'), hint: t('accounts.noAccountsHint') }
            : { title: t('accounts.noRows') }
        }
        onExportCookies={exportCookies}
        onOpenCookies={setCookieFor}
      />

      <FloatingNotice notice={notice} />

      <TableStatusBar
        total={t('accounts.rowCount', { count: rows.length })}
        selected={pickedIds.length}
        onSelectAll={
          rows.length > 0
            ? () => setSelection({ ...EMPTY_SELECTION, ids: new Set(rowIds) })
            : undefined
        }
        onClear={() => setSelection(EMPTY_SELECTION)}
      >
        {/* Chỉ hiện nút có việc để làm (rà soát giao diện đợt 3, mục 12). */}
        {picked.some((a) => statusFor(a.id) === null) && (
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => turnOn(picked.filter((a) => statusFor(a.id) === null))}
          >
            {t('accounts.openTabs')}
          </button>
        )}
        {picked.some((a) => statusFor(a.id) !== null) && (
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => closeTabs(picked.filter((a) => statusFor(a.id) !== null))}
          >
            {t('accounts.closeTabs')}
          </button>
        )}
        <button type="button" className="btn btn-sm" onClick={() => edit(picked)}>
          {t('common.edit')}
        </button>
        <button type="button" className="btn btn-sm btn-danger" onClick={() => trash(picked)}>
          {t('common.delete')}
        </button>
      </TableStatusBar>

      {importOpen && (
        <AccountImportDialog
          types={types}
          onClose={closeImport}
          onOpenAccount={(id) => {
            closeImport()
            setRecentIds((prev) => (prev !== null && !prev.has(id) ? null : prev))
            setSelection({ ...EMPTY_SELECTION, ids: new Set([id]), anchor: id, cursor: id })
          }}
          onViewImported={(ids) => {
            closeImport()
            view.showImported(ids)
          }}
        />
      )}
      {exportFor && (
        <AccountExportDialog
          ids={exportFor.ids}
          scope={exportFor.scope}
          pinEnabled={pinEnabled}
          onClose={() => setExportFor(null)}
          onSaved={exportSaved}
        />
      )}
      {cookieFor && (
        <CookieDialog
          accountId={cookieFor.id}
          accountName={accountDisplayName(cookieFor)}
          pageUrl=""
          pages={[]}
          activePageId={0}
          onClose={() => {
            const typeId = cookieFor.typeId
            setCookieFor(null)
            loadCookies([typeId])
          }}
          onReloadTab={
            ['active', 'running', 'sleeping'].includes(statusFor(cookieFor.id) ?? '')
              ? () => void window.api.reload(cookieFor.id)
              : undefined
          }
        />
      )}
      {pending?.kind === 'bulk' && (
        <BulkEditDialog
          count={pending.ids.length}
          types={types}
          proxies={proxies}
          currentTypeId={commonTypeId(accounts, pending.ids)}
          onSubmit={async (patch: BulkAccountPatch) => {
            const n = await window.api.updateAccounts(pending.ids, patch)
            void onDataChanged()
            return n
          }}
          onClose={() => setPending(null)}
        />
      )}
    </section>
  )
}
