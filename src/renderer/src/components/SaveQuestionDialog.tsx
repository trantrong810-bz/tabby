import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { accountShortName } from '../../../shared/account-name'
import type { SaveStep } from '../../../shared/save-steps'
import type { Account, SaveAnswers, SaveCheck } from '../../../shared/types'
import { Dialog } from './Dialog'
import { TYPE_SLOT, TypeText } from './TypeText'
import type { TypeIconProps } from './TypeIcon'

export interface SaveQuestionDialogProps {
  step: Exclude<SaveStep, 'save'>
  check: SaveCheck
  /** Loại sẽ lưu (loại mới thì chỉ có tên). */
  type: TypeIconProps['type']
  /** Tài khoản `check.existing`; null nếu không có. */
  account: Account | null
  /** Đã chọn cập nhật `check.existing`. */
  updating?: boolean
  /** Đang lưu: mọi nút trả lời bị khóa, nút chính có `aria-busy`. */
  busy: boolean
  /** Lưu không được: báo trong hộp. */
  failed: boolean
  /** Câu trả lời của riêng bước này. */
  onAnswer: (answer: SaveAnswers) => void
  onCancel: () => void
}

/** Các hộp hỏi khi lưu tài khoản (ô 11, 12, 14, 18 của flow). Task 3. */
export function SaveQuestionDialog({
  step,
  check,
  type,
  account,
  updating = false,
  busy,
  failed,
  onAnswer,
  onCancel,
}: SaveQuestionDialogProps) {
  const { t } = useTranslation()

  let title: string
  let heading: ReactNode
  let content: ReactNode
  if (step === 'signedOut') {
    title = t('saveAccount.signedOutTitle', { type: type.name })
    heading = <TypeText text={t('saveAccount.signedOutTitle', { type: TYPE_SLOT })} type={type} />
    content = <p>{t('saveAccount.signedOut')}</p>
  } else if (step === 'askSignIn') {
    title = t('saveAccount.askSignInTitle')
    content = <p>{t('saveAccount.askSignIn')}</p>
  } else if (step === 'askExisting') {
    title = t('saveAccount.existingTitle')
    const id = check.existing?.accountId ?? 0
    const name = account ? accountShortName(account) : `#${id}`
    const text = check.existing?.open
      ? t('saveAccount.existingOpen', { type: TYPE_SLOT, name, id })
      : t('saveAccount.existing', { type: TYPE_SLOT, name, id })
    content = (
      <p>
        <TypeText text={text} type={type} />
      </p>
    )
  } else {
    title = t('saveAccount.moveTitle')
    content = (
      <p>
        {updating && check.existing?.open
          ? t('saveAccount.moveOpen', { id: check.existing.accountId })
          : t('saveAccount.move')}
      </p>
    )
  }

  const answers: { label: string; value: SaveAnswers }[] = []
  if (step === 'askSignIn') {
    answers.push({ label: t('saveAccount.saveAnyway'), value: { signIn: true } })
  } else if (step === 'askExisting') {
    answers.push({ label: t('saveAccount.saveNew'), value: { account: 'new' } })
    if (check.existing) {
      const { accountId } = check.existing
      answers.push({
        label: t('saveAccount.update', { id: accountId }),
        value: { account: accountId },
      })
    }
  } else if (step === 'askMove') {
    answers.push({ label: t('saveAccount.saveMove'), value: { move: true } })
  }

  const footer =
    step === 'signedOut' ? (
      <button type="button" className="btn btn-primary" onClick={onCancel}>
        {t('common.close')}
      </button>
    ) : (
      <>
        <button type="button" className="btn" onClick={onCancel}>
          {t('common.cancel')}
        </button>
        {answers.map((answer, index) => {
          const primary = index === answers.length - 1
          return (
            <button
              key={answer.label}
              type="button"
              className={primary ? 'btn btn-primary' : 'btn'}
              disabled={busy}
              aria-busy={primary && busy ? true : undefined}
              onClick={() => onAnswer(answer.value)}
            >
              {answer.label}
            </button>
          )
        })}
      </>
    )

  return (
    <Dialog title={title} heading={heading} onClose={onCancel} footer={footer}>
      {content}
      {failed && (
        <p className="field-error" role="alert">
          {t('saveAccount.failed')}
        </p>
      )}
    </Dialog>
  )
}
