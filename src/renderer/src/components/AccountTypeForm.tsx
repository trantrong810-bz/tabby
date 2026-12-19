import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { AccountType } from '../../../shared/types'
import { Dialog } from './Dialog'
import { fieldFromError, type FormField } from './form-error'

interface AccountTypeFormProps {
  /** Có thì là sửa, không thì là thêm. */
  type?: AccountType
  onDone: () => void
  onCancel: () => void
  /**
   * Icon riêng đã được lưu ngay (chọn Lucide, tải ảnh lên, dùng icon tự động): App tải lại danh sách.
   * (ui-dot-3) Icon lưu ngay khi chọn, không chờ nút Lưu; chỉ có khi sửa loại đã có.
   */
  onIconChanged?: () => void
}

const DEFAULT_COLOR = '#4a7bd0'

export function AccountTypeForm({ type, onDone, onCancel }: AccountTypeFormProps) {
  const { t } = useTranslation()
  const [name, setName] = useState(type?.name ?? '')
  const [homeUrl, setHomeUrl] = useState(type?.homeUrl ?? 'https://')
  const [useColor, setUseColor] = useState(type ? type.color !== null : true)
  const [color, setColor] = useState(type?.color ?? DEFAULT_COLOR)
  const [error, setError] = useState<{ field: FormField | null } | null>(null)
  const [saving, setSaving] = useState(false)

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    setSaving(true)
    setError(null)
    const data = { name, homeUrl, color: useColor ? color : null }
    try {
      if (type) await window.api.updateAccountType(type.id, data)
      else await window.api.createAccountType(data)
      onDone()
    } catch (err) {
      setError({ field: fieldFromError(err) })
    } finally {
      setSaving(false)
    }
  }

  const fieldError = (field: FormField) =>
    error?.field === field ? (
      <p className="field-error" role="alert">
        {t(`form.errors.${field}`)}
      </p>
    ) : null

  return (
    <Dialog title={type ? t('type.editTitle') : t('type.addTitle')} onClose={onCancel}>
      <form className="form" onSubmit={(e) => void submit(e)} noValidate>
        <label>
          {t('form.typeName')}
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            maxLength={100}
            autoComplete="off"
          />
        </label>
        {fieldError('name')}
        <label>
          {t('form.homeUrl')}
          <input
            type="url"
            value={homeUrl}
            onChange={(e) => setHomeUrl(e.target.value)}
            required
            autoComplete="off"
            spellCheck={false}
          />
        </label>
        {fieldError('homeUrl')}
        <div className="color-field">
          <label className="inline">
            <input
              type="checkbox"
              checked={useColor}
              onChange={(e) => setUseColor(e.target.checked)}
            />
            {t('form.useColor')}
          </label>
          <input
            type="color"
            aria-label={t('form.color')}
            value={color}
            disabled={!useColor}
            onChange={(e) => setColor(e.target.value)}
          />
        </div>
        {fieldError('color')}
        {error && error.field === null && (
          <p className="field-error" role="alert">
            {t('form.errorGeneric')}
          </p>
        )}
        <div className="form-actions">
          <button type="button" onClick={onCancel}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="primary" disabled={saving}>
            {t('common.save')}
          </button>
        </div>
      </form>
    </Dialog>
  )
}
