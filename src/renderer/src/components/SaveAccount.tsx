import { Fragment, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { nextSaveStep, type SaveStep } from '../../../shared/save-steps'
import type {
  Account,
  AccountType,
  SaveAnswers,
  SaveCheck,
  SaveResult,
  SaveTarget,
  TabState,
} from '../../../shared/types'
import { SaveQuestionDialog } from './SaveQuestionDialog'
import { SaveTypeDialog } from './SaveTypeDialog'
import { TypeIcon, type TypeIconProps } from './TypeIcon'
import { TYPE_SLOT } from './TypeText'

export interface SaveAccountProps {
  /** Trình duyệt đang xem, của tài khoản hoặc "Trống". */
  tab: TabState
  types: AccountType[]
  accounts: Account[]
  /** Vừa lưu xong (có thể kèm loại mới): App tải lại dữ liệu. */
  onSaved: (result: SaveResult) => void
  /** Hộp hỏi mở/đóng (App ẩn trang web để không che). */
  onPopupChange?: (open: boolean) => void
}

type QuestionStep = Exclude<SaveStep, 'save'>

const NEW_TYPE_ICON: TypeIconProps['type'] = { name: '', icon: null, autoIcon: null }

interface SaveAccountBodyProps {
  tabId: number
  pageId: number
  url: string
  typeIds: number[]
  types: AccountType[]
  accounts: Account[]
  onSaved: (result: SaveResult) => void
  onPopupChange?: (open: boolean) => void
}

/** Nút "Lưu tài khoản" của trang đang xem, chỉ hiện khi trang chưa thuộc tài khoản nào. Task 4. */
export function SaveAccount({ tab, types, accounts, onSaved, onPopupChange }: SaveAccountProps) {
  const page = tab.pages.find((item) => item.id === tab.activePageId)
  const save = page ? tab.pageSaves[page.id] : undefined
  if (!page || !save || save.kind !== 'unsaved') return null
  return (
    <SaveAccountBody
      key={`${tab.id}:${page.id}`}
      tabId={tab.id}
      pageId={page.id}
      url={page.url}
      typeIds={save.typeIds}
      types={types}
      accounts={accounts}
      onSaved={onSaved}
      onPopupChange={onPopupChange}
    />
  )
}

function SaveAccountBody({
  tabId,
  pageId,
  url,
  typeIds,
  types,
  accounts,
  onSaved,
  onPopupChange,
}: SaveAccountBodyProps) {
  const { t } = useTranslation()
  const [choosingType, setChoosingType] = useState(false)
  const [questionStep, setQuestionStep] = useState<QuestionStep | null>(null)
  const [target, setTarget] = useState<SaveTarget | null>(null)
  const [check, setCheck] = useState<SaveCheck | null>(null)
  const [answers, setAnswers] = useState<SaveAnswers>({})
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const [error, setError] = useState(false)

  const popupOpen = choosingType || questionStep !== null
  const onPopupChangeRef = useRef(onPopupChange)
  useEffect(() => {
    onPopupChangeRef.current = onPopupChange
  })
  useEffect(() => {
    if (!popupOpen) return
    onPopupChangeRef.current?.(true)
    return () => onPopupChangeRef.current?.(false)
  }, [popupOpen])

  const matched = typeIds
    .map((id) => types.find((item) => item.id === id))
    .filter((item): item is AccountType => item !== undefined)
  const single = matched.length === 1 ? matched[0] : null

  const reset = (): void => {
    setChoosingType(false)
    setQuestionStep(null)
    setTarget(null)
    setCheck(null)
    setAnswers({})
    setFailed(false)
  }

  const handleClick = async (): Promise<void> => {
    setError(false)
    setFailed(false)
    if (!single) {
      setChoosingType(true)
      return
    }
    const nextTarget: SaveTarget = { typeId: single.id }
    setBusy(true)
    try {
      const nextCheck = await window.api.checkSaveAccount(tabId, pageId, nextTarget)
      const step = nextSaveStep(nextCheck, {})
      setTarget(nextTarget)
      setCheck(nextCheck)
      setAnswers({})
      if (step === 'save') {
        const result = await window.api.saveAccountFromPage(tabId, pageId, nextTarget, {})
        reset()
        onSaved(result)
      } else {
        setQuestionStep(step)
      }
    } catch {
      setError(true)
    } finally {
      setBusy(false)
    }
  }

  const handleTypeSave = async (nextTarget: SaveTarget): Promise<void> => {
    setError(false)
    setFailed(false)
    setBusy(true)
    try {
      const nextCheck = await window.api.checkSaveAccount(tabId, pageId, nextTarget)
      const step = nextSaveStep(nextCheck, {})
      setTarget(nextTarget)
      setCheck(nextCheck)
      setAnswers({})
      if (step === 'save') {
        const result = await window.api.saveAccountFromPage(tabId, pageId, nextTarget, {})
        reset()
        onSaved(result)
      } else {
        setChoosingType(false)
        setQuestionStep(step)
      }
    } finally {
      setBusy(false)
    }
  }

  const handleAnswer = async (answer: SaveAnswers): Promise<void> => {
    if (!target || !check) return
    const merged: SaveAnswers = { ...answers, ...answer }
    setAnswers(merged)
    setFailed(false)
    const step = nextSaveStep(check, merged)
    if (step !== 'save') {
      setQuestionStep(step)
      return
    }
    setBusy(true)
    try {
      const result = await window.api.saveAccountFromPage(tabId, pageId, target, merged)
      reset()
      onSaved(result)
    } catch {
      setFailed(true)
    } finally {
      setBusy(false)
    }
  }

  const saveType: TypeIconProps['type'] | null =
    target === null
      ? null
      : 'typeId' in target
        ? (types.find((item) => item.id === target.typeId) ?? NEW_TYPE_ICON)
        : { ...NEW_TYPE_ICON, name: target.name }
  const existingId = check?.existing?.accountId
  const account =
    existingId === undefined ? null : (accounts.find((item) => item.id === existingId) ?? null)
  const label = single ? t('saveAccount.buttonFor', { type: single.name }) : null

  return (
    <div className="save-account">
      <button
        type="button"
        className="btn btn-primary btn-sm"
        disabled={busy}
        aria-busy={busy || undefined}
        title={label ?? undefined}
        aria-label={label ?? undefined}
        onClick={() => void handleClick()}
      >
        {single ? (
          <>
            <TypeIcon type={single} />
            <span className="save-account-full">
              {t('saveAccount.buttonFor', { type: TYPE_SLOT })
                .split(TYPE_SLOT)
                .map((part, index) => (
                  <Fragment key={index}>
                    {index > 0 && <span className="save-account-type">{single.name}</span>}
                    {part}
                  </Fragment>
                ))}
            </span>
            <span className="save-account-short">{t('saveAccount.button')}</span>
          </>
        ) : (
          t('saveAccount.button')
        )}
      </button>
      {error && (
        <span role="alert" className="save-account-error">
          {t('saveAccount.failed')}
        </span>
      )}
      {choosingType && (
        <SaveTypeDialog
          types={types}
          matches={matched}
          url={url}
          onSave={handleTypeSave}
          onCancel={reset}
        />
      )}
      {questionStep !== null && check && target && saveType && (
        <SaveQuestionDialog
          step={questionStep}
          check={check}
          type={saveType}
          account={account}
          busy={busy}
          failed={failed}
          updating={typeof answers.account === 'number'}
          onAnswer={(answer) => void handleAnswer(answer)}
          onCancel={reset}
        />
      )}
    </div>
  )
}
