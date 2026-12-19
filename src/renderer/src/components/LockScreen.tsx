import { Fragment, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { VaultStatus } from '../../../shared/types'
import { LockIcon } from './icons'
import { PIN_LENGTH, PinInput } from './PinInput'

/** Mã PIN: đúng 6 chữ số (giống `validatePin` ở main). */
const SIX_DIGITS = /^\d{6}$/

export interface LockScreenProps {
  /** `setup`, `locked` hoặc `pin` (App không hiện màn này khi `unlocked`). */
  status: VaultStatus
  /** Gọi window.api.setupVault; trả trạng thái mới. */
  onSetup: (pin: string) => Promise<VaultStatus>
  /** Gọi window.api.unlockVault (cả khi `locked` lẫn `pin`); trả trạng thái mới. */
  onUnlock: (pin: string) => Promise<VaultStatus>
  /** Gọi window.api.unlockWithUsernames với đúng 3 tên; trả trạng thái mới. */
  onUnlockUsernames: (usernames: string[]) => Promise<VaultStatus>
  /**
   * Nền mờ (LockBackdrop) khi khóa tạm. Có thì vẽ làm con đầu tiên của `<main>` và thêm class
   * `has-backdrop` cho `<main class="lock-screen">`; không có thì nền trơn như cũ.
   */
  backdrop?: ReactNode
}

type Mode = 'pin' | 'names'

/**
 * Màn khóa che toàn bộ app: một hộp thoại PIN dùng chung (biểu tượng ổ khóa, tiêu đề,
 * dòng "Mã PIN gồm đúng 6 chữ số", 6 ô số, một nút chính). Không có nút Hủy.
 * - `setup`: tiêu đề t('lock.setupTitle'), nhập PIN rồi nhập lại (bước 2 tiêu đề t('lock.confirmTitle')),
 *   cảnh báo t('lock.setupWarning'). Hai lần khác nhau → t('lock.mismatch'), quay lại bước 1.
 *   Bấm nút / Enter mới đi tiếp.
 * - `locked`: tiêu đề t('lock.unlockTitle'), đủ 6 số là tự mở (không có nút "Mở ứng dụng").
 * - `pin` (khóa tạm): như `locked` (đủ 6 số là tự mở, không có nút "Mở ứng dụng"), thêm dòng
 *   t('lock.pinHint') và nút chuyển sang t('lock.useNames') (khi status.usernameUnlockAvailable)
 *   để mở bằng 3 tên đăng nhập.
 * - Sai: t('lock.wrong'), xóa ô. `retryAfterMs` > 0 → t('lock.wait', { seconds }) và khóa nút tới khi hết giờ.
 */
export function LockScreen({
  status,
  onSetup,
  onUnlock,
  onUnlockUsernames,
  backdrop,
}: LockScreenProps) {
  const { t } = useTranslation()
  const [pin, setPin] = useState('')
  const [firstPin, setFirstPin] = useState<string | null>(null)
  const [names, setNames] = useState<[string, string, string]>(['', '', ''])
  const [mode, setMode] = useState<Mode>('pin')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [remainingMs, setRemainingMs] = useState(status.retryAfterMs)
  const formRef = useRef<HTMLFormElement>(null)

  const isSetup = status.state === 'setup'
  const isTemporary = status.state === 'pin'
  const waiting = !isSetup && remainingMs > 0

  useEffect(() => {
    if (!waiting) return
    const id = setInterval(() => {
      setRemainingMs((prev) => Math.max(0, prev - 1000))
    }, 1000)
    return () => clearInterval(id)
  }, [waiting])

  const seconds = Math.ceil(remainingMs / 1000)
  const message = waiting ? t('lock.wait', { seconds }) : error

  function switchMode(next: Mode) {
    setMode(next)
    setError(null)
    setPin('')
    setNames(['', '', ''])
  }

  function setName(index: 0 | 1 | 2, value: string) {
    setNames((prev) => {
      const next: [string, string, string] = [prev[0], prev[1], prev[2]]
      next[index] = value
      return next
    })
  }

  function applyResult(next: VaultStatus) {
    if (next.state === 'unlocked') return
    setPin('')
    setNames(['', '', ''])
    if (next.retryAfterMs > 0) {
      setError(null)
      setRemainingMs(next.retryAfterMs)
    } else {
      setError(mode === 'names' ? t('lock.wrongNames') : t('lock.wrong'))
    }
  }

  async function run(action: () => Promise<VaultStatus>) {
    setBusy(true)
    try {
      applyResult(await action())
    } catch {
      setError(t('form.errorGeneric'))
    } finally {
      setBusy(false)
    }
  }

  async function submit(value: string) {
    if (busy || waiting) return
    setError(null)
    if (isSetup) {
      if (!SIX_DIGITS.test(value)) {
        setError(t('lock.pinInvalid'))
        return
      }
      if (firstPin === null) {
        setFirstPin(value)
        setPin('')
        return
      }
      if (value !== firstPin) {
        setFirstPin(null)
        setPin('')
        setError(t('lock.mismatch'))
        return
      }
      setBusy(true)
      try {
        await onSetup(value)
      } catch {
        setError(t('form.errorGeneric'))
      } finally {
        setBusy(false)
      }
      return
    }
    if (isTemporary && mode === 'names') {
      await run(() => onUnlockUsernames([names[0], names[1], names[2]]))
      return
    }
    if (!SIX_DIGITS.test(value)) {
      setError(t('lock.pinInvalid'))
      return
    }
    await run(() => onUnlock(value))
  }

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    void submit(pin)
  }

  const nameField = (index: 0 | 1 | 2, labelKey: string) => (
    <Fragment>
      <label htmlFor={`lock-username-${index + 1}`}>{t(labelKey)}</label>
      <input
        id={`lock-username-${index + 1}`}
        type="text"
        autoComplete="off"
        spellCheck={false}
        autoFocus={index === 0}
        value={names[index]}
        onChange={(event) => setName(index, event.target.value)}
      />
    </Fragment>
  )

  const title = isSetup
    ? firstPin === null
      ? t('lock.setupTitle')
      : t('lock.confirmTitle')
    : isTemporary && mode === 'names'
      ? t('lock.namesTitle')
      : t('lock.unlockTitle')

  const submitLabel = isSetup
    ? firstPin === null
      ? t('lock.next')
      : t('lock.create')
    : t('lock.unlock')
  const showPin = !(isTemporary && mode === 'names')
  const showSubmit = isSetup || !showPin
  const hasBackdrop = Boolean(backdrop)

  return (
    <main className={hasBackdrop ? 'lock-screen has-backdrop' : 'lock-screen'}>
      {backdrop}
      <form ref={formRef} className="lock-form pin-dialog" noValidate onSubmit={handleSubmit}>
        <div className="pin-dialog-icon" aria-hidden="true">
          <LockIcon />
        </div>
        <h1>{title}</h1>
        {showPin && <p className="pin-dialog-hint">{t('lock.pinHintDigits')}</p>}
        {isSetup && firstPin === null && (
          <p className="pin-dialog-note">{t('lock.setupWarning')}</p>
        )}
        {isTemporary && mode === 'pin' && <p className="pin-dialog-note">{t('lock.pinHint')}</p>}
        {showPin && (
          <PinInput
            key={`${status.state}-${firstPin === null ? 1 : 2}`}
            id="lock-pin"
            label={t('lock.pin')}
            value={pin}
            onChange={(next) => {
              setPin(next)
              if (error) setError(null)
            }}
            onComplete={!isSetup && showPin ? (value) => void submit(value) : undefined}
            autoFocus
            disabled={busy || waiting}
            invalid={Boolean(message)}
            describedBy={message ? 'lock-error' : undefined}
          />
        )}
        {!showPin && (
          <>
            <p className="pin-dialog-note">{t('lock.namesHint')}</p>
            {nameField(0, 'lock.username1')}
            {nameField(1, 'lock.username2')}
            {nameField(2, 'lock.username3')}
          </>
        )}
        {message && (
          <p id="lock-error" role="alert" className="field-error">
            {message}
          </p>
        )}
        {showSubmit && (
          <button
            type="submit"
            disabled={busy || waiting || (showPin && pin.length !== PIN_LENGTH)}
            aria-busy={busy || undefined}
          >
            {submitLabel}
          </button>
        )}
        {isTemporary && (
          <div className="lock-modes">
            {mode === 'names' && (
              <button type="button" onClick={() => switchMode('pin')}>
                {t('lock.usePin')}
              </button>
            )}
            {mode === 'pin' && status.usernameUnlockAvailable && (
              <button type="button" onClick={() => switchMode('names')}>
                {t('lock.useNames')}
              </button>
            )}
          </div>
        )}
      </form>
    </main>
  )
}
