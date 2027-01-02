import type { TFunction } from 'i18next'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { DownloadEntry } from '../../../shared/types'
import { FILE_KINDS, fileKind } from '../file-kind'
import { formatBytes } from '../format'
import { useCoversPage } from '../hooks/usePageCovers'
import { removeInParts } from '../remove-in-parts'
import type { TransferFilter } from '../transfer-filter'
import { ConfirmDialog } from './ConfirmDialog'
import type { MenuEntry } from './MenuList'
import { TransferDate } from './TransferDate'
import { TransferStatus } from './TransferStatus'
import { TransferTable, type TransferColumn } from './TransferTable'
import { CloseIcon, PauseIcon, PlayIcon } from './icons'

export interface DownloadsDialogProps {
  /** Danh sách tải chung (mới nhất trước), từ `useDownloads`. */
  downloads: DownloadEntry[]
  onClose: () => void
}

const isActive = (d: DownloadEntry): boolean => d.state === 'progressing' || d.state === 'paused'
const canPause = (d: DownloadEntry): boolean => d.state === 'progressing' && d.canPause !== false
const canResume = (d: DownloadEntry): boolean =>
  (d.state === 'paused' || d.state === 'interrupted') && d.canResume

const STATES = ['active', 'done', 'failed', 'cancelled', 'missing'] as const
const stateOf = (d: DownloadEntry): (typeof STATES)[number] => {
  if (isActive(d)) return 'active'
  if (d.missing) return 'missing'
  return d.state === 'completed' ? 'done' : d.state === 'cancelled' ? 'cancelled' : 'failed'
}

const stateText = (t: TFunction, d: DownloadEntry): string =>
  t(d.missing ? 'downloads.state.missing' : `downloads.state.${d.state}`)

/** Đang tải thì kèm đã tải bao nhiêu. */
function statusText(t: TFunction, d: DownloadEntry, locale: string): string {
  if (!isActive(d)) return stateText(t, d)
  const received = formatBytes(d.receivedBytes, locale)
  const amount =
    d.totalBytes > 0
      ? t('downloads.progress', { received, total: formatBytes(d.totalBytes, locale) })
      : received
  return `${amount} · ${stateText(t, d)}`
}

/**
 * Hộp "Tải về" (modal như Thùng rác): một bảng chung cho mọi tab, tìm theo tên, sắp xếp theo cột. Nhấp đúp
 * mở file, chuột phải có thêm việc. File chạy được phải xác nhận trước khi mở.
 */
export function DownloadsDialog({ downloads, onClose }: DownloadsDialogProps) {
  const { t, i18n } = useTranslation()
  const locale = i18n.language
  const ref = useRef<HTMLDialogElement>(null)
  useCoversPage(true)
  const [confirm, setConfirm] = useState<DownloadEntry | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (!dialog.open) dialog.showModal()
    return () => {
      if (dialog.open) dialog.close()
    }
  }, [])

  const act = useCallback(
    (action: () => Promise<unknown>, message = t('form.errorGeneric')): void => {
      setError(null)
      action().catch(() => setError(message))
    },
    [t],
  )

  const open = (entry: DownloadEntry): void => {
    if (entry.dangerous) setConfirm(entry)
    else act(() => window.api.openDownload(entry.id), t('downloads.openFailed'))
  }

  const columns = useMemo<TransferColumn<DownloadEntry>[]>(
    () => [
      {
        key: 'name',
        label: t('downloads.table.col.name'),
        value: (d) => d.fileName,
        title: (d) => d.path,
        cell: (d) => (
          <>
            <span className="transfer-title">{d.fileName}</span>
            {d.dangerous && <span className="downloads-warning">{t('downloads.dangerous')}</span>}
          </>
        ),
      },
      {
        key: 'account',
        label: t('downloads.table.col.account'),
        className: 'transfer-account',
        value: (d) => d.accountLabel,
        title: (d) => d.accountLabel,
        cell: (d) => d.accountLabel,
      },
      {
        key: 'site',
        label: t('downloads.table.col.site'),
        className: 'transfer-wide transfer-host',
        value: (d) => d.host,
        title: (d) => d.host,
        cell: (d) => d.host,
      },
      {
        key: 'size',
        label: t('downloads.table.col.size'),
        className: 'transfer-short num',
        value: (d) => (d.state === 'completed' ? d.receivedBytes : 0) || d.totalBytes || null,
        cell: (d) =>
          d.state === 'completed' ? formatBytes(d.receivedBytes || d.totalBytes, locale) : '',
      },
      {
        key: 'date',
        label: t('downloads.table.col.date'),
        className: 'transfer-date',
        value: (d) => Date.parse(d.startedAt) || null,
        cell: (d) => <TransferDate at={d.startedAt} />,
      },
      {
        key: 'state',
        label: t('downloads.table.col.state'),
        className: 'transfer-state',
        value: (d) => stateText(t, d),
        title: (d) => statusText(t, d, locale),
        cell: (d) => (
          <TransferStatus
            name={d.fileName}
            text={statusText(t, d, locale)}
            tone={d.state === 'interrupted' ? 'error' : d.state === 'completed' ? 'plain' : 'muted'}
            progress={isActive(d) ? { value: d.receivedBytes, max: d.totalBytes } : null}
          >
            {canPause(d) && (
              <IconButton
                label={t('downloads.pause')}
                onClick={() => act(() => window.api.pauseDownload(d.id))}
              >
                <PauseIcon />
              </IconButton>
            )}
            {canResume(d) && (
              <IconButton
                label={t('downloads.resume')}
                onClick={() => act(() => window.api.resumeDownload(d.id))}
              >
                <PlayIcon />
              </IconButton>
            )}
            {isActive(d) && (
              <IconButton
                label={t('downloads.cancel')}
                onClick={() => act(() => window.api.cancelDownload(d.id))}
              >
                <CloseIcon />
              </IconButton>
            )}
          </TransferStatus>
        ),
      },
    ],
    [t, locale, act],
  )

  const filters = useMemo<TransferFilter<DownloadEntry>[]>(
    () => [
      {
        key: 'state',
        label: t('filters.status'),
        value: stateOf,
        name: (state) => t(`filters.transfer.${state}`),
        order: STATES,
      },
      {
        key: 'kind',
        label: t('filters.kind'),
        value: (d) => fileKind(d.fileName),
        name: (kind) => t(`filters.fileKind.${kind}`),
        order: FILE_KINDS,
      },
      {
        key: 'account',
        label: t('downloads.table.col.account'),
        value: (d) => d.accountLabel,
        name: (label) => label,
        search: t('filters.findAccount'),
      },
      {
        key: 'site',
        label: t('downloads.table.col.site'),
        value: (d) => d.host,
        name: (host) => host,
        search: t('filters.findSite'),
      },
    ],
    [t],
  )

  const remove = (gone: DownloadEntry[]): void =>
    act(() => removeInParts(gone, (ids) => window.api.removeDownloads(ids)))

  const menu = (picked: DownloadEntry[]): MenuEntry[] => {
    const list: MenuEntry[] = []
    const [d] = picked
    if (d && picked.length === 1) {
      if (d.state === 'completed' && !d.missing)
        list.push({ label: t('downloads.openFile'), onSelect: () => open(d) })
      if (d.state === 'completed')
        list.push({
          label: t('downloads.showInFolder'),
          onSelect: () => act(() => window.api.showDownloadInFolder(d.id)),
        })
      if (canPause(d))
        list.push({
          label: t('downloads.pause'),
          onSelect: () => act(() => window.api.pauseDownload(d.id)),
        })
      if (canResume(d))
        list.push({
          label: t('downloads.resume'),
          onSelect: () => act(() => window.api.resumeDownload(d.id)),
        })
    }
    const running = picked.filter(isActive)
    if (running.length > 0)
      list.push({
        label: t('downloads.cancel'),
        onSelect: () => act(() => Promise.all(running.map((r) => window.api.cancelDownload(r.id)))),
      })
    const done = picked.filter((r) => !isActive(r))
    if (done.length > 0)
      list.push({
        label:
          done.length === 1
            ? t('downloads.remove')
            : t('downloads.table.removeCount', { count: done.length }),
        separator: list.length > 0,
        shortcut: 'Delete',
        onSelect: () => remove(done),
      })
    return list
  }

  return (
    <dialog
      ref={ref}
      className={`settings-dialog downloads-dialog${downloads.length === 0 ? ' is-empty' : ''}`}
      aria-labelledby="downloads-title"
      onCancel={(event) => {
        event.preventDefault()
        if (confirm === null) onClose()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="settings-header">
        <h1 id="downloads-title" className="settings-title">
          {t('downloads.title')}
        </h1>
        <button
          type="button"
          className="btn btn-ghost btn-icon"
          aria-label={t('downloads.close')}
          title={t('downloads.close')}
          onClick={onClose}
        >
          <CloseIcon />
        </button>
      </div>
      <div className="trash-body">
        {downloads.length === 0 ? (
          <div className="empty-state trash-empty">
            <p className="empty-state-title">{t('downloads.emptyTitle')}</p>
            <p>{t('downloads.emptyHint')}</p>
          </div>
        ) : (
          <>
            {error && (
              <p className="notice notice-error downloads-error" role="alert">
                {error}
              </p>
            )}
            <TransferTable
              label={t('downloads.title')}
              rows={downloads}
              columns={columns}
              defaultSort={{ key: 'date', dir: 'desc' }}
              storageKey="tabby.downloadColumnWidths.v1"
              searchPlaceholder={t('downloads.table.search')}
              searchText={(d) => d.fileName}
              filters={filters}
              date={(d) => d.startedAt}
              noMatch={t('downloads.table.empty')}
              total={(count) => t('downloads.table.total', { count })}
              busy={isActive}
              menu={menu}
              clearLabel={t('downloads.clear')}
              onOpen={(d) => {
                if (d.state === 'completed' && !d.missing) open(d)
              }}
              onRemove={remove}
              onClear={() => act(() => window.api.clearDownloads())}
            />
            <p className="downloads-note">{t('downloads.folderNote')}</p>
          </>
        )}
      </div>
      {confirm && (
        <ConfirmDialog
          title={t('downloads.dangerousTitle')}
          message={t('downloads.dangerousMessage', {
            name: confirm.fileName,
            host: confirm.host || '?',
          })}
          confirmLabel={t('downloads.dangerousConfirm')}
          onConfirm={async () => {
            await window.api.openDownload(confirm.id, true)
            setConfirm(null)
          }}
          onCancel={() => setConfirm(null)}
        />
      )}
    </dialog>
  )
}

function IconButton({
  label,
  onClick,
  children,
}: {
  label: string
  onClick: () => void
  children: ReactNode
}) {
  return (
    <button
      type="button"
      className="btn btn-ghost btn-icon"
      aria-label={label}
      title={label}
      onClick={onClick}
    >
      {children}
    </button>
  )
}
