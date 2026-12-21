// Hộp thoại mã PIN mở từ Cài đặt › Bảo mật (rà soát UI 2026-12-21, mục 3): trang Bảo mật chỉ có nút
// "Đổi mã PIN", "Tắt mã PIN" / "Bật mã PIN"; các bước nhập PIN nằm trong hộp này.
// Giống hộp PIN dùng chung: biểu tượng ổ khóa, tiêu đề theo bước, 6 ô số, một nút chính, không nút Hủy
// (đóng bằng X hoặc Esc vì người dùng tự mở hộp này).
import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { VaultStatus } from '../../../shared/types'
import { Dialog } from './Dialog'
import { LockIcon } from './icons'
import { PIN_LENGTH, PinInput } from './PinInput'

export type PinDialogMode = 'change' | 'disable' | 'enable'

export interface SecurityPinDialogProps {
  mode: PinDialogMode
  /** Xong việc: trạng thái mới từ main và câu báo thành công. */
  onDone: (status: VaultStatus, message: string) => void
  onClose: () => void
}

type Step = 'old' | 'new' | 'confirm'

const firstStep = (mode: PinDialogMode): Step => (mode === 'enable' ? 'new' : 'old')

export function SecurityPinDialog({ mode, onDone, onClose }: SecurityPinDialogProps) {
  const { t } = useTranslation()
  const [step, setStep] = useState<Step>(firstStep(mode))
  const [pin, setPin] = useState('')
  const [oldPin, setOldPin] = useState('')
  const [newPin, setNewPin] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [attempt, setAttempt] = useState(0)

  const title =
    mode === 'change'
      ? t('security.pinTitle')
      : mode === 'disable'
        ? t('security.disable')
        : t('security.enable')
  const stepLabel =
    mode === 'disable'
      ? t('security.disableStep')
      : step === 'old'
        ? t('security.stepOld')
        : step === 'new'
          ? t('security.stepNew')
          : t('security.stepConfirm')
  const finalStep = mode === 'disable' || step === 'confirm'
  const actionLabel = !finalStep
    ? t('lock.next')
    : mode === 'change'
      ? t('security.pinChange')
      : mode === 'disable'
        ? t('security.disable')
        : t('security.enable')

  const restart = (message: string, at: Step = firstStep(mode)): void => {
    setError(message)
    setPin('')
    setOldPin('')
    setNewPin('')
    setStep(at)
    setAttempt((n) => n + 1)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy || pin.length !== PIN_LENGTH) return
    setError(null)
    if (mode === 'disable') {
      setBusy(true)
      try {
        const result = await window.api.disablePin(pin)
        if (result.ok) {
          onDone(result.status, t('security.disabled'))
          return
        }
        restart(
          result.status.retryAfterMs > 0
            ? t('security.wrongPinWait', { seconds: Math.ceil(result.status.retryAfterMs / 1000) })
            : t('security.wrongPin'),
        )
      } catch {
        restart(t('form.errorGeneric'))
      } finally {
        setBusy(false)
      }
      return
    }
    if (step === 'old') {
      setOldPin(pin)
      setPin('')
      setStep('new')
      setAttempt((n) => n + 1)
      return
    }
    if (step === 'new') {
      setNewPin(pin)
      setPin('')
      setStep('confirm')
      setAttempt((n) => n + 1)
      return
    }
    if (pin !== newPin) {
      // Hai lần PIN mới khác nhau: nhập lại PIN mới (giữ PIN hiện tại đã nhập).
      setError(t('lock.mismatch'))
      setPin('')
      setNewPin('')
      setStep('new')
      setAttempt((n) => n + 1)
      return
    }
    setBusy(true)
    try {
      if (mode === 'change') {
        const ok = await window.api.changePin(oldPin, newPin)
        const status = await window.api.getVaultStatus()
        if (ok) onDone(status, t('security.pinChanged'))
        else restart(t('security.wrongOld'))
      } else {
        onDone(await window.api.enablePin(newPin), t('security.enabled'))
      }
    } catch {
      restart(t('form.errorGeneric'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog
      title={title}
      onClose={onClose}
      onSubmit={(event) => void submit(event)}
      noValidate
      bodyClassName="pin-dialog security-pin-dialog"
      footer={
        <button
          type="submit"
          className={mode === 'disable' ? 'btn btn-danger' : 'btn btn-primary'}
          disabled={busy || pin.length !== PIN_LENGTH}
          aria-busy={busy || undefined}
        >
          {actionLabel}
        </button>
      }
    >
      <div className="pin-dialog-icon" aria-hidden="true">
        <LockIcon />
      </div>
      {mode === 'disable' && (
        <p className="notice notice-warning">{t('security.disableWarning')}</p>
      )}
      {mode === 'enable' && <p className="hint">{t('security.enableHint')}</p>}
      <p id="security-pin-step" className="use-pin-step">
        {stepLabel}
      </p>
      <PinInput
        key={`${step}-${attempt}`}
        id="security-pin"
        label={stepLabel}
        value={pin}
        onChange={setPin}
        autoFocus
        disabled={busy}
        invalid={Boolean(error)}
        describedBy={error ? 'security-pin-error' : 'security-pin-step'}
      />
      {error && (
        <p id="security-pin-error" role="alert" className="field-error">
          {error}
        </p>
      )}
    </Dialog>
  )
}
