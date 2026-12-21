import { useCallback, useEffect, useRef, useState } from 'react'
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
 * Mục "Cập nhật" trong Cài đặt (ui-dot-1): phiên bản đang chạy, tự kiểm tra bản mới khi mở mục
 * (không có nút "Kiểm tra cập nhật"; lỗi thì có nút "Thử lại"), và hành động theo `state` (tải, tiến độ, khởi động lại, lỗi). Hợp đồng: UpdateSettings.test.tsx.
 */
export function UpdateSettings({
  version,
  state,
  onCheck,
  onDownload,
  onInstall,
}: UpdateSettingsProps) {
  const { t } = useTranslation()
  // Mở mục Cập nhật là kiểm tra luôn (một lần mỗi lần mở), trừ khi đang tải, đã tải xong hoặc tải lỗi
  // (khi đó nút "Thử lại" của phần tải là việc cần làm).
  const [autoCheck] = useState(
    () =>
      state.status !== 'downloading' && state.status !== 'downloaded' && state.status !== 'error',
  )
  const [checking, setChecking] = useState(autoCheck)
  const [upToDate, setUpToDate] = useState(false)
  const [failed, setFailed] = useState(false)

  const runCheck = useCallback(
    (): Promise<void> =>
      onCheck().then(
        (next) => {
          if (next.status === 'idle') setUpToDate(true)
          setChecking(false)
        },
        () => {
          setFailed(true)
          setChecking(false)
        },
      ),
    [onCheck],
  )

  function handleCheck() {
    setChecking(true)
    setUpToDate(false)
    setFailed(false)
    void runCheck()
  }

  const started = useRef(false)
  useEffect(() => {
    if (!autoCheck || started.current) return
    started.current = true
    void runCheck()
  }, [autoCheck, runCheck])

  const manual = state.status === 'available' && state.manual === true

  return (
    <section className="update-settings" aria-labelledby="update-settings-title">
      <h2 id="update-settings-title">{t('updates.open')}</h2>
      <p>{t('updates.current', { version: version ?? '…' })}</p>
      {checking && (
        <p className="update-checking" role="status">
          <span className="spinner" aria-hidden="true" /> {t('updates.checking')}
        </p>
      )}

      {upToDate && state.status === 'idle' && (
        <p className="notice notice-success" role="status">
          {t('updates.upToDate')}
        </p>
      )}
      {failed && (
        <div>
          <p className="field-error" role="alert">
            {t('updates.checkFailed')}
          </p>
          <button type="button" className="btn" onClick={handleCheck}>
            {t('update.retry')}
          </button>
        </div>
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
