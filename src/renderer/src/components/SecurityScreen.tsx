import { useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { VaultStatus } from '../../../shared/types'
import { SecurityPinDialog, type PinDialogMode } from './SecurityPinDialog'

export interface SecurityScreenProps {
  status: VaultStatus
  /** Gọi với trạng thái mới từ main sau khi lưu tự khóa, đổi PIN, bật/tắt mã PIN, bật/tắt mở bằng 3 tên. */
  onStatus: (status: VaultStatus) => void
}

/**
 * Màn "Bảo mật".
 * - Mục "Mã PIN": câu nói đang dùng hay không, và chỉ các nút cần thiết: "Đổi mã PIN" + "Tắt mã PIN"
 *   khi đang dùng (Tắt bị khóa khi Windows không giữ được khóa), "Bật mã PIN" khi không dùng.
 *   Mỗi nút mở hộp SecurityPinDialog để nhập PIN; trang không còn ô PIN nằm sẵn.
 * - Khi dùng PIN: ô "Tự khóa" lưu ngay khi rời ô hoặc bấm Enter (chỉ gọi khi hợp lệ và khác giá
 *   trị đang lưu); ô "Cho mở khóa tạm bằng 3 tên" lưu ngay khi tick, lỗi thì trả ô về như cũ.
 *   Không còn nút Lưu; mỗi lần lưu xong hiện "Đã lưu.".
 */
export function SecurityScreen({ status, onStatus }: SecurityScreenProps) {
  const { t } = useTranslation()
  const [dialog, setDialog] = useState<PinDialogMode | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [autoLock, setAutoLock] = useState(String(status.autoLockMinutes))
  const [usernameUnlock, setUsernameUnlock] = useState(status.usernameUnlock)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  /** Số phút tự khóa đang lưu ở main; để Enter rồi rời ô không lưu hai lần cùng giá trị. */
  const autoLockRef = useRef(status.autoLockMinutes)

  async function saveAutoLock(): Promise<void> {
    const trimmed = autoLock.trim()
    const minutes = trimmed === '' ? Number.NaN : Number(trimmed)
    if (!Number.isInteger(minutes) || minutes < 0 || minutes > 1440) {
      setError(t('security.autoLockInvalid'))
      return
    }
    setError(null)
    const previous = autoLockRef.current
    if (minutes === previous) return
    setSaved(false)
    autoLockRef.current = minutes
    try {
      const next = await window.api.setAutoLockMinutes(minutes)
      autoLockRef.current = next.autoLockMinutes
      onStatus(next)
      setSaved(true)
    } catch {
      autoLockRef.current = previous
      setError(t('form.errorGeneric'))
    }
  }

  async function changeUsernameUnlock(value: boolean): Promise<void> {
    const previous = usernameUnlock
    setError(null)
    setSaved(false)
    setUsernameUnlock(value)
    try {
      const next = await window.api.setUsernameUnlock(value)
      autoLockRef.current = next.autoLockMinutes
      onStatus(next)
      setSaved(true)
    } catch {
      setUsernameUnlock(previous)
      setError(t('form.errorGeneric'))
    }
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void saveAutoLock()
  }

  const open = (mode: PinDialogMode): void => {
    setDone(null)
    setDialog(mode)
  }

  return (
    <section className="security-screen">
      <h2>{t('security.title')}</h2>

      <div className="security-pin" role="group" aria-labelledby="security-pin-title">
        <h3 id="security-pin-title">{t('security.pinSection')}</h3>
        <p className="security-pin-state">
          {status.pinEnabled ? t('security.pinOn') : t('security.pinOff')}
        </p>
        <p className="hint">
          {status.pinEnabled
            ? status.canDisablePin
              ? t('security.usePinHint')
              : t('security.noOsKey')
            : t('security.offHint')}
        </p>
        {!status.pinEnabled && <p className="notice notice-warning">{t('security.offWarning')}</p>}
        <div className="security-pin-actions">
          {status.pinEnabled ? (
            <>
              <button type="button" className="btn" onClick={() => open('change')}>
                {t('security.pinChange')}
              </button>
              <button
                type="button"
                className="btn"
                disabled={!status.canDisablePin}
                onClick={() => open('disable')}
              >
                {t('security.disable')}
              </button>
            </>
          ) : (
            <button type="button" className="btn btn-primary" onClick={() => open('enable')}>
              {t('security.enable')}
            </button>
          )}
        </div>
        {done && (
          <p role="status" className="notice notice-success">
            {done}
          </p>
        )}
      </div>

      {status.pinEnabled && (
        <>
          <hr className="settings-separator" />
          <form id="security-form" className="form" noValidate onSubmit={onSubmit}>
            <div className="field">
              <label className="field-label" htmlFor="security-auto-lock">
                {t('security.autoLock')}
              </label>
              <input
                id="security-auto-lock"
                className="input security-auto-lock"
                type="number"
                min={0}
                max={1440}
                value={autoLock}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? 'security-form-error' : undefined}
                onChange={(event) => {
                  setSaved(false)
                  setAutoLock(event.target.value)
                }}
                onBlur={() => void saveAutoLock()}
                onKeyDown={(event) => {
                  if (event.key !== 'Escape' || event.nativeEvent.isComposing) return
                  if (autoLock === String(status.autoLockMinutes)) return
                  event.preventDefault()
                  event.stopPropagation()
                  setAutoLock(String(status.autoLockMinutes))
                  setError(null)
                }}
              />
            </div>
            <label className="inline">
              <input
                type="checkbox"
                checked={usernameUnlock}
                onChange={(event) => void changeUsernameUnlock(event.target.checked)}
              />
              {t('security.usernameUnlock')}
            </label>
            <p className="hint">{t('security.usernameUnlockHint')}</p>
            {error && (
              <p id="security-form-error" role="alert" className="field-error">
                {error}
              </p>
            )}
            {saved && (
              <p role="status" className="notice notice-success">
                {t('security.autoLockSaved')}
              </p>
            )}
          </form>
        </>
      )}

      {dialog && (
        <SecurityPinDialog
          mode={dialog}
          onClose={() => setDialog(null)}
          onDone={(next, message) => {
            setDialog(null)
            setDone(message)
            setAutoLock(String(next.autoLockMinutes))
            setUsernameUnlock(next.usernameUnlock)
            autoLockRef.current = next.autoLockMinutes
            onStatus(next)
          }}
        />
      )}
    </section>
  )
}
