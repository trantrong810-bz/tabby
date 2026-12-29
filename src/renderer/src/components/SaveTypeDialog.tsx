import { useId, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { AccountType, SaveTarget } from '../../../shared/types'
import { Dialog } from './Dialog'
import { Field } from './Field'
import { IconSelect } from './IconSelect'
import { typeOptions } from './icon-options'

export interface SaveTypeDialogProps {
  types: AccountType[]
  /** Các loại cùng khớp địa chỉ (từ 2): chỉ chọn trong đó, không tạo loại mới. Rỗng: trang lạ. Task 3. */
  matches: AccountType[]
  /** Địa chỉ trang sắp lưu (http/https). */
  url: string
  /** Lưu vào loại có sẵn (`typeId`) hoặc loại mới; ném lỗi nếu không lưu được. */
  onSave: (target: SaveTarget) => Promise<void>
  onCancel: () => void
}

const NEW_TYPE = 'new'

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return url
  }
}

function siteOrigin(url: string): string {
  try {
    return `${new URL(url).origin}/`
  } catch {
    return url
  }
}

/** Hỏi loại khi địa chỉ trang không thuộc loại tài khoản nào. */
export function SaveTypeDialog({ types, matches, url, onSave, onCancel }: SaveTypeDialogProps) {
  const { t } = useTranslation()
  const selectId = useId()
  const nameId = useId()
  const host = hostOf(url)
  const several = matches.length > 0
  const [selection, setSelection] = useState(() => {
    const first = matches[0]
    return first ? String(first.id) : NEW_TYPE
  })
  const [name, setName] = useState(host)
  const [nameError, setNameError] = useState(false)
  const [failed, setFailed] = useState(false)
  const [saving, setSaving] = useState(false)

  const submit = async (target: SaveTarget): Promise<void> => {
    setSaving(true)
    try {
      await onSave(target)
    } catch {
      setFailed(true)
    } finally {
      setSaving(false)
    }
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    setFailed(false)
    if (selection !== NEW_TYPE) {
      void submit({ typeId: Number(selection) })
      return
    }
    const trimmed = name.trim()
    if (!trimmed) {
      setNameError(true)
      return
    }
    void submit({ name: trimmed, homeUrl: siteOrigin(url) })
  }

  const options = several
    ? typeOptions(matches)
    : [{ value: NEW_TYPE, label: t('saveAccount.newType') }, ...typeOptions(types)]

  return (
    <Dialog
      title={t('saveAccount.title')}
      onClose={onCancel}
      onSubmit={handleSubmit}
      noValidate
      bodyClassName="form-fields"
      footer={
        <>
          <button type="button" className="btn" onClick={onCancel}>
            {t('common.cancel')}
          </button>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={saving}
            aria-busy={saving || undefined}
          >
            {t('saveAccount.button')}
          </button>
        </>
      }
    >
      <p>
        {several
          ? t('saveAccount.several', { count: matches.length, host })
          : t('saveAccount.message', { host })}
      </p>
      <Field id={selectId} label={t('saveAccount.type')}>
        <IconSelect
          value={selection}
          options={options}
          onChange={(event) => setSelection(event.target.value)}
        />
      </Field>
      {!several && selection === NEW_TYPE && (
        <Field
          id={nameId}
          label={t('saveAccount.newTypeName')}
          error={nameError ? t('saveAccount.nameRequired') : null}
        >
          <input
            type="text"
            value={name}
            onChange={(event) => {
              setName(event.target.value)
              setNameError(false)
            }}
            autoComplete="off"
            spellCheck={false}
          />
        </Field>
      )}
      {failed && (
        <p className="field-error" role="alert">
          {t('saveAccount.failed')}
        </p>
      )}
    </Dialog>
  )
}
