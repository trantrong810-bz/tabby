import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type {
  AccountImportCookie,
  AccountImportPreview,
  AccountImportRow,
  AccountImportRowResult,
  AccountType,
} from '../../../shared/types'
import { accountImportReason } from '../account-import-reason'
import {
  EMPTY_IMPORT_FILTER,
  IMPORT_STATUS_FILTERS,
  hasImportFilter,
  importStatusChipClass,
  importTypeKey,
  matchesImportFilter,
  type ImportFilter,
  type ImportStatusFilter,
  type YesNo,
} from '../account-import-filter'
import { AccountImportCookiesDialog } from './AccountImportCookiesDialog'
import { AccountImportSummary } from './AccountImportSummary'
import { AccountImportTable, ImportTypeCell, importStatusText } from './AccountImportTable'
import { ConfirmDialog } from './ConfirmDialog'
import { Dialog } from './Dialog'
import { Field } from './Field'
import { FilterPanel } from './FilterPanel'
import { CloseIcon, FilterIcon } from './icons'

export interface AccountImportDialogProps {
  onClose: () => void
  /** Bấm ID của dòng đã nhập: đóng hộp, chọn tài khoản đó ở bảng. */
  onOpenAccount: (accountId: number) => void
  /** "Xem tài khoản vừa nhập": đóng hộp, lọc bảng theo các tài khoản vừa nhập. */
  onViewImported: (accountIds: number[]) => void
  /** Loại trong app: ô Loại có icon và tên như trong app. */
  types?: readonly AccountType[]
}

type Result = AccountImportRowResult | 'importing'

/** Icon loại cho chip lọc (tên đã có ở chữ của chip). */
function ImportTypeIconOnly({
  row,
  types,
}: {
  row: AccountImportRow
  types?: readonly AccountType[]
}) {
  return <ImportTypeCell typeId={row.typeId} typeName={row.typeName} types={types} iconOnly />
}

/** Lý do lỗi từ main: phần sau "ValidationError: " nếu có, không thì cả thông báo. */
function errorReason(err: unknown): string {
  const message = err instanceof Error ? err.message : String(err)
  const marker = 'ValidationError: '
  const at = message.indexOf(marker)
  return at === -1 ? message : message.slice(at + marker.length)
}

/**
 * Hộp nhập tài khoản (docs/plans/nhap-tai-khoan.md, task 3): bước 1 dán hoặc chọn file (kèm "Tải
 * file mẫu"); bước 2 danh sách Stt · ID · Tên hiển thị · Loại · Tên đăng nhập · Mật khẩu · Ghi chú ·
 * Cookie · Trạng thái; nhập từng dòng hợp lệ; xong thì bảng tổng kết theo loại. Main giữ mật khẩu.
 */
export function AccountImportDialog({
  onClose,
  onOpenAccount,
  onViewImported,
  types,
}: AccountImportDialogProps) {
  const { t } = useTranslation()
  const [text, setText] = useState('')
  const [readError, setReadError] = useState<string | null>(null)
  const [sampleSaved, setSampleSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  const [preview, setPreview] = useState<AccountImportPreview | null>(null)
  const [results, setResults] = useState<ReadonlyMap<number, Result>>(new Map())
  const [filter, setFilter] = useState<ImportFilter>(EMPTY_IMPORT_FILTER)
  const [filterOpen, setFilterOpen] = useState(false)
  const [copied, setCopied] = useState<number | null>(null)
  const [importing, setImporting] = useState(false)
  const [progress, setProgress] = useState({ done: 0, total: 0 })
  const [done, setDone] = useState(false)
  const [confirmClose, setConfirmClose] = useState(false)
  const [viewer, setViewer] = useState<{
    index: number
    stt: string
    cookies: AccountImportCookie[] | null
  } | null>(null)
  const stopped = useRef(false)
  const viewing = useRef<number | null>(null)
  const sessionId = preview?.sessionId ?? null

  const discard = useCallback((): void => {
    if (sessionId) void window.api.discardAccountImport(sessionId).catch(() => undefined)
  }, [sessionId])

  const show = (next: AccountImportPreview | null): void => {
    if (!next) return
    setPreview(next)
    setResults(new Map())
    setFilter(EMPTY_IMPORT_FILTER)
    setCopied(null)
    setDone(false)
  }

  const read = async (load: () => Promise<AccountImportPreview | null>): Promise<void> => {
    setBusy(true)
    setReadError(null)
    setSampleSaved(false)
    try {
      show(await load())
    } catch (err) {
      setReadError(errorReason(err))
    } finally {
      setBusy(false)
    }
  }

  const saveSample = async (): Promise<void> => {
    setReadError(null)
    try {
      setSampleSaved(await window.api.saveAccountImportSample())
    } catch (err) {
      setReadError(errorReason(err))
    }
  }

  const back = (): void => {
    discard()
    setPreview(null)
    setResults(new Map())
    setDone(false)
    setCopied(null)
  }

  const rows = useMemo(() => preview?.rows ?? [], [preview])
  const count = (status: AccountImportRow['status']): number =>
    rows.filter((r) => r.status === status).length
  const validRows = rows.filter((r) => r.status === 'valid')

  const copyErrors = async (): Promise<void> => {
    if (!sessionId) return
    const reasons: Record<number, string> = {}
    for (const r of rows) if (r.status === 'error') reasons[r.index] = accountImportReason(t, r)
    try {
      setCopied(await window.api.copyAccountImportErrors(sessionId, reasons))
    } catch {
      setCopied(null)
    }
  }

  const runImport = async (): Promise<void> => {
    if (!sessionId || validRows.length === 0) return
    stopped.current = false
    setImporting(true)
    setProgress({ done: 0, total: validRows.length })
    let finished = 0
    for (const r of validRows) {
      if (stopped.current) return
      setResults((prev) => new Map(prev).set(r.index, 'importing'))
      let result: AccountImportRowResult
      try {
        result = await window.api.importAccountRow(sessionId, r.index)
      } catch {
        result = { ok: false, reason: 'failed' }
      }
      if (stopped.current) return
      finished++
      setResults((prev) => new Map(prev).set(r.index, result))
      setProgress({ done: finished, total: validRows.length })
    }
    setImporting(false)
    setDone(true)
  }

  const importedIds = (): number[] =>
    rows.flatMap((r) => {
      const res = results.get(r.index)
      return res && res !== 'importing' && res.ok ? [res.accountId] : []
    })

  const close = (): void => {
    if (importing) {
      setConfirmClose(true)
      return
    }
    discard()
    onClose()
  }

  const openAccount = useCallback(
    (accountId: number): void => {
      if (importing) return
      discard()
      onOpenAccount(accountId)
    },
    [importing, discard, onOpenAccount],
  )

  const viewCookies = useCallback(
    (row: AccountImportRow): void => {
      if (!sessionId) return
      viewing.current = row.index
      setViewer({ index: row.index, stt: row.stt, cookies: null })
      window.api.getAccountImportCookies(sessionId, row.index).then(
        (cookies) => {
          if (viewing.current === row.index)
            setViewer((v) => (v && v.index === row.index ? { ...v, cookies } : v))
        },
        () => {
          if (viewing.current === row.index) {
            viewing.current = null
            setViewer(null)
          }
        },
      )
    },
    [sessionId],
  )

  const closeViewer = (): void => {
    viewing.current = null
    setViewer(null)
  }

  // Bộ lọc chỉ để xem (4A): nút nhập, "Chép dòng lỗi" và bảng tổng kết vẫn tính cả file.
  const typeById = useMemo(() => new Map((types ?? []).map((x) => [x.id, x])), [types])
  const shown = useMemo(
    () =>
      rows.filter((r) => {
        const result = results.get(r.index)
        return matchesImportFilter(r, result, filter, {
          typeName: (r.typeId !== null ? typeById.get(r.typeId)?.name : undefined) ?? r.typeName,
          status: importStatusText(t, r, result),
        })
      }),
    [rows, results, filter, typeById, t],
  )
  const filtered = filter.text.trim() !== '' || hasImportFilter(filter)
  /** Loại có trong file, theo thứ tự gặp (chip của nhóm Loại tài khoản). */
  const fileTypes = useMemo(() => {
    const seen = new Map<string, AccountImportRow>()
    for (const r of rows) if (!seen.has(importTypeKey(r))) seen.set(importTypeKey(r), r)
    return [...seen.entries()]
  }, [rows])
  const toggle = <K extends 'statuses' | 'types' | 'cookies' | 'passwords' | 'notes'>(
    group: K,
    key: string,
  ): void =>
    setFilter((prev) => {
      const next = new Set<string>(prev[group] as ReadonlySet<string>)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return { ...prev, [group]: next }
    })
  const clearChips = (): void => setFilter((prev) => ({ ...EMPTY_IMPORT_FILTER, text: prev.text }))
  const typeLabel = (r: AccountImportRow): string =>
    (r.typeId !== null ? typeById.get(r.typeId)?.name : undefined) ?? r.typeName
  const yesNoLabel = (group: 'cookies' | 'passwords' | 'notes', v: YesNo): string =>
    t(`accountImport.filter.${group}${v === 'yes' ? 'Yes' : 'No'}`)
  /** Mọi chip đang chọn, để hiện dưới ô tìm. */
  const activeChips: {
    id: string
    label: string
    icon?: ReactNode
    className?: string
    remove: () => void
  }[] = [
    ...[...filter.statuses].map((k) => ({
      id: `s-${k}`,
      label: t(`accountImport.filter.${k}`),
      className: importStatusChipClass(k),
      remove: () => toggle('statuses', k),
    })),
    ...fileTypes
      .filter(([key]) => filter.types.has(key))
      .map(([key, r]) => ({
        id: `t-${key}`,
        label: typeLabel(r),
        icon: <ImportTypeIconOnly row={r} types={types} />,
        remove: () => toggle('types', key),
      })),
    ...(['cookies', 'passwords', 'notes'] as const).flatMap((group) =>
      [...filter[group]].map((v) => ({
        id: `${group}-${v}`,
        label: yesNoLabel(group, v),
        remove: () => toggle(group, v),
      })),
    ),
  ]

  // Bảng lọc nổi: bấm ra ngoài thì đóng.
  useEffect(() => {
    if (!filterOpen) return
    const close = (event: Event): void => {
      if (!(event.target as Element | null)?.closest?.('.import-filter-popover'))
        setFilterOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [filterOpen])

  const footer = !preview ? (
    <>
      <button type="button" className="btn" onClick={() => void saveSample()}>
        {t('accountImport.sample')}
      </button>
      <button
        type="button"
        className="btn"
        disabled={busy}
        onClick={() => void read(() => window.api.previewAccountImportFile())}
      >
        {t('accountImport.pickFile')}
      </button>
      <button
        type="button"
        className="btn btn-primary"
        disabled={busy || text.trim() === ''}
        aria-busy={busy || undefined}
        onClick={() => void read(() => window.api.previewAccountImportText(text))}
      >
        {t('accountImport.check')}
      </button>
    </>
  ) : done ? (
    <>
      <button
        type="button"
        className="btn"
        onClick={() => {
          discard()
          onViewImported(importedIds())
        }}
      >
        {t('accountImport.viewImported')}
      </button>
      <button type="button" className="btn btn-primary" onClick={close}>
        {t('accountImport.close')}
      </button>
    </>
  ) : (
    <>
      <button type="button" className="btn" disabled={importing} onClick={back}>
        {t('accountImport.back')}
      </button>
      {count('error') > 0 && (
        <button type="button" className="btn" onClick={() => void copyErrors()}>
          {t('accountImport.copyErrors')}
        </button>
      )}
      <button
        type="button"
        className="btn btn-primary"
        disabled={importing || validRows.length === 0}
        aria-busy={importing || undefined}
        onClick={() => void runImport()}
      >
        {t('accountImport.importButton', { count: validRows.length })}
      </button>
    </>
  )

  return (
    <>
      <Dialog
        title={t('accountImport.title')}
        onClose={close}
        footer={footer}
        bodyClassName={preview ? 'account-import-body' : 'form-fields'}
      >
        {!preview ? (
          <>
            <Field id="import-text" label={t('accountImport.pasteLabel')}>
              <textarea
                rows={8}
                spellCheck={false}
                autoComplete="off"
                placeholder={t('accountImport.pastePlaceholder')}
                value={text}
                onChange={(e) => setText(e.target.value)}
              />
            </Field>
            <p className="field-hint">{t('accountImport.columnsHint')}</p>
            <p className="field-hint">{t('accountImport.sampleHint')}</p>
            {sampleSaved && (
              <p className="notice notice-success" role="status">
                {t('accountImport.sampleSaved')}
              </p>
            )}
            {readError !== null && (
              <p className="field-error" role="alert">
                {t('accountImport.readFailed', { reason: readError })}
              </p>
            )}
          </>
        ) : (
          <>
            <div className="account-import-toolbar">
              <input
                className="input account-import-search"
                type="search"
                aria-label={t('accountImport.searchLabel')}
                placeholder={t('accountImport.searchPlaceholder')}
                value={filter.text}
                spellCheck={false}
                autoComplete="off"
                onChange={(e) => {
                  const text = e.target.value
                  setFilter((prev) => ({ ...prev, text }))
                }}
              />
              <div
                className="accounts-popover import-filter-popover"
                onKeyDown={(event) => {
                  // Esc đóng bảng lọc, không đóng cả hộp nhập.
                  if (event.key === 'Escape' && filterOpen) {
                    event.preventDefault()
                    event.stopPropagation()
                    setFilterOpen(false)
                  }
                }}
              >
                <button
                  type="button"
                  className={`btn btn-icon${hasImportFilter(filter) ? ' active' : ''}`}
                  aria-label={t('accountImport.filterMenu')}
                  title={t('accountImport.filterMenu')}
                  aria-expanded={filterOpen}
                  onClick={() => setFilterOpen((v) => !v)}
                >
                  <FilterIcon />
                </button>
                {filterOpen && (
                  <FilterPanel
                    floating
                    label={t('accountImport.filterMenu')}
                    onClearAll={hasImportFilter(filter) ? clearChips : undefined}
                    groups={[
                      {
                        id: 'status',
                        label: t('filters.status'),
                        options: IMPORT_STATUS_FILTERS.map((k) => ({
                          key: k,
                          label: t(`accountImport.filter.${k}`),
                          selected: filter.statuses.has(k),
                          className: importStatusChipClass(k),
                        })),
                        onToggle: (key) => toggle('statuses', key as ImportStatusFilter),
                      },
                      {
                        id: 'type',
                        label: t('filters.accountType'),
                        options: fileTypes.map(([key, r]) => ({
                          key,
                          label: typeLabel(r),
                          selected: filter.types.has(key),
                          icon: <ImportTypeIconOnly row={r} types={types} />,
                        })),
                        onToggle: (key) => toggle('types', key),
                      },
                      ...(['cookies', 'passwords', 'notes'] as const).map((group) => ({
                        id: group,
                        label: t(
                          group === 'cookies'
                            ? 'accountImport.filterCookies'
                            : group === 'passwords'
                              ? 'accountImport.filterPasswords'
                              : 'accountImport.filterNotes',
                        ),
                        options: (['yes', 'no'] as const).map((v) => ({
                          key: v,
                          label: yesNoLabel(group, v),
                          selected: filter[group].has(v),
                        })),
                        onToggle: (key: string) => toggle(group, key),
                      })),
                    ]}
                  />
                )}
              </div>
              <span className="account-import-counts">
                {t('accountImport.summary', {
                  valid: count('valid'),
                  error: count('error'),
                  duplicate: count('duplicate'),
                })}
                {filtered && (
                  <>
                    {' · '}
                    {t('accountImport.shown', { shown: shown.length, total: rows.length })}
                  </>
                )}
              </span>
              {importing && (
                <span role="status">
                  {t('accountImport.progress', { done: progress.done, total: progress.total })}
                </span>
              )}
              {copied !== null && (
                <span className="notice-success" role="status">
                  {t('accountImport.copiedErrors', { count: copied })}
                </span>
              )}
            </div>
            {activeChips.length > 0 && (
              <div className="filter-chips-row">
                <ul className="filter-chips" aria-label={t('sidebar.activeFilters')}>
                  {activeChips.map((chip) => (
                    <li
                      key={chip.id}
                      className={['chip', chip.icon ? 'chip-with-icon' : '', chip.className ?? '']
                        .filter(Boolean)
                        .join(' ')}
                    >
                      {chip.icon}
                      {chip.label}
                      <button
                        type="button"
                        className="chip-remove"
                        aria-label={t('sidebar.removeFilter', { name: chip.label })}
                        title={t('sidebar.removeFilter', { name: chip.label })}
                        onClick={chip.remove}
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
            {shown.length === 0 && (
              <p className="field-hint" role="status">
                {t('accountImport.noMatch')}
              </p>
            )}
            <AccountImportTable
              rows={shown}
              results={results}
              onOpenAccount={openAccount}
              onViewCookies={viewCookies}
              types={types}
            />
            {done && (
              <>
                <h3>{t('accountImport.doneTitle')}</h3>
                <AccountImportSummary rows={rows} results={results} types={types} />
                <p className="field-hint">{t('accountImport.deleteFileReminder')}</p>
              </>
            )}
          </>
        )}
      </Dialog>
      {viewer && (
        <AccountImportCookiesDialog
          stt={viewer.stt}
          cookies={viewer.cookies}
          onClose={closeViewer}
        />
      )}
      {confirmClose && (
        <ConfirmDialog
          title={t('accountImport.confirmCloseTitle')}
          message={t('accountImport.confirmCloseBody')}
          confirmLabel={t('accountImport.confirmCloseOk')}
          onCancel={() => setConfirmClose(false)}
          onConfirm={async () => {
            stopped.current = true
            setConfirmClose(false)
            discard()
            onClose()
            return Promise.resolve()
          }}
        />
      )}
    </>
  )
}
