import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Account, ProxyServer } from '../../../shared/types'
import { accountDisplayName } from '../../../shared/account-name'
import { proxyAddress } from '../../../shared/proxies'
import { normalizeText } from '../../../shared/text'
import { Dialog } from './Dialog'
import { ProxyDialog } from './ProxyDialog'
import { ProxyExportDialog } from './ProxyExportDialog'
import { ProxyImportDialog } from './ProxyImportDialog'
import { ChevronDownIcon, CloseIcon } from './icons'

export interface ProxiesScreenProps {
  proxies: ProxyServer[]
  accounts: Account[]
  /** Mở từ tên proxy ở bảng tài khoản: mở sẵn hộp sửa proxy này. */
  initialEditId?: number | null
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
type Sort = { key: SortKey; dir: 'asc' | 'desc' } | null

const COLUMNS: { key: SortKey; numeric?: boolean }[] = [
  { key: 'id', numeric: true },
  { key: 'name' },
  { key: 'protocol' },
  { key: 'address' },
  { key: 'username' },
  { key: 'accounts', numeric: true },
  { key: 'status' },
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
  initialEditId = null,
  onShowAccounts,
  onAccountsChanged,
  onClose,
  pinEnabled = true,
}: ProxiesScreenProps) {
  const { t, i18n } = useTranslation()
  const [text, setText] = useState('')
  const [sort, setSort] = useState<Sort>(null)
  const [selected, setSelected] = useState<ReadonlySet<number>>(() => new Set())
  const [checking, setChecking] = useState<ReadonlySet<number>>(() => new Set())
  const [modal, setModal] = useState<Modal>(
    initialEditId !== null ? { kind: 'edit', id: initialEditId } : null,
  )
  const [notice, setNotice] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)
  const noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const allRef = useRef<HTMLInputElement>(null)

  useEffect(
    () => () => {
      if (noticeTimer.current) clearTimeout(noticeTimer.current)
    },
    [],
  )

  // Menu "Nhập/Xuất" (gom 3 nút để thanh công cụ không xuống dòng ở cửa sổ 900px).
  const [ioMenu, setIoMenu] = useState(false)

  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || modal !== null) return
      if (ioMenu) setIoMenu(false)
      else onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [modal, ioMenu, onClose])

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
  const pickedIds = rowIds.filter((id) => selected.has(id))
  const allChecked = rowIds.length > 0 && pickedIds.length === rowIds.length

  useEffect(() => {
    if (allRef.current)
      allRef.current.indeterminate = pickedIds.length > 0 && pickedIds.length < rowIds.length
  })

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
        <div className="accounts-popover proxies-io">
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
            <div className="menu menu-list proxies-io-menu" role="menu">
              <button
                type="button"
                role="menuitem"
                className="menu-item"
                onClick={() => {
                  setIoMenu(false)
                  setModal({ kind: 'import', mode: 'paste' })
                }}
              >
                {t('proxies.paste')}
              </button>
              <button
                type="button"
                role="menuitem"
                className="menu-item"
                onClick={() => {
                  setIoMenu(false)
                  setModal({ kind: 'import', mode: 'file' })
                }}
              >
                {t('proxies.importFile')}
              </button>
              <button
                type="button"
                role="menuitem"
                className="menu-item"
                disabled={proxies.length === 0}
                onClick={() => {
                  setIoMenu(false)
                  setModal({ kind: 'export' })
                }}
              >
                {t('proxies.exportFile')}
              </button>
            </div>
          )}
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setModal({ kind: 'add' })}>
          {t('proxies.add')}
        </button>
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
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            onClick={() => setSelected(new Set())}
          >
            {t('selection.clear')}
          </button>
        </div>
      )}

      <div className="accounts-table-scroll">
        <table className="table accounts-table proxies-table">
          <thead>
            <tr>
              <th className="col-select" scope="col">
                <input
                  ref={allRef}
                  type="checkbox"
                  aria-label={t('proxies.selectAll')}
                  checked={allChecked}
                  disabled={rows.length === 0}
                  onChange={() => setSelected(allChecked ? new Set() : new Set(rowIds))}
                />
              </th>
              {COLUMNS.map(({ key, numeric }) => (
                <th
                  key={key}
                  scope="col"
                  className={`col-head${numeric ? ' num' : ''}`}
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
              <th className="col-actions" scope="col">
                {t('accounts.actions')}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((p) => (
              <tr
                key={p.id}
                aria-selected={selected.has(p.id)}
                className={selected.has(p.id) ? 'selected' : undefined}
                onDoubleClick={() => setModal({ kind: 'edit', id: p.id })}
              >
                <td className="col-select">
                  <input
                    type="checkbox"
                    aria-label={t('proxies.selectRow', { name: p.name })}
                    checked={selected.has(p.id)}
                    onChange={() =>
                      setSelected((prev) => {
                        const next = new Set(prev)
                        if (next.has(p.id)) next.delete(p.id)
                        else next.add(p.id)
                        return next
                      })
                    }
                  />
                </td>
                <td className="num">#{p.id}</td>
                <td title={p.notes || undefined}>{p.name}</td>
                <td>{PROTOCOL_LABEL[p.protocol]}</td>
                <td className="proxy-address">{proxyAddress(p)}</td>
                <td>{p.username || <span className="table-muted">{t('proxies.noUser')}</span>}</td>
                <td className="num">
                  {p.accountCount > 0 ? (
                    <button
                      type="button"
                      className="link-button"
                      title={t('proxies.showAccounts', { name: p.name })}
                      onClick={(event) => {
                        event.stopPropagation()
                        onShowAccounts(p.id)
                      }}
                    >
                      {p.accountCount}
                    </button>
                  ) : (
                    <span className="table-muted">0</span>
                  )}
                </td>
                <td>{status(p)}</td>
                <td>{p.exitIp ?? ''}</td>
                <td className="num">
                  {p.latencyMs === null ? '' : t('proxies.ms', { ms: p.latencyMs })}
                </td>
                <td>{time(p.checkedAt)}</td>
                <td className="col-actions">
                  <button
                    type="button"
                    className="btn btn-sm"
                    disabled={checking.has(p.id)}
                    onClick={() => check([p.id])}
                  >
                    {t('proxies.check')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={() => setModal({ kind: 'edit', id: p.id })}
                  >
                    {t('common.edit')}
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-ghost"
                    onClick={() => setModal({ kind: 'delete', ids: [p.id] })}
                  >
                    {t('common.delete')}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {rows.length === 0 && (
          <div className="empty-state">
            <p>{proxies.length === 0 ? t('proxies.empty') : t('proxies.noMatch')}</p>
          </div>
        )}
      </div>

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
          onCancel={() => setModal(null)}
          onConfirm={async () => {
            const ids = deleting.map((p) => p.id)
            await window.api.removeProxies(ids)
            onAccountsChanged()
            setSelected((prev) => new Set([...prev].filter((id) => !ids.includes(id))))
            setModal(null)
          }}
        />
      )}

      {modal?.kind === 'import' && (
        <ProxyImportDialog mode={modal.mode} onClose={() => setModal(null)} />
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
  onConfirm: () => Promise<void>
  onCancel: () => void
}

/**
 * Xóa proxy: nếu có tài khoản đang dùng thì liệt kê (mỗi tài khoản một dòng, đoạn riêng, không
 * khoảng trống trên dưới; chủ dự án chốt 2026-12-21), các tài khoản đó chuyển về "Không dùng proxy".
 */
function DeleteProxiesDialog({ proxies, users, onConfirm, onCancel }: DeleteProxiesDialogProps) {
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
            <p>{t('proxies.delete.after')}</p>
          </>
        ) : (
          <p>{single ? t('proxies.delete.unusedOne') : t('proxies.delete.unusedMany')}</p>
        )}
      </div>
      {failed && (
        <p className="field-error" role="alert">
          {t('form.errorGeneric')}
        </p>
      )}
    </Dialog>
  )
}
