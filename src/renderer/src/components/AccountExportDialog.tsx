import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { AccountExportResult } from '../../../shared/ipc-contract'
import { Dialog } from './Dialog'
import { PIN_LENGTH, PinInput } from './PinInput'

type SavedResult = Extract<AccountExportResult, { status: 'saved' }>

export interface AccountExportDialogProps {
  /** Tài khoản cần xuất, theo thứ tự đang hiện trên bảng. */
  ids: readonly number[]
  /** 'selected': các hàng đang chọn; 'shown': mọi hàng đang hiện theo bộ lọc. */
  scope: 'selected' | 'shown'
  /** false khi không dùng mã PIN: chỉ xác nhận, không hỏi PIN (như xuất proxy). */
  pinEnabled?: boolean
  onClose: () => void
  onSaved: (result: SavedResult) => void
}

/**
 * Xuất tài khoản ra CSV khuôn file nhập, có mật khẩu chữ thường và cookie (chủ dự án chốt 2026-12-22,
 * docs/plans/xuat-tai-khoan.md). Dùng PIN thì phải nhập PIN; PIN đúng thì hộp lưu file của Windows mở.
 * Giao diện chỉ gửi ID và PIN; main đọc mật khẩu, cookie và ghi file.
 */
export function AccountExportDialog({
  ids,
  scope,
  pinEnabled = true,
  onClose,
  onSaved,
}: AccountExportDialogProps) {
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
      const result = await window.api.exportAccountsFile([...ids], value)
      if (result.status === 'saved') onSaved(result)
      else if (result.status === 'canceled') onClose()
      else {
        setError(
          result.retryAfterMs > 0
            ? t('accountExport.wrongPinWait', { seconds: Math.ceil(result.retryAfterMs / 1000) })
            : t('accountExport.wrongPin'),
        )
        setPin('')
        setAttempt((n) => n + 1)
      }
    } catch {
      setError(t('accountExport.failed'))
    } finally {
      setBusy(false)
    }
  }

  const submit = (event: FormEvent): void => {
    event.preventDefault()
    void run(pinEnabled ? pin : null)
  }

  const count = ids.length
  return (
    <Dialog
      title={t('accountExport.title')}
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
            {t('accountExport.submit')}
          </button>
        </>
      }
    >
      <p>
        {scope === 'selected'
          ? t('accountExport.scopeSelected', { count })
          : t('accountExport.scopeShown', { count })}
      </p>
      <p className="field-hint">{t('accountExport.format')}</p>
      <p className="notice notice-warning">{t('accountExport.warning')}</p>
      {pinEnabled && (
        <>
          <p id="account-export-hint">{t('accountExport.pinHint')}</p>
          <PinInput
            key={attempt}
            id="account-export-pin"
            label={t('accountExport.pinLabel')}
            value={pin}
            onChange={setPin}
            onComplete={(value) => void run(value)}
            autoFocus
            disabled={busy}
            invalid={error !== null}
            describedBy={error ? 'account-export-error' : 'account-export-hint'}
          />
        </>
      )}
      {error && (
        <p className="field-error" id="account-export-error" role="alert">
          {error}
        </p>
      )}
    </Dialog>
  )
}
