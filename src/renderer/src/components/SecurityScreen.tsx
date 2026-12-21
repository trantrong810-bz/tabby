import { useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { VaultStatus } from '../../../shared/types'
import { PIN_LENGTH, PinInput } from './PinInput'

export interface SecurityScreenProps {
  status: VaultStatus
  /** Gọi với trạng thái mới từ main sau khi lưu tự khóa, đổi PIN, bật/tắt mở bằng 3 tên. */
  onStatus: (status: VaultStatus) => void
}

type PinStep = 'old' | 'new' | 'confirm'
type EnableStep = 'new' | 'confirm'

/**
 * Màn "Bảo mật".
 * - <section className="security-screen">, <h2>{t('security.title')}</h2>.
 * - Đổi mã PIN (<form aria-label={t('security.pinTitle')}>, <h3> cùng chữ): dùng chung ô 6 số
 *   (PinInput) qua ba bước: PIN hiện tại → PIN mới → nhập lại PIN mới (nhãn bước t('security.step*')).
 *   Nút t('lock.next') ở hai bước đầu, t('security.pinChange') ở bước cuối. Hai lần PIN mới khác nhau →
 *   t('lock.mismatch'), quay lại bước PIN mới. window.api.changePin(cũ, mới): true → về bước đầu,
 *   t('security.pinChanged') (role="status"); false → t('security.wrongOld') và quay lại bước đầu.
 * - Tự khóa: ô số phút (0–1440), nút t('security.autoLockSave').
 * - Công tắc mở khóa tạm bằng 3 tên đăng nhập.
 * - Ô "Dùng mã PIN" (quyết định 2026-12-21, mẫu docs/design/pin-tuy-chon/): bỏ chọn → cảnh báo, nhập PIN
 *   hiện tại, "Tắt mã PIN" / "Giữ mã PIN". Không dùng PIN thì ẩn đổi PIN, tự khóa, 3 tên; có nút
 *   "Bật mã PIN" → PIN mới → nhập lại.
 */
export function SecurityScreen({ status, onStatus }: SecurityScreenProps) {
  const { t } = useTranslation()
  const [step, setStep] = useState<PinStep>('old')
  const [pinValue, setPinValue] = useState('')
  const [oldPin, setOldPin] = useState('')
  const [newPin, setNewPin] = useState('')
  const [pinError, setPinError] = useState<string | null>(null)
  const [pinChanged, setPinChanged] = useState(false)
  const [pinBusy, setPinBusy] = useState(false)
  const [autoLock, setAutoLock] = useState(String(status.autoLockMinutes))
  const [autoLockError, setAutoLockError] = useState<string | null>(null)
  const [autoLockSaved, setAutoLockSaved] = useState(false)
  // Tắt PIN: đang hỏi PIN hiện tại.
  const [disabling, setDisabling] = useState(false)
  // Bật PIN: bước đang nhập (null = chưa bắt đầu).
  const [enableStep, setEnableStep] = useState<EnableStep | null>(null)
  const [switchPin, setSwitchPin] = useState('')
  const [enableFirst, setEnableFirst] = useState('')
  const [switchError, setSwitchError] = useState<string | null>(null)
  const [switchBusy, setSwitchBusy] = useState(false)
  const [switchDone, setSwitchDone] = useState<string | null>(null)
  const [switchAttempt, setSwitchAttempt] = useState(0)

  function resetSwitch() {
    setDisabling(false)
    setEnableStep(null)
    setSwitchPin('')
    setEnableFirst('')
    setSwitchError(null)
  }

  function toggleUsePin(checked: boolean) {
    setSwitchDone(null)
    resetSwitch()
    if (status.pinEnabled && !checked) setDisabling(true)
    if (!status.pinEnabled && checked) setEnableStep('new')
  }

  async function submitSwitch() {
    if (switchBusy || switchPin.length !== PIN_LENGTH) return
    setSwitchError(null)
    if (disabling) {
      setSwitchBusy(true)
      try {
        const result = await window.api.disablePin(switchPin)
        if (result.ok) {
          resetSwitch()
          setSwitchDone(t('security.disabled'))
          onStatus(result.status)
        } else {
          setSwitchError(
            result.status.retryAfterMs > 0
              ? t('security.wrongPinWait', {
                  seconds: Math.ceil(result.status.retryAfterMs / 1000),
                })
              : t('security.wrongPin'),
          )
          setSwitchPin('')
          setSwitchAttempt((n) => n + 1)
        }
      } catch {
        setSwitchError(t('form.errorGeneric'))
      } finally {
        setSwitchBusy(false)
      }
      return
    }
    if (enableStep === 'new') {
      setEnableFirst(switchPin)
      setSwitchPin('')
      setEnableStep('confirm')
      return
    }
    if (switchPin !== enableFirst) {
      setSwitchError(t('lock.mismatch'))
      setSwitchPin('')
      setEnableFirst('')
      setEnableStep('new')
      return
    }
    setSwitchBusy(true)
    try {
      const next = await window.api.enablePin(switchPin)
      resetSwitch()
      setSwitchDone(t('security.enabled'))
      onStatus(next)
    } catch {
      setSwitchError(t('form.errorGeneric'))
    } finally {
      setSwitchBusy(false)
    }
  }

  function onSwitchSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void submitSwitch()
  }

  function resetPinFlow() {
    setStep('old')
    setPinValue('')
    setOldPin('')
    setNewPin('')
  }

  async function nextPinStep() {
    if (pinBusy || pinValue.length !== PIN_LENGTH) return
    setPinError(null)
    setPinChanged(false)
    if (step === 'old') {
      setOldPin(pinValue)
      setPinValue('')
      setStep('new')
      return
    }
    if (step === 'new') {
      setNewPin(pinValue)
      setPinValue('')
      setStep('confirm')
      return
    }
    if (pinValue !== newPin) {
      setPinError(t('lock.mismatch'))
      setPinValue('')
      setNewPin('')
      setStep('new')
      return
    }
    setPinBusy(true)
    try {
      const ok = await window.api.changePin(oldPin, newPin)
      resetPinFlow()
      if (ok) setPinChanged(true)
      else setPinError(t('security.wrongOld'))
      onStatus(await window.api.getVaultStatus())
    } catch {
      setPinError(t('form.errorGeneric'))
    } finally {
      setPinBusy(false)
    }
  }

  async function saveAutoLock() {
    setAutoLockSaved(false)
    const trimmed = autoLock.trim()
    const minutes = trimmed === '' ? Number.NaN : Number(trimmed)
    if (!Number.isInteger(minutes) || minutes < 0 || minutes > 1440) {
      setAutoLockError(t('security.autoLockInvalid'))
      return
    }
    setAutoLockError(null)
    try {
      const next = await window.api.setAutoLockMinutes(minutes)
      onStatus(next)
      setAutoLockSaved(true)
    } catch {
      setAutoLockError(t('form.errorGeneric'))
    }
  }

  async function toggleUsernameUnlock(enabled: boolean) {
    try {
      onStatus(await window.api.setUsernameUnlock(enabled))
    } catch {
      // Không đổi được; giữ nguyên trạng thái hiện tại.
    }
  }

  function onPinSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void nextPinStep()
  }

  function onAutoLockSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void saveAutoLock()
  }

  function usePinSection() {
    const inFlow = disabling || enableStep !== null
    const flowLabel = disabling
      ? t('security.disableStep')
      : enableStep === 'new'
        ? t('security.stepNew')
        : t('security.stepConfirm')
    return (
      <form
        className="use-pin"
        aria-label={t('security.usePin')}
        noValidate
        onSubmit={onSwitchSubmit}
      >
        <label className="use-pin-switch">
          <input
            type="checkbox"
            checked={status.pinEnabled ? !disabling : enableStep !== null}
            disabled={switchBusy || (status.pinEnabled && !status.canDisablePin)}
            onChange={(event) => toggleUsePin(event.target.checked)}
          />
          {t('security.usePin')}
        </label>
        {status.pinEnabled && !disabling && (
          <p className="hint">
            {status.canDisablePin ? t('security.usePinHint') : t('security.noOsKey')}
          </p>
        )}
        {!status.pinEnabled && !inFlow && (
          <>
            <p className="hint">{t('security.offHint')}</p>
            <p className="notice notice-warning">{t('security.offWarning')}</p>
            <button type="button" className="btn btn-primary" onClick={() => toggleUsePin(true)}>
              {t('security.enable')}
            </button>
            <p className="hint">{t('security.enableHint')}</p>
          </>
        )}
        {disabling && <p className="notice notice-warning">{t('security.disableWarning')}</p>}
        {inFlow && (
          <>
            <p id="use-pin-step" className="use-pin-step">
              {flowLabel}
            </p>
            <PinInput
              key={`${disabling ? 'off' : enableStep}-${switchAttempt}`}
              id="use-pin"
              label={flowLabel}
              value={switchPin}
              onChange={setSwitchPin}
              autoFocus
              disabled={switchBusy}
              invalid={Boolean(switchError)}
              describedBy={switchError ? 'use-pin-error' : 'use-pin-step'}
            />
            {switchError && (
              <p id="use-pin-error" role="alert" className="field-error">
                {switchError}
              </p>
            )}
            <div className="use-pin-actions">
              <button
                type="submit"
                className={disabling ? 'btn btn-danger' : 'btn btn-primary'}
                disabled={switchBusy || switchPin.length !== PIN_LENGTH}
                aria-busy={switchBusy || undefined}
              >
                {disabling
                  ? t('security.disable')
                  : enableStep === 'new'
                    ? t('lock.next')
                    : t('security.enable')}
              </button>
              {disabling && (
                <button type="button" className="btn" disabled={switchBusy} onClick={resetSwitch}>
                  {t('security.keep')}
                </button>
              )}
            </div>
          </>
        )}
        {switchDone && (
          <p role="status" className="notice notice-success">
            {switchDone}
          </p>
        )}
      </form>
    )
  }

  const stepLabel =
    step === 'old'
      ? t('security.stepOld')
      : step === 'new'
        ? t('security.stepNew')
        : t('security.stepConfirm')

  return (
    <section className="security-screen">
      <h2>{t('security.title')}</h2>

      {usePinSection()}

      {status.pinEnabled && !disabling && (
        <>
          <hr className="settings-separator" />
          <form
            className="pin-change"
            aria-label={t('security.pinTitle')}
            noValidate
            onSubmit={onPinSubmit}
          >
            <h3>{t('security.pinTitle')}</h3>
            <p className="hint">{t('security.pinHint')}</p>
            <p id="security-pin-step">{stepLabel}</p>
            <PinInput
              key={step}
              id="security-pin"
              label={stepLabel}
              value={pinValue}
              onChange={setPinValue}
              disabled={pinBusy}
              invalid={Boolean(pinError)}
              describedBy={pinError ? 'security-pin-error' : 'security-pin-step'}
            />
            <button
              type="submit"
              className="primary"
              disabled={pinBusy || pinValue.length !== PIN_LENGTH}
              aria-busy={pinBusy || undefined}
            >
              {step === 'confirm' ? t('security.pinChange') : t('lock.next')}
            </button>
            {pinError && (
              <p id="security-pin-error" role="alert" className="field-error">
                {pinError}
              </p>
            )}
            {pinChanged && <p role="status">{t('security.pinChanged')}</p>}
          </form>

          <form noValidate onSubmit={onAutoLockSubmit}>
            <label>
              {t('security.autoLock')}
              <input
                type="number"
                min={0}
                max={1440}
                value={autoLock}
                onChange={(event) => setAutoLock(event.target.value)}
              />
            </label>
            <button type="submit">{t('security.autoLockSave')}</button>
            {autoLockError && (
              <p role="alert" className="field-error">
                {autoLockError}
              </p>
            )}
            {autoLockSaved && <p role="status">{t('security.autoLockSaved')}</p>}
          </form>

          <label className="inline">
            <input
              type="checkbox"
              checked={status.usernameUnlock}
              onChange={(event) => void toggleUsernameUnlock(event.target.checked)}
            />
            {t('security.usernameUnlock')}
          </label>
          <p className="hint">{t('security.usernameUnlockHint')}</p>
        </>
      )}
    </section>
  )
}
