import { useTranslation } from 'react-i18next'
import type { UpdateState } from '../../../shared/types'
import { Dialog } from './Dialog'

interface UpdateDialogProps {
  state: Exclude<UpdateState, { status: 'idle' }>
  onDownload: () => void
  onInstall: () => void
  /** "Để sau" / "Ẩn": giấu hộp thoại tới khi trạng thái đổi. */
  onDismiss: () => void
}

/** Ghi chú là chữ thường (main đã bỏ HTML); React tự thoát ký tự, không dùng HTML thô. */
function Notes({ notes }: { notes: string[] }) {
  const { t } = useTranslation()
  if (notes.length === 0) return <p>{t('update.noNotes')}</p>
  return (
    <ul className="release-notes">
      {notes.map((note, i) => (
        <li key={i}>{note}</li>
      ))}
    </ul>
  )
}

export function UpdateDialog({ state, onDownload, onInstall, onDismiss }: UpdateDialogProps) {
  const { t } = useTranslation()

  if (state.status === 'downloaded') {
    return (
      <Dialog
        title={t('update.downloadedTitle', { version: state.version })}
        onClose={onDismiss}
        footer={
          <>
            <button type="button" onClick={onDismiss}>
              {t('update.later')}
            </button>
            <button type="button" className="primary" onClick={onInstall}>
              {t('update.restart')}
            </button>
          </>
        }
      >
        <p>{t('update.downloaded')}</p>
      </Dialog>
    )
  }

  const downloading = state.status === 'downloading'
  return (
    <Dialog
      title={t('update.title', { version: state.version })}
      onClose={onDismiss}
      footer={
        <>
          <button type="button" onClick={onDismiss}>
            {downloading ? t('update.hide') : t('update.later')}
          </button>
          {!downloading && (
            <button type="button" className="primary" onClick={onDownload}>
              {state.status === 'error'
                ? t('update.retry')
                : state.status === 'available' && state.manual === true
                  ? t('update.downloadMsi')
                  : t('update.now')}
            </button>
          )}
        </>
      }
    >
      <p>{t('update.intro', { version: state.version })}</p>
      {state.status === 'available' && state.manual === true && <p>{t('update.manualHint')}</p>}
      <Notes notes={state.notes} />
      {downloading && (
        <p role="status">
          <progress max={100} value={state.percent} />{' '}
          {t('update.downloading', { version: state.version, percent: state.percent })}
        </p>
      )}
      {state.status === 'error' && (
        <p className="field-error" role="alert">
          {t('update.error', { message: state.message })}
        </p>
      )}
    </Dialog>
  )
}
