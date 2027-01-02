import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { DownloadEntry } from '../../../shared/types'
import { formatBytes } from '../format'
import { useCoversPage } from '../hooks/usePageCovers'
import { ConfirmDialog } from './ConfirmDialog'
import { CloseIcon, FolderIcon, PauseIcon, PlayIcon } from './icons'

export interface DownloadsDialogProps {
  /** Danh sách tải chung (mới nhất trước), từ `useDownloads`. */
  downloads: DownloadEntry[]
  onClose: () => void
}

/**
 * Hộp "Tải về" (modal như Thùng rác): một danh sách chung cho mọi tab. Mỗi dòng: tên file, tài khoản,
 * trang tải, tiến độ; nút Tạm dừng/Tiếp tục/Hủy khi đang tải, Mở file/Mở thư mục khi xong,
 * Bỏ khỏi danh sách (file giữ nguyên). File chạy được phải xác nhận trước khi mở.
 */
export function DownloadsDialog({ downloads, onClose }: DownloadsDialogProps) {
  const { t, i18n } = useTranslation()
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

  const act = (action: () => Promise<unknown>, message = t('form.errorGeneric')): void => {
    setError(null)
    action().catch(() => setError(message))
  }

  const open = (entry: DownloadEntry): void => {
    if (entry.dangerous) setConfirm(entry)
    else act(() => window.api.openDownload(entry.id), t('downloads.openFailed'))
  }

  const size = (n: number): string => formatBytes(n, i18n.language)
  const finished = downloads.filter((d) => d.state !== 'progressing' && d.state !== 'paused')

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
            <ul className="downloads-list" aria-label={t('downloads.title')}>
              {downloads.map((d) => {
                const active = d.state === 'progressing' || d.state === 'paused'
                const status = d.missing
                  ? t('downloads.state.missing')
                  : t(`downloads.state.${d.state}`)
                const amount = active
                  ? d.totalBytes > 0
                    ? t('downloads.progress', {
                        received: size(d.receivedBytes),
                        total: size(d.totalBytes),
                      })
                    : size(d.receivedBytes)
                  : d.state === 'completed'
                    ? size(d.receivedBytes || d.totalBytes)
                    : ''
                const meta = [d.accountLabel, d.host, amount, status].filter((s) => s !== '')
                return (
                  <li
                    key={d.id}
                    className="downloads-row"
                    data-state={d.missing ? 'missing' : d.state}
                  >
                    <div className="downloads-info">
                      {d.state === 'completed' && !d.missing ? (
                        <button
                          type="button"
                          className="downloads-name downloads-name-link"
                          title={d.path}
                          onClick={() => open(d)}
                        >
                          {d.fileName}
                        </button>
                      ) : (
                        <span className="downloads-name" title={d.path}>
                          {d.fileName}
                        </span>
                      )}
                      <span className="downloads-meta">
                        {d.dangerous && (
                          <span className="downloads-warning">{t('downloads.dangerous')}</span>
                        )}
                        {meta.join(' · ')}
                      </span>
                      {active && (
                        <progress
                          className="downloads-progress"
                          aria-label={d.fileName}
                          max={d.totalBytes > 0 ? d.totalBytes : undefined}
                          value={d.totalBytes > 0 ? d.receivedBytes : undefined}
                        />
                      )}
                    </div>
                    <div className="downloads-actions">
                      {d.state === 'progressing' && d.canPause !== false && (
                        <IconButton
                          label={t('downloads.pause')}
                          onClick={() => act(() => window.api.pauseDownload(d.id))}
                        >
                          <PauseIcon />
                        </IconButton>
                      )}
                      {(d.state === 'paused' || d.state === 'interrupted') && d.canResume && (
                        <IconButton
                          label={t('downloads.resume')}
                          onClick={() => act(() => window.api.resumeDownload(d.id))}
                        >
                          <PlayIcon />
                        </IconButton>
                      )}
                      {d.state === 'completed' && !d.missing && (
                        <button type="button" className="btn" onClick={() => open(d)}>
                          {t('downloads.openFile')}
                        </button>
                      )}
                      {d.state === 'completed' && (
                        <IconButton
                          label={t('downloads.showInFolder')}
                          onClick={() => act(() => window.api.showDownloadInFolder(d.id))}
                        >
                          <FolderIcon />
                        </IconButton>
                      )}
                      <IconButton
                        label={active ? t('downloads.cancel') : t('downloads.remove')}
                        onClick={() =>
                          act(() =>
                            active
                              ? window.api.cancelDownload(d.id)
                              : window.api.removeDownload(d.id),
                          )
                        }
                      >
                        <CloseIcon />
                      </IconButton>
                    </div>
                  </li>
                )
              })}
            </ul>
          </>
        )}
        {downloads.length > 0 && (
          <div className="trash-footer">
            <span className="trash-footer-count">{t('downloads.folderNote')}</span>
            {finished.length > 0 && (
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => act(() => window.api.clearDownloads())}
              >
                {t('downloads.clear')}
              </button>
            )}
          </div>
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
