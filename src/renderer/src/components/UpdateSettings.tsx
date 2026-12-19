import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { UpdateState } from '../../../shared/types'

export interface UpdateSettingsProps {
  /** Phiên bản đang chạy; `null` khi chưa nạp xong (hiện "…"). */
  version: string | null
  /** Trạng thái cập nhật hiện tại (từ useUpdateState). */
  state: UpdateState
  /** Kiểm tra bản mới ngay (window.api.checkForUpdates). Có thể ném lỗi. */
  onCheck: () => Promise<UpdateState>
  /** "Cập nhật" / "Tải bản MSI mới" / "Thử lại" (window.api.downloadUpdate). */
  onDownload: () => void
  /** "Khởi động lại ngay" (window.api.installUpdate). */
  onInstall: () => void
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

/**
 * Mục "Cập nhật" trong Cài đặt (ui-dot-1): phiên bản đang chạy, nút kiểm tra bản mới,
 * và hành động theo `state` (tải, tiến độ, khởi động lại, lỗi). Hợp đồng: UpdateSettings.test.tsx.
 */
export function UpdateSettings({
  version,
  state,
  onCheck,
  onDownload,
  onInstall,
}: UpdateSettingsProps) {
  const { t } = useTranslation()
  const [checking, setChecking] = useState(false)
  const [upToDate, setUpToDate] = useState(false)
  const [failed, setFailed] = useState(false)

  async function handleCheck() {
    setChecking(true)
    setUpToDate(false)
    setFailed(false)
    try {
      const next = await onCheck()
      if (next.status === 'idle') setUpToDate(true)
    } catch {
      setFailed(true)
    } finally {
      setChecking(false)
    }
  }

  const manual = state.status === 'available' && state.manual === true

  return (
    <section className="update-settings" aria-labelledby="update-settings-title">
      <h2 id="update-settings-title">{t('updates.open')}</h2>
      <p>{t('updates.current', { version: version ?? '…' })}</p>
      <button
        type="button"
        className="btn"
        aria-busy={checking}
        disabled={checking || state.status === 'downloading'}
        onClick={() => {
          void handleCheck()
        }}
      >
        {checking ? t('updates.checking') : t('updates.check')}
      </button>

      {upToDate && state.status === 'idle' && (
        <p className="notice-success" role="status">
          {t('updates.upToDate')}
        </p>
      )}
      {failed && (
        <p className="field-error" role="alert">
          {t('updates.checkFailed')}
        </p>
      )}

      {state.status === 'available' && (
        <div>
          <h3>{t('update.title', { version: state.version })}</h3>
          {manual && <p>{t('update.manualHint')}</p>}
          <Notes notes={state.notes} />
          <button type="button" className="btn btn-primary" onClick={onDownload}>
            {manual ? t('update.downloadMsi') : t('update.now')}
          </button>
        </div>
      )}

      {state.status === 'downloading' && (
        <p>
          <progress max={100} value={state.percent} />{' '}
          {t('update.downloading', { version: state.version, percent: state.percent })}
        </p>
      )}

      {state.status === 'downloaded' && (
        <div>
          <p>{t('update.downloaded')}</p>
          <button type="button" className="btn btn-primary" onClick={onInstall}>
            {t('update.restart')}
          </button>
        </div>
      )}

      {state.status === 'error' && (
        <div>
          <p className="field-error" role="alert">
            {t('update.error', { message: state.message })}
          </p>
          <button type="button" className="btn btn-primary" onClick={onDownload}>
            {t('update.retry')}
          </button>
        </div>
      )}
    </section>
  )
}
