import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { AccountType } from '../../../shared/types'
import { Dialog } from './Dialog'
import { IconPicker } from './IconPicker'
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

type IconError = 'uploadFailed' | 'saveFailed'

export function AccountTypeForm({ type, onDone, onCancel, onIconChanged }: AccountTypeFormProps) {
  const { t } = useTranslation()
  const [name, setName] = useState(type?.name ?? '')
  const [homeUrl, setHomeUrl] = useState(type?.homeUrl ?? 'https://')
  const [icon, setIcon] = useState<string | null>(type?.icon ?? null)
  const [autoIcon, setAutoIcon] = useState<string | null>(type?.autoIcon ?? null)
  const [iconBg, setIconBg] = useState<string | null>(type?.iconBg ?? null)
  const [iconBusy, setIconBusy] = useState(false)
  const [iconError, setIconError] = useState<IconError | null>(null)
  const [error, setError] = useState<{ field: FormField | null } | null>(null)
  const [saving, setSaving] = useState(false)

  const applyType = (next: AccountType): void => {
    setIcon(next.icon)
    setAutoIcon(next.autoIcon)
    setIconBg(next.iconBg)
  }

  // Kéo trong bảng "Màu khác…" báo màu liên tục: đổi xem trước ngay, lưu sau khi dừng 250 ms.
  const colorTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(
    () => () => {
      if (colorTimer.current) clearTimeout(colorTimer.current)
    },
    [],
  )
  const saveColor = async (color: string | null): Promise<void> => {
    if (!type) return
    setIconError(null)
    try {
      const updated = await window.api.setAccountTypeIconBg(type.id, color)
      applyType(updated)
      onIconChanged?.()
    } catch {
      setIconError('saveFailed')
    }
  }
  const changeColor = (color: string | null, debounce: boolean): void => {
    setIconBg(color)
    if (colorTimer.current) clearTimeout(colorTimer.current)
    if (!debounce) {
      void saveColor(color)
      return
    }
    colorTimer.current = setTimeout(() => void saveColor(color), 250)
  }

  const changeIcon = async (nextIcon: string | null): Promise<void> => {
    if (!type) return
    setIconBusy(true)
    setIconError(null)
    try {
      const updated = await window.api.setAccountTypeIcon(type.id, nextIcon)
      applyType(updated)
      onIconChanged?.()
    } catch {
      setIconError('saveFailed')
    } finally {
      setIconBusy(false)
    }
  }

  const uploadIcon = async (): Promise<void> => {
    if (!type) return
    setIconBusy(true)
    setIconError(null)
    try {
      const updated = await window.api.pickAccountTypeIcon(type.id)
      if (updated) {
        applyType(updated)
        onIconChanged?.()
      }
    } catch {
      setIconError('uploadFailed')
    } finally {
      setIconBusy(false)
    }
  }

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    setSaving(true)
    setError(null)
    const data = { name, homeUrl }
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
    <Dialog
      title={type ? t('type.editTitle') : t('type.addTitle')}
      onClose={onCancel}
      onSubmit={(e) => void submit(e)}
      noValidate
      bodyClassName="form"
      footer={
        <>
          <button type="button" onClick={onCancel}>
            {t('common.cancel')}
          </button>
          <button type="submit" className="primary" disabled={saving}>
            {t('common.save')}
          </button>
        </>
      }
    >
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
      {type ? (
        <IconPicker
          name={name}
          value={icon}
          autoIcon={autoIcon}
          iconBg={iconBg}
          onPickColor={changeColor}
          busy={iconBusy}
          onPickLucide={(next) => void changeIcon(next)}
          onUpload={() => void uploadIcon()}
          onReset={() => void changeIcon(null)}
        />
      ) : (
        <p className="field-hint">{t('typeIcon.afterCreate')}</p>
      )}
      {iconError && (
        <p className="field-error" role="alert">
          {t(`typeIcon.${iconError}`)}
        </p>
      )}
      {error && error.field === null && (
        <p className="field-error" role="alert">
          {t('form.errorGeneric')}
        </p>
      )}
    </Dialog>
  )
}
