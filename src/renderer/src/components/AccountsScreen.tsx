import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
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
import { isMuseUrl } from '../../../shared/muse'
import { useMuseUsage } from '../hooks/useMuseUsage'
import type { YesNo } from '../account-import-filter'
import {
  EMPTY_HAS_FILTER,
  HAS_FIELDS,
  filterAccounts,
  nextSort,
  sortAccounts,
  toggleHas,
  type HasField,
  type HasFilter,
  type ProxyFlag,
  type RowContext,
  type SortState,
  type StatusFilter,
  commonTypeId,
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
import { accountMenuItems } from '../account-menu'
import { saveAccountCell } from '../account-cells'
import { EMPTY_SELECTION, type RowSelection } from '../row-selection'
import { accountDisplayName } from '../../../shared/account-name'
import { AccountImportDialog } from './AccountImportDialog'
import { AccountExportDialog } from './AccountExportDialog'
import { AccountsTable } from './AccountsTable'
import type { OnCookieExport } from '../cookie-export'
import { CookieDialog } from './CookieDialog'
import { TableStatusBar } from './TableStatusBar'
import { BulkEditDialog } from './BulkEditDialog'
import { ColumnPicker, withFixedColumn } from './ColumnPicker'
import { FilterPanel } from './FilterPanel'
import { TypeIcon } from './TypeIcon'
import { ProxyFilterSearch } from './ProxyFilterSearch'
import { ProxyDot } from './ProxyDot'
import { ChevronDownIcon, CloseIcon, FilterIcon, ReloadIcon } from './icons'
import { MenuList } from './MenuList'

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

const STATUS_FILTERS: StatusFilter[] = ['open', 'sleeping', 'alwaysOn']
const STATUS_LABEL: Record<StatusFilter, string> = {
  open: 'sidebar.filterOpen',
  sleeping: 'sidebar.filterSleeping',
  alwaysOn: 'sidebar.filterAlwaysOn',
}
const PROXY_FLAGS: ProxyFlag[] = ['with', 'without', 'bad']
const PROXY_FLAG_LABEL: Record<ProxyFlag, string> = {
  with: 'proxies.flagWith',
  without: 'proxies.flagWithout',
  bad: 'proxies.flagBad',
}
/** Ba nhóm Có / Không có: chữ của chip nói rõ nhóm vì chip còn hiện ở hàng dưới ô tìm. */
const YES_NO: YesNo[] = ['yes', 'no']
const HAS_LABEL: Record<HasField, Record<YesNo, string>> = {
  cookies: { yes: 'filters.has.cookiesYes', no: 'filters.has.cookiesNo' },
  username: { yes: 'filters.has.usernameYes', no: 'filters.has.usernameNo' },
  notes: { yes: 'filters.has.notesYes', no: 'filters.has.notesNo' },
}

type Pending = { kind: 'bulk'; ids: number[] } | null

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
  const [saved] = useState(() => loadAccountsView(window.localStorage))
  const [columns, setColumnsRaw] = useState<AccountColumnKey[]>(() =>
    withFixedColumn(DEFAULT_ACCOUNT_COLUMNS),
  )
  // Cột ID luôn hiện và đứng đầu, kể cả với lựa chọn cột đã lưu từ bản cũ.
  const setColumns = (keys: readonly AccountColumnKey[]): void =>
    setColumnsRaw(withFixedColumn(keys))
  const [widths, setWidths] = useState<ColumnWidths>(() => loadColumnWidths(window.localStorage))
  // Mở từ màn Quản lý proxy: chỉ lọc theo proxy đó để thấy đủ tài khoản đang dùng nó.
  const fromProxy = initialProxyId !== null
  // Hai lối vào này phải thấy đủ tài khoản được chỉ tới nên bỏ bộ lọc đã nhớ.
  const fresh = fromProxy || initialSearch !== null
  const [text, setText] = useState(initialSearch?.text ?? (fromProxy ? '' : saved.text))
  const [statuses, setStatuses] = useState<ReadonlySet<StatusFilter>>(
    () => new Set(fresh ? [] : saved.statuses),
  )
  const [typeIds, setTypeIds] = useState<ReadonlySet<number>>(
    () => new Set(initialTypeId !== null ? [initialTypeId] : fresh ? [] : saved.typeIds),
  )
  const [proxyFlags, setProxyFlags] = useState<ReadonlySet<ProxyFlag>>(
    () => new Set(fresh ? [] : saved.proxyFlags),
  )
  const [proxyIds, setProxyIds] = useState<ReadonlySet<number>>(
    () => new Set(fromProxy ? [initialProxyId] : fresh ? [] : saved.proxyIds),
  )
  const [has, setHas] = useState<HasFilter>(() =>
    fresh
      ? EMPTY_HAS_FILTER
      : {
          cookies: new Set(saved.has.cookies),
          username: new Set(saved.has.username),
          notes: new Set(saved.has.notes),
        },
  )
  const [sort, setSort] = useState<SortState>(saved.sort)
  const [selection, setSelection] = useState<RowSelection>(() => {
    if (initialSearch)
      return { ids: new Set(initialSearch.ids), anchor: initialSearch.ids[0] ?? null, cursor: null }
    const kept = readSessionSelection()
    return { ids: new Set(kept.ids), anchor: kept.anchor, cursor: null }
  })
  const [menu, setMenu] = useState<'filter' | 'columns' | 'io' | null>(null)
  const [pending, setPending] = useState<Pending>(null)
  const rootRef = useRef<HTMLElement>(null)
  const [cookieCounts, setCookieCounts] = useState<Record<number, number>>({})
  const muse = useMuseUsage(accounts.map((a) => a.id).join(','))
  /** Hộp nhập tài khoản đang mở. */
  const [importOpen, setImportOpen] = useState(false)
  /** Hộp xuất: ID theo thứ tự bảng; 'selected' = hàng đang chọn, 'shown' = mọi hàng đang hiện. */
  const [exportFor, setExportFor] = useState<{
    ids: number[]
    scope: 'selected' | 'shown'
  } | null>(null)
  /** "Xem tài khoản vừa nhập", bấm một thông báo: chỉ hiện các tài khoản này (không nhớ khi đóng màn). */
  const [recentIds, setRecentIds] = useState<ReadonlySet<number> | null>(() =>
    initialSearch?.only ? new Set(initialSearch.ids) : null,
  )
  /** `recentIds` là từ thông báo, chưa phải vừa nhập ở màn này. */
  const [fromNotice, setFromNotice] = useState(initialSearch?.only === true)
  /** Hộp Cookie đầy đủ mở từ cột Cookie. */
  const [cookieFor, setCookieFor] = useState<Account | null>(null)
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

  // Proxy đã bị xóa không còn tác dụng trong bộ lọc (vẫn nhớ id: danh sách có thể chưa tải xong).
  const activeProxyIds = useMemo(() => {
    const known = new Set(proxies.map((p) => p.id))
    return new Set([...proxyIds].filter((id) => known.has(id)))
  }, [proxyIds, proxies])

  const viewRef = useRef({
    text,
    statuses,
    typeIds: activeTypeIds,
    proxyFlags,
    proxyIds,
    has,
    sort,
  })
  useLayoutEffect(() => {
    viewRef.current = { text, statuses, typeIds: activeTypeIds, proxyFlags, proxyIds, has, sort }
  })
  const persist = useCallback((): void => {
    const v = viewRef.current
    saveAccountsView(window.localStorage, {
      text: v.text,
      statuses: [...v.statuses],
      typeIds: [...v.typeIds],
      proxyFlags: [...v.proxyFlags],
      proxyIds: [...v.proxyIds],
      has: {
        cookies: [...v.has.cookies],
        username: [...v.has.username],
        notes: [...v.has.notes],
      },
      sort: v.sort,
      scrollTop: scrollTop.current,
    })
  }, [])

  useEffect(persist, [text, statuses, typeIds, proxyFlags, proxyIds, has, sort, persist])
  useEffect(
    () => writeSessionSelection({ ids: [...selection.ids], anchor: selection.anchor }),
    [selection],
  )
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
      // Gộp vào số đã có: đếm lại một loại không làm mất số của loại khác.
      .then((parts) =>
        setCookieCounts((prev) => Object.assign({}, prev, ...parts) as Record<number, number>),
      )
      .catch(() => undefined)
  }, [])

  // Thêm tài khoản hoặc loại khi màn đang mở thì đếm lại, để nhóm lọc Cookie có số của tài khoản mới.
  const accountKey = accounts.map((a) => a.id).join(',')
  useEffect(() => {
    if (typeKey !== '') loadCookies(typeKey.split(',').map(Number))
  }, [typeKey, accountKey, loadCookies])

  // Cookie của tài khoản đang mở vừa đổi: main gửi số mới.
  useEffect(
    () =>
      window.api.onCookieCount((id, count) =>
        setCookieCounts((prev) => (prev[id] === count ? prev : { ...prev, [id]: count })),
      ),
    [],
  )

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
    const proxy = { flags: proxyFlags, ids: activeProxyIds }
    const shown = filterAccounts(known, text, statuses, ctx, activeTypeIds, proxy, has)
    const recent = recentIds === null ? shown : shown.filter((a) => recentIds.has(a.id))
    return sortAccounts(recent, sort, ctx)
  }, [
    accounts,
    typeNames,
    text,
    statuses,
    ctx,
    activeTypeIds,
    proxyFlags,
    activeProxyIds,
    has,
    sort,
    recentIds,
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
  }, [menu, pending, pickedCount, onClose, importOpen, cookieFor, exportFor])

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

  const toggleProxyFlag = (f: ProxyFlag): void =>
    setProxyFlags((prev) => {
      const next = new Set(prev)
      if (next.has(f)) next.delete(f)
      else next.add(f)
      return next
    })

  const toggleProxy = (id: number): void =>
    setProxyIds(() => {
      const next = new Set(activeProxyIds)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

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
  const pickedProxies = proxies.filter((p) => activeProxyIds.has(p.id))
  const hasChips =
    statuses.size > 0 ||
    activeTypeIds.size > 0 ||
    proxyFlags.size > 0 ||
    pickedProxies.length > 0 ||
    HAS_FIELDS.some((field) => has[field].size > 0)
  /** Bỏ mọi chip lọc (giữ chữ đang gõ trong ô lọc). */
  const clearChips = (): void => {
    setStatuses(new Set())
    setTypeIds(new Set())
    setProxyFlags(new Set())
    setProxyIds(new Set())
    setHas(EMPTY_HAS_FILTER)
    setRecentIds(null)
  }
  const showChipRow = hasChips || recentIds !== null
  /** Đóng hộp nhập: tài khoản vừa nhập có cookie mới, đếm lại để cột Cookie có số. */
  const closeImport = (): void => {
    setImportOpen(false)
    loadCookies(types.map((type) => type.id))
  }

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
          <button type="button" className="btn" onClick={onManageTypes}>
            {t('accountTypes.title')}
          </button>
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
              onClearAll={hasChips ? clearChips : undefined}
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
                    icon: <TypeIcon type={type} />,
                  })),
                  onToggle: (key) => toggleType(Number(key)),
                },
                {
                  id: 'proxy',
                  label: t('proxies.filterGroup'),
                  options: PROXY_FLAGS.map((f) => ({
                    key: f,
                    label: t(PROXY_FLAG_LABEL[f]),
                    selected: proxyFlags.has(f),
                  })),
                  onToggle: (key) => toggleProxyFlag(key as ProxyFlag),
                  extra:
                    proxies.length > 0 ? (
                      <ProxyFilterSearch
                        proxies={proxies}
                        selected={activeProxyIds}
                        onToggle={toggleProxy}
                      />
                    ) : undefined,
                },
                ...HAS_FIELDS.map((field) => ({
                  id: field,
                  label: t(`filters.has.${field}`),
                  options: YES_NO.map((value) => ({
                    key: value,
                    label: t(HAS_LABEL[field][value]),
                    selected: has[field].has(value),
                  })),
                  onToggle: (key: string) => setHas((prev) => toggleHas(prev, field, key as YesNo)),
                })),
              ]}
            />
          )}
        </div>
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
        <button type="button" className="btn accounts-columns" onClick={onManageTypes}>
          {t('accountTypes.title')}
        </button>
        <div className="accounts-popover accounts-columns io-popover">
          <button
            type="button"
            className="btn"
            aria-haspopup="menu"
            aria-expanded={menu === 'io'}
            onClick={() => setMenu(menu === 'io' ? null : 'io')}
          >
            {t('accounts.importExport')}
            <ChevronDownIcon />
          </button>
          {menu === 'io' && (
            <MenuList
              className="menu io-menu"
              onClose={() => setMenu(null)}
              items={[
                { label: t('accountImport.button'), onSelect: () => setImportOpen(true) },
                {
                  label: t('accountExport.button'),
                  onSelect: openExport,
                  disabled: rows.length === 0,
                },
              ]}
            />
          )}
        </div>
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
                onReset={() => saveColumns(withFixedColumn(DEFAULT_ACCOUNT_COLUMNS))}
              />
            </div>
          )}
        </div>
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => onAddAccount(activeTypeIds.size === 1 ? [...activeTypeIds][0]! : null)}
        >
          {t('accounts.add')}
        </button>
      </div>

      {showChipRow && (
        <div className="filter-chips-row accounts-chips">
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
                <li key={`t${type.id}`} className="chip chip-with-icon">
                  <TypeIcon type={type} />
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
            {[...proxyFlags].map((f) => (
              <li key={`p-${f}`} className="chip">
                {t(PROXY_FLAG_LABEL[f])}
                <button
                  type="button"
                  className="chip-remove"
                  aria-label={t('sidebar.removeFilter', { name: t(PROXY_FLAG_LABEL[f]) })}
                  title={t('sidebar.removeFilter', { name: t(PROXY_FLAG_LABEL[f]) })}
                  onClick={() => toggleProxyFlag(f)}
                >
                  <CloseIcon />
                </button>
              </li>
            ))}
            {HAS_FIELDS.flatMap((field) =>
              YES_NO.filter((value) => has[field].has(value)).map((value) => {
                const name = t(HAS_LABEL[field][value])
                return (
                  <li key={`h-${field}-${value}`} className="chip">
                    {name}
                    <button
                      type="button"
                      className="chip-remove"
                      aria-label={t('sidebar.removeFilter', { name })}
                      title={t('sidebar.removeFilter', { name })}
                      onClick={() => setHas((prev) => toggleHas(prev, field, value))}
                    >
                      <CloseIcon />
                    </button>
                  </li>
                )
              }),
            )}
            {recentIds !== null && (
              <li className="chip">
                {t(fromNotice ? 'accounts.noticeFilter' : 'accounts.recentFilter', {
                  count: recentIds.size,
                })}
                <button
                  type="button"
                  className="chip-remove"
                  aria-label={t('accounts.recentFilterClear')}
                  title={t('accounts.recentFilterClear')}
                  onClick={() => setRecentIds(null)}
                >
                  <CloseIcon />
                </button>
              </li>
            )}
            {pickedProxies.length > 0 && (
              <li className="chip">
                {t('proxies.chip')}{' '}
                {pickedProxies.map((p, i) => (
                  <span key={p.id} className="proxy-chip-name">
                    <ProxyDot status={p.status} />
                    {i < pickedProxies.length - 1 ? `${p.name},` : p.name}
                  </span>
                ))}
                <button
                  type="button"
                  className="chip-remove"
                  aria-label={t('proxies.removeChip')}
                  title={t('proxies.removeChip')}
                  onClick={() => setProxyIds(new Set())}
                >
                  <CloseIcon />
                </button>
              </li>
            )}
          </ul>
          <button type="button" className="btn btn-ghost btn-sm chips-clear" onClick={clearChips}>
            {t('filters.clearAll')}
          </button>
        </div>
      )}
      <AccountsTable
        accounts={rows}
        columns={shownColumns}
        sort={sort}
        onSort={(key) => setSort((prev) => nextSort(prev, key))}
        selection={selection}
        onSelection={setSelection}
        types={types}
        proxies={proxies}
        ctx={ctx}
        initialScrollTop={saved.scrollTop}
        revealId={initialSearch?.ids[0] ?? null}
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
            onReadMuse: (picked) =>
              void window.api.readMuseUsage(
                picked.map((a) => a.id),
                'quota',
              ),
            onReadMuseChats: (picked) =>
              void window.api.readMuseUsage(
                picked.map((a) => a.id),
                'chats',
              ),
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

      {notice && (
        <p
          className={`notice notice-${notice.kind} accounts-notice`}
          role={notice.kind === 'error' ? 'alert' : 'status'}
        >
          {notice.text}
        </p>
      )}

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
            setFromNotice(false)
            setRecentIds(new Set(ids))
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
