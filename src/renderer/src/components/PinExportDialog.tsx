import { useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Dialog } from './Dialog'
import { PIN_LENGTH, PinInput } from './PinInput'

type ExportResult<Saved> =
  Saved | { status: 'canceled' } | { status: 'wrongPin'; retryAfterMs: number }

export interface PinExportDialogProps<Saved extends { status: 'saved' }> {
  /** Tiền tố id của các phần tử trong hộp. */
  id: string
  /** Nhóm chữ trong i18n: title, submit, pinHint, pinLabel, wrongPin, wrongPinWait, failed. */
  texts: string
  pinEnabled: boolean
  /** Main kiểm PIN, mở hộp lưu file và ghi file. PIN là null khi không dùng mã PIN. */
  save: (pin: string | null) => Promise<ExportResult<Saved>>
  onSaved: (result: Saved) => void
  onClose: () => void
  /** Nói rõ file có gì, cảnh báo mật khẩu chữ thường. */
  children: ReactNode
}

/**
 * Hộp xuất file có mật khẩu: dùng PIN thì phải nhập PIN, PIN đúng thì hộp lưu file của Windows mở; không
 * dùng thì chỉ xác nhận.
 */
export function PinExportDialog<Saved extends { status: 'saved' }>({
  id,
  texts,
  pinEnabled,
  save,
  onSaved,
  onClose,
  children,
}: PinExportDialogProps<Saved>) {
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
      const result = await save(value)
      if (result.status === 'saved') onSaved(result)
      else if (result.status === 'canceled') onClose()
      else {
        setError(
          result.retryAfterMs > 0
            ? t(`${texts}.wrongPinWait`, { seconds: Math.ceil(result.retryAfterMs / 1000) })
            : t(`${texts}.wrongPin`),
        )
        setPin('')
        setAttempt((n) => n + 1)
      }
    } catch {
      setError(t(`${texts}.failed`))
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
      title={t(`${texts}.title`)}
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
            {t(`${texts}.submit`)}
          </button>
        </>
      }
    >
      {children}
      {pinEnabled && (
        <>
          <p id={`${id}-hint`}>{t(`${texts}.pinHint`)}</p>
          <PinInput
            key={attempt}
            id={`${id}-pin`}
            label={t(`${texts}.pinLabel`)}
            value={pin}
            onChange={setPin}
            onComplete={(value) => void run(value)}
            autoFocus
            disabled={busy}
            invalid={error !== null}
            describedBy={error ? `${id}-error` : `${id}-hint`}
          />
        </>
      )}
      {error && (
        <p className="field-error" id={`${id}-error`} role="alert">
          {error}
        </p>
      )}
    </Dialog>
  )
}
