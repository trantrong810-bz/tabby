import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Dialog } from './Dialog'
import { PIN_LENGTH, PinInput } from './PinInput'

export interface ProxyExportDialogProps {
  /** false khi không dùng mã PIN: chỉ xác nhận, không hỏi PIN (chủ dự án chọn 3A, 2026-12-21). */
  pinEnabled?: boolean
  onClose: () => void
  /** Đã lưu file với `count` proxy. */
  onSaved: (count: number) => void
}

/**
 * Xuất danh sách proxy ra file .txt (có mật khẩu, chữ thường): phải nhập mã PIN trước (chủ dự án
 * chốt 2026-12-21). Sau khi PIN đúng, hộp lưu file của Windows mở. Không dùng mã PIN: chỉ hiện cảnh báo
 * và nút xác nhận.
 */
export function ProxyExportDialog({ pinEnabled = true, onClose, onSaved }: ProxyExportDialogProps) {
  const { t } = useTranslation()
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  const run = async (value: string | null): Promise<void> => {
    if (busy || (value !== null && value.length !== PIN_LENGTH)) return
    setBusy(true)
    setError(null)
    try {
      const result = await window.api.exportProxiesFile(value)
      if (result.status === 'saved') onSaved(result.count)
      else if (result.status === 'canceled') onClose()
      else {
        setError(
          result.retryAfterMs > 0
            ? t('proxies.export.wrongPinWait', { seconds: Math.ceil(result.retryAfterMs / 1000) })
            : t('proxies.export.wrongPin'),
        )
        setPin('')
        setAttempt((n) => n + 1)
      }
    } catch {
      setError(t('proxies.export.failed'))
    } finally {
      setBusy(false)
    }
  }

  const submit = (event: FormEvent): void => {
    event.preventDefault()
    void run(pinEnabled ? pin : null)
  }

  return (
    <Dialog
      title={t('proxies.export.title')}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <button type="button" className="btn" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={busy || (pinEnabled && pin.length !== PIN_LENGTH)}
            aria-busy={busy || undefined}
          >
            {t('proxies.export.submit')}
          </button>
        </>
      }
    >
      <p className="notice notice-warning" id="proxy-export-warning">
        {t('proxies.export.warning')}
      </p>
      {pinEnabled && (
        <>
          <p id="proxy-export-hint">{t('proxies.export.pinHint')}</p>
          <PinInput
            key={attempt}
            id="proxy-export-pin"
            label={t('proxies.export.pinLabel')}
            value={pin}
            onChange={setPin}
            onComplete={(value) => void run(value)}
            autoFocus
            disabled={busy}
            invalid={error !== null}
            describedBy={error ? 'proxy-export-error' : 'proxy-export-hint'}
          />
        </>
      )}
      {error && (
        <p className="field-error" id="proxy-export-error" role="alert">
          {error}
        </p>
      )}
    </Dialog>
  )
}
