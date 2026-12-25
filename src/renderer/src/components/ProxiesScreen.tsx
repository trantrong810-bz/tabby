import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Account, ProxyServer, TabState } from '../../../shared/types'
import { accountDisplayName } from '../../../shared/account-name'
import { expiryStage } from '../../../shared/alerts'
import { proxyAddress } from '../../../shared/proxies'
import { normalizeText } from '../../../shared/text'
import { Dialog } from './Dialog'
import { ProxyDialog } from './ProxyDialog'
import { ProxyExportDialog } from './ProxyExportDialog'
import { ProxyImportDialog } from './ProxyImportDialog'
import { ProxyDot } from './ProxyDot'
import { CheckIcon, ChevronDownIcon, CloseIcon } from './icons'
import { MenuList } from './MenuList'
import { ProxyRowMenu } from './ProxyRowMenu'
import { CellEditor } from './CellEditor'
import { EmptyState } from './EmptyState'
import { TableStatusBar } from './TableStatusBar'
import { useRowTable } from '../hooks/useRowTable'
import { EMPTY_SELECTION, type RowSelection } from '../row-selection'
import {
  isEditableProxyColumn,
  proxyCellError,
  proxyCellText,
  proxyInputWith,
  type EditableProxyColumn,
} from '../proxy-cells'

export interface ProxiesScreenProps {
  proxies: ProxyServer[]
  accounts: Account[]
  /** Trình duyệt "Trống" đang mở: xóa proxy thì báo cả những cái đang dùng nó. */
  blanks?: readonly TabState[]
  /** Mở từ proxy của một tài khoản: chọn sẵn và cuộn tới dòng này. */
  initialSelectId?: number | null
  /** Bấm số tài khoản: mở Quản lý tài khoản, lọc theo proxy này. */
  onShowAccounts: (proxyId: number) => void
  /** Đã xóa proxy: tài khoản dùng nó chuyển về không proxy, App tải lại danh sách tài khoản. */
  onAccountsChanged: () => void
  onClose: () => void
  /** false khi không dùng mã PIN: xuất file chỉ cần xác nhận. Mặc định true. */
  pinEnabled?: boolean
}

type SortKey =
  | 'id'
  | 'name'
  | 'protocol'
  | 'address'
  | 'username'
  | 'accounts'
  | 'status'
  | 'exitIp'
  | 'latency'
  | 'checkedAt'
  | 'expiresOn'
type Sort = { key: SortKey; dir: 'asc' | 'desc' } | null

const COLUMNS: { key: SortKey; numeric?: boolean }[] = [
  { key: 'id', numeric: true },
  { key: 'name' },
  { key: 'protocol' },
  { key: 'address' },
  { key: 'username' },
  { key: 'accounts', numeric: true },
  { key: 'status' },
  { key: 'expiresOn' },
  { key: 'exitIp' },
  { key: 'latency', numeric: true },
  { key: 'checkedAt' },
]

const STATUS_RANK: Record<ProxyServer['status'], number> = { bad: 0, unknown: 1, ok: 2 }

function sortValue(p: ProxyServer, key: SortKey): string | number | null {
  switch (key) {
    case 'id':
      return p.id
    case 'name':
      return p.name
    case 'protocol':
      return p.protocol
    case 'address':
      return proxyAddress(p)
    case 'username':
      return p.username || null
    case 'accounts':
      return p.accountCount
    case 'status':
      return STATUS_RANK[p.status]
    case 'exitIp':
      return p.exitIp
    case 'latency':
      return p.latencyMs
    case 'checkedAt':
      return p.checkedAt
    case 'expiresOn':
      return p.expiresOn
  }
}

function sortProxies(list: ProxyServer[], sort: Sort): ProxyServer[] {
  if (sort === null) return list
  const sign = sort.dir === 'asc' ? 1 : -1
  return [...list].sort((a, b) => {
    const x = sortValue(a, sort.key)
    const y = sortValue(b, sort.key)
    if (x === null || y === null) return x === y ? a.id - b.id : x === null ? 1 : -1
    const c =
      typeof x === 'number' && typeof y === 'number'
        ? x - y
        : String(x).localeCompare(String(y), undefined, { numeric: true, sensitivity: 'base' })
    return c === 0 ? a.id - b.id : c * sign
  })
}

const PROTOCOL_LABEL: Record<ProxyServer['protocol'], string> = {
  http: 'HTTP',
  https: 'HTTPS',
  socks5: 'SOCKS5',
}

const NO_BLANKS: readonly TabState[] = []

type Modal =
  | { kind: 'add' }
  | { kind: 'edit'; id: number }
  | { kind: 'delete'; ids: number[] }
  | { kind: 'import'; mode: 'paste' | 'file' }
  | { kind: 'export' }
  | null

/**
 * Màn Quản lý proxy (cùng cấp Quản lý tài khoản, mẫu chủ dự án duyệt 2026-12-21): danh sách proxy
 * dùng chung, thêm/sửa/xóa một proxy, dán nhiều dòng, nhập/xuất file, kiểm tra (IP ra ngoài, độ trễ).
 * Proxy chỉ lưu trên máy này, không đồng bộ.
 */
export function ProxiesScreen({
  proxies,
  accounts,
  blanks = NO_BLANKS,
  initialSelectId = null,
  onShowAccounts,
  onAccountsChanged,
  onClose,
  pinEnabled = true,
}: ProxiesScreenProps) {
  const { t, i18n } = useTranslation()
  const [text, setText] = useState('')
  const [sort, setSort] = useState<Sort>(null)
  const [selection, setSelection] = useState<RowSelection>(() =>
    initialSelectId === null
      ? EMPTY_SELECTION
      : { ids: new Set([initialSelectId]), anchor: initialSelectId, cursor: initialSelectId },
  )
  const [checking, setChecking] = useState<ReadonlySet<number>>(() => new Set())
  const [modal, setModal] = useState<Modal>(null)
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(
    () => () => {
      if (noticeTimer.current) clearTimeout(noticeTimer.current)
    },
    [],
  )

  // Menu "Nhập/Xuất" (gom 3 nút để thanh công cụ không xuống dòng ở cửa sổ 900px).
  const [ioMenu, setIoMenu] = useState(false)

  useEffect(() => {
    if (!ioMenu) return
    const close = (event: Event): void => {
      if (!(event.target as Element | null)?.closest?.('.proxies-io')) setIoMenu(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [ioMenu])

  const showNotice = (kind: 'success' | 'error', message: string): void => {
    setNotice({ kind, text: message })
    if (noticeTimer.current) clearTimeout(noticeTimer.current)
    noticeTimer.current = setTimeout(() => setNotice(null), 4000)
  }

  const rows = useMemo(() => {
    const q = normalizeText(text.trim())
    const found =
      q === ''
        ? proxies
        : proxies.filter(
            (p) =>
              `#${p.id}` === q ||
              String(p.id) === q ||
              normalizeText(
                `${p.name} ${proxyAddress(p)} ${p.username} ${p.exitIp ?? ''} ${p.notes}`,
              ).includes(q),
          )
    return sortProxies(found, sort)
  }, [proxies, text, sort])
  const rowIds = rows.map((p) => p.id)
  const pickedIds = rowIds.filter((id) => selection.ids.has(id))
  const pickedCount = pickedIds.length

  // Esc: đóng menu Nhập/Xuất, rồi bỏ chọn, rồi mới đóng màn (ô đang sửa và menu tự xử lý trước).
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || modal !== null) return
      if (ioMenu) setIoMenu(false)
      else if (pickedCount > 0) setSelection(EMPTY_SELECTION)
      else onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [modal, ioMenu, pickedCount, onClose])

  const table = useRowTable<EditableProxyColumn>({
    order: rowIds,
    selection,
    onSelection: setSelection,
    editable: COLUMNS.map((c) => c.key).filter(isEditableProxyColumn),
    doubleClick: 'edit',
    onDelete: (ids) => setModal({ kind: 'delete', ids }),
  })

  // Tới từ một tài khoản: đưa bàn phím và khung cuộn tới đúng dòng.
  const { tableRef } = table
  useEffect(() => {
    if (initialSelectId === null) return
    tableRef.current?.focus({ preventScroll: true })
    // jsdom không có scrollIntoView.
    tableRef.current?.querySelector('tr.selected')?.scrollIntoView?.({ block: 'center' })
  }, [initialSelectId, tableRef])

  const editor = (p: ProxyServer, key: EditableProxyColumn) => (
    <CellEditor
      kind={key === 'protocol' ? 'select' : key === 'expiresOn' ? 'date' : 'text'}
      label={`${t(`proxies.col.${key}`)}: ${p.name}`}
      value={proxyCellText(p, key)}
      draft={table.draft.current}
      onDraft={(value) => {
        table.draft.current = value
      }}
      options={Object.entries(PROTOCOL_LABEL).map(([value, label]) => ({ value, label }))}
      validate={(value) => {
        const problem = proxyCellError(p, key, value)
        return problem === null ? null : t(problem)
      }}
      onSave={async (value) => {
        await window.api.updateProxy(p.id, proxyInputWith(p, key, value))
      }}
      errorText={(err) =>
        /already exists/.test(String(err))
          ? t('proxies.form.duplicate')
          : t('accounts.saveCellFailed')
      }
      onEnd={(step, refocus) => table.endEdit({ id: p.id, key }, step, refocus)}
    />
  )

  const cell = (p: ProxyServer, key: SortKey) => {
    switch (key) {
      case 'id':
        return (
          <>
            {selection.ids.has(p.id) && <CheckIcon />}
            {`#${p.id}`}
          </>
        )
      case 'name':
        return (
          <span className="table-proxy">
            <ProxyDot status={p.status} decorative />
            <span className="table-proxy-name">{p.name}</span>
          </span>
        )
      case 'protocol':
        return PROTOCOL_LABEL[p.protocol]
      case 'address':
        return proxyAddress(p)
      case 'username':
        return p.username || <span className="table-muted">{t('proxies.noUser')}</span>
      case 'accounts':
        return p.accountCount > 0 ? (
          <button
            type="button"
            className="link-button"
            title={t('proxies.showAccounts', { name: p.name })}
            onClick={() => onShowAccounts(p.id)}
          >
            {p.accountCount}
          </button>
        ) : (
          <span className="table-muted">0</span>
        )
      case 'status':
        return status(p)
      case 'exitIp':
        return p.exitIp ?? ''
      case 'latency':
        return p.latencyMs === null ? '' : t('proxies.ms', { ms: p.latencyMs })
      case 'checkedAt':
        return time(p.checkedAt)
      case 'expiresOn':
        return expiry(p.expiresOn)
    }
  }

  const check = (ids: number[]): void => {
    if (ids.length === 0) return
    setChecking((prev) => new Set([...prev, ...ids]))
    void window.api
      .checkProxies(ids)
      .then((list) => {
        const done = list.filter((p) => ids.includes(p.id))
        const bad = done.filter((p) => p.status === 'bad').length
        if (bad > 0)
          showNotice('error', t('proxies.checkSomeBad', { count: bad, total: done.length }))
        else showNotice('success', t('proxies.checkAllOk', { count: done.length }))
      })
      .catch(() => showNotice('error', t('proxies.checkError')))
      .finally(() => setChecking((prev) => new Set([...prev].filter((id) => !ids.includes(id)))))
  }

  const toggleSort = (key: SortKey): void =>
    setSort((prev) =>
      prev?.key !== key ? { key, dir: 'asc' } : prev.dir === 'asc' ? { key, dir: 'desc' } : null,
    )

  const time = (iso: string | null): string => {
    if (iso === null) return ''
    const d = new Date(iso)
    const today = new Date().toDateString() === d.toDateString()
    return d.toLocaleString(i18n.language, {
      ...(today ? {} : { day: '2-digit', month: '2-digit' }),
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  /** Cam khi còn từ 3 ngày trở xuống, đỏ khi đã hết hạn (cùng mức với cảnh báo ở chuông). */
  const expiry = (date: string | null) => {
    if (date === null) return ''
    const stage = expiryStage(date, new Date())
    const text = new Date(`${date}T00:00:00`).toLocaleDateString(i18n.language, {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    })
    if (stage === 0) return text
    return <span className={stage === 3 ? 'proxy-expired' : 'proxy-expiring'}>{text}</span>
  }

  const status = (p: ProxyServer) => {
    if (checking.has(p.id))
      return <span className="proxy-status status-unknown">{t('proxies.checking')}</span>
    if (p.status === 'ok')
      return (
        <span className="proxy-status status-ok">
          <span className="table-status-dot" aria-hidden="true" />
          {t('proxies.statusOk')}
        </span>
      )
    if (p.status === 'bad')
      return (
        <span className="proxy-status status-bad">
          <span className="table-status-dot" aria-hidden="true" />
          {t('proxies.statusBad')}
        </span>
      )
    return <span className="proxy-status status-unknown">{t('proxies.statusUnknown')}</span>
  }

  const editing = modal?.kind === 'edit' ? proxies.find((p) => p.id === modal.id) : undefined
  const deleting = modal?.kind === 'delete' ? proxies.filter((p) => modal.ids.includes(p.id)) : []
  const deletingUsers =
    modal?.kind === 'delete'
      ? accounts.filter((a) => a.proxyId !== null && modal.ids.includes(a.proxyId))
      : []
  const deletingBlanks =
    modal?.kind === 'delete'
      ? blanks.filter((b) => b.blank?.proxyId != null && modal.ids.includes(b.blank.proxyId))
      : []

  return (
    <section className="accounts-screen proxies-screen" aria-label={t('proxies.title')}>
      <header className="accounts-header">
        <h1 className="accounts-title">{t('proxies.title')}</h1>
        <button
          type="button"
          className="btn btn-icon"
          aria-label={t('proxies.close')}
          title={t('proxies.close')}
          onClick={onClose}
        >
          <CloseIcon />
        </button>
      </header>

      <div className="accounts-toolbar">
        <input
          className="input accounts-filter"
          type="search"
          aria-label={t('proxies.filter')}
          placeholder={t('proxies.filterPlaceholder')}
          value={text}
          spellCheck={false}
          autoComplete="off"
          onChange={(e) => setText(e.target.value)}
        />
        <div className="proxies-toolbar-spacer" />
        <button
          type="button"
          className="btn"
          disabled={proxies.length === 0}
          onClick={() => check(proxies.map((p) => p.id))}
        >
          {t('proxies.checkAll')}
        </button>
        <div className="accounts-popover io-popover">
          <button
            type="button"
            className="btn"
            aria-haspopup="menu"
            aria-expanded={ioMenu}
            onClick={() => setIoMenu((open) => !open)}
          >
            {t('proxies.importExport')}
            <ChevronDownIcon />
          </button>
          {ioMenu && (
            <MenuList
              className="menu io-menu"
              onClose={() => setIoMenu(false)}
              items={[
                {
                  label: t('proxies.paste'),
                  onSelect: () => setModal({ kind: 'import', mode: 'paste' }),
                },
                {
                  label: t('proxies.importFile'),
                  onSelect: () => setModal({ kind: 'import', mode: 'file' }),
                },
                { label: t('proxies.exportFile'), onSelect: () => setModal({ kind: 'export' }) },
              ]}
            />
          )}
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setModal({ kind: 'add' })}>
          {t('proxies.add')}
        </button>
      </div>

      <div
        className="accounts-table-scroll"
        onClick={(event) => {
          if (event.target === event.currentTarget) setSelection(EMPTY_SELECTION)
        }}
      >
        <table
          {...table.tableProps}
          className="table accounts-table proxies-table"
          aria-label={t('proxies.title')}
        >
          <thead>
            <tr>
              {COLUMNS.map(({ key, numeric }) => (
                <th
                  key={key}
                  scope="col"
                  className={`col-head${numeric ? ' num' : ''}${key === 'id' ? ' col-id' : ''}`}
                  aria-sort={
                    sort?.key === key ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'
                  }
                  onClick={() => toggleSort(key)}
                >
                  <button type="button" className="table-sort">
                    {t(`proxies.col.${key}`)}
                    {sort?.key === key && (
                      <span aria-hidden="true">{sort.dir === 'asc' ? ' ↑' : ' ↓'}</span>
                    )}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => {
              const editingKey = table.editing?.id === p.id ? table.editing.key : null
              return (
                <tr key={p.id} {...table.rowProps(p.id)}>
                  {COLUMNS.map(({ key, numeric }) => {
                    const edit = isEditableProxyColumn(key)
                    const open = edit && editingKey === key
                    const names = [
                      numeric && 'num',
                      key === 'id' && 'col-id',
                      key === 'address' && 'proxy-address',
                      edit && 'editable',
                      open && 'editing',
                    ]
                    return (
                      <td
                        key={key}
                        data-col={key}
                        className={names.filter(Boolean).join(' ') || undefined}
                        title={key === 'name' && !open ? p.notes || p.name : undefined}
                      >
                        {open ? editor(p, key) : cell(p, key)}
                      </td>
                    )
                  })}
                </tr>
              )
            })}
          </tbody>
        </table>
        {rows.length === 0 && (
          <EmptyState title={proxies.length === 0 ? t('proxies.empty') : t('proxies.noMatch')} />
        )}
        {table.menuAt && (
          <ProxyRowMenu
            at={table.menuAt}
            picked={rows.filter((p) => selection.ids.has(p.id))}
            checking={checking}
            onClose={table.closeMenu}
            onCheck={check}
            onShowAccounts={onShowAccounts}
            onEdit={(id) => setModal({ kind: 'edit', id })}
            onDelete={(ids) => setModal({ kind: 'delete', ids })}
          />
        )}
      </div>

      {notice && (
        <p
          className={`notice notice-${notice.kind} accounts-notice`}
          role={notice.kind === 'error' ? 'alert' : 'status'}
        >
          {notice.text}
        </p>
      )}

      <TableStatusBar
        total={t('proxies.rowCount', { count: rows.length })}
        selected={pickedIds.length}
        onSelectAll={
          rows.length > 0
            ? () => setSelection({ ...EMPTY_SELECTION, ids: new Set(rowIds) })
            : undefined
        }
        onClear={() => setSelection(EMPTY_SELECTION)}
      >
        <button type="button" className="btn btn-sm" onClick={() => check(pickedIds)}>
          {t('proxies.check')}
        </button>
        <button
          type="button"
          className="btn btn-sm btn-danger"
          onClick={() => setModal({ kind: 'delete', ids: pickedIds })}
        >
          {t('common.delete')}
        </button>
      </TableStatusBar>

      {(modal?.kind === 'add' || editing) && (
        <ProxyDialog
          key={editing?.id ?? 'add'}
          proxy={editing}
          onClose={() => setModal(null)}
          onSaved={(saved) => {
            setModal(null)
            showNotice(
              'success',
              editing
                ? t('proxies.saved', { name: saved.name })
                : t('proxies.added', { name: saved.name }),
            )
          }}
        />
      )}

      {modal?.kind === 'delete' && deleting.length > 0 && (
        <DeleteProxiesDialog
          proxies={deleting}
          users={deletingUsers}
          blanks={deletingBlanks}
          onCancel={() => setModal(null)}
          onConfirm={async () => {
            const ids = deleting.map((p) => p.id)
            await window.api.removeProxies(ids)
            onAccountsChanged()
            setSelection(EMPTY_SELECTION)
            setModal(null)
          }}
        />
      )}

      {modal?.kind === 'import' && (
        <ProxyImportDialog proxies={proxies} mode={modal.mode} onClose={() => setModal(null)} />
      )}

      {modal?.kind === 'export' && (
        <ProxyExportDialog
          pinEnabled={pinEnabled}
          onClose={() => setModal(null)}
          onSaved={(count) => {
            setModal(null)
            showNotice('success', t('proxies.export.saved', { count }))
          }}
        />
      )}
    </section>
  )
}

interface DeleteProxiesDialogProps {
  proxies: ProxyServer[]
  users: Account[]
  blanks: TabState[]
  onConfirm: () => Promise<void>
  onCancel: () => void
}

/**
 * Xóa proxy: nếu có tài khoản đang dùng thì liệt kê (mỗi tài khoản một dòng, đoạn riêng, không
 * khoảng trống trên dưới; chủ dự án chốt 2026-12-21), các tài khoản đó chuyển về "Không dùng proxy".
 */
function DeleteProxiesDialog({
  proxies,
  users,
  blanks,
  onConfirm,
  onCancel,
}: DeleteProxiesDialogProps) {
  const { t } = useTranslation()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const single = proxies.length === 1 ? proxies[0]! : null

  const confirm = async (): Promise<void> => {
    setBusy(true)
    setFailed(false)
    try {
      await onConfirm()
    } catch {
      setFailed(true)
      setBusy(false)
    }
  }

  return (
    <Dialog
      title={
        single
          ? t('proxies.delete.titleOne', { name: single.name })
          : t('proxies.delete.titleMany', { count: proxies.length })
      }
      onClose={onCancel}
      footer={
        <>
          <button type="button" className="btn" onClick={onCancel}>
            {t('common.cancel')}
          </button>
          <button
            type="button"
            className="btn btn-danger"
            disabled={busy}
            aria-busy={busy || undefined}
            onClick={() => void confirm()}
          >
            {t('common.delete')}
          </button>
        </>
      }
    >
      <div className="proxy-delete-body">
        {users.length > 0 ? (
          <>
            <p>
              {single
                ? t('proxies.delete.usedOne', { count: users.length })
                : t('proxies.delete.usedMany', { count: users.length })}
            </p>
            <ul className="proxy-account-list">
              {users.map((a) => (
                <li key={a.id}>{accountDisplayName(a)}</li>
              ))}
            </ul>
          </>
        ) : (
          <p>{single ? t('proxies.delete.unusedOne') : t('proxies.delete.unusedMany')}</p>
        )}
        {blanks.length > 0 && (
          <>
            <p>{t('proxies.delete.usedBlanks', { count: blanks.length })}</p>
            <ul className="proxy-account-list">
              {blanks.map((b) => (
                <li key={b.id}>{t('proxies.delete.blank', { slot: b.slot })}</li>
              ))}
            </ul>
          </>
        )}
        {users.length + blanks.length > 0 && <p>{t('proxies.delete.after')}</p>}
      </div>
      {failed && (
        <p className="field-error" role="alert">
          {t('form.errorGeneric')}
        </p>
      )}
    </Dialog>
  )
}
