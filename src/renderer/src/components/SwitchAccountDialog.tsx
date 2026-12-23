import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { accountShortName } from '../../../shared/account-name'
import type { Account } from '../../../shared/types'
import { saveSwitchWarning } from '../switch-warning'
import { Dialog } from './Dialog'

export interface SwitchAccountDialogProps {
  /** Tài khoản sắp đổi sang. */
  account: Account
  /** Số tab phụ sẽ đóng (từ 1). */
  subTabs: number
  onConfirm: () => void
  onCancel: () => void
}

/** Hỏi trước khi đổi tài khoản làm đóng tab phụ; cho tick để lần sau khỏi hỏi. */
export function SwitchAccountDialog({
  account,
  subTabs,
  onConfirm,
  onCancel,
}: SwitchAccountDialogProps) {
  const { t } = useTranslation()
  const [dontRemind, setDontRemind] = useState(false)

  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    if (dontRemind) saveSwitchWarning(window.localStorage, false)
    onConfirm()
  }

  return (
    <Dialog
      title={t('switchAccount.title', { name: accountShortName(account) })}
      onClose={onCancel}
      onSubmit={submit}
      footer={
        <>
          <button type="button" className="btn" onClick={onCancel}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="btn btn-primary">
            {t('switchAccount.confirm')}
          </button>
        </>
      }
    >
      <p>{t('switchAccount.message', { count: subTabs })}</p>
      <label className="check">
        <input
          type="checkbox"
          checked={dontRemind}
          onChange={(event) => setDontRemind(event.target.checked)}
        />
        {t('switchAccount.dontRemind')}
      </label>
    </Dialog>
  )
}
