import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useFocusInvalid } from '../hooks/useFocusInvalid'
import { useSettingsDirty } from './SettingsDirty'
import { SettingsFooter } from './SettingsFooter'
import type { TabLifecycleSettings } from '../../../shared/types'
import { formatMB } from '../format'

type Field = keyof TabLifecycleSettings

const LIMITS: Record<Field, [number, number]> = {
  sleepAfterMinutes: [1, 129_600],
  closeAfterMinutes: [2, 129_600],
  ramCapPercent: [10, 90],
  rotationMinutes: [1, 60],
}

const FIELDS: { id: Field; label: string; hint: string }[] = [
  { id: 'sleepAfterMinutes', label: 'tabSettings.sleepAfter', hint: 'tabSettings.sleepHint' },
  { id: 'closeAfterMinutes', label: 'tabSettings.closeAfter', hint: 'tabSettings.closeHint' },
  { id: 'ramCapPercent', label: 'tabSettings.ramCap', hint: 'tabSettings.ramCapHint' },
  { id: 'rotationMinutes', label: 'tabSettings.rotation', hint: 'tabSettings.rotationHint' },
]

export interface TabSettingsProps {
  /** RAM của máy (KB), để ghi số MB của trần; null nếu chưa đo. */
  totalSystemKB: number | null
}

/**
 * Mục Cài đặt "Tab và RAM" (GĐ 2 đợt 4): ngủ sau X phút, đóng sau Y phút (> X), trần RAM theo %
 * RAM máy, chu kỳ luân phiên. Kiểm tra ngay trên form (cùng giới hạn với main), lưu bằng
 * window.api.setTabLifecycle; mọi ô sai cùng báo lỗi (role="alert", aria-invalid). "Đã lưu" nằm cạnh nút
 * Lưu; rời mục khi chưa lưu thì hộp Cài đặt hỏi lại (sửa giao diện đợt 4, mục 9–10).
 */
export function TabSettings({ totalSystemKB }: TabSettingsProps) {
  const { t, i18n } = useTranslation()
  const baseId = useId()
  const [values, setValues] = useState<Record<Field, string> | null>(null)
  /** Giá trị đang lưu, để biết form có thay đổi chưa lưu không. */
  const [stored, setStored] = useState<Record<Field, string> | null>(null)
  const [badFields, setBadFields] = useState<ReadonlySet<Field>>(() => new Set())
  const [failed, setFailed] = useState(false)
  const [saved, setSaved] = useState(false)
  const [saving, setSaving] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const armFocusInvalid = useFocusInvalid(formRef)
  useSettingsDirty(
    values !== null && stored !== null && FIELDS.some(({ id }) => values[id] !== stored[id]),
  )

  useEffect(() => {
    let cancelled = false
    void window.api
      .getTabLifecycle()
      .then((s) => {
        if (cancelled) return
        setValues(toText(s))
        setStored(toText(s))
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  if (!values) {
    return (
      <section className="tab-settings">
        <p>{t('tabSettings.loading')}</p>
      </section>
    )
  }

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault()
    setSaved(false)
    setFailed(false)
    const bad = new Set<Field>()
    const parsed = {} as TabLifecycleSettings
    for (const { id } of FIELDS) {
      const text = values[id].trim()
      const n = text === '' ? Number.NaN : Number(text)
      const [min, max] = LIMITS[id]
      if (!Number.isInteger(n) || n < min || n > max) bad.add(id)
      else parsed[id] = n
    }
    // Ô kia đã sai thì phép so sánh không có nghĩa (undefined): chỉ báo ô đó.
    if (parsed.closeAfterMinutes <= parsed.sleepAfterMinutes) bad.add('closeAfterMinutes')
    setBadFields(bad)
    if (bad.size > 0) {
      armFocusInvalid()
      return
    }
    setSaving(true)
    try {
      const next = toText(await window.api.setTabLifecycle(parsed))
      setValues(next)
      setStored(next)
      setSaved(true)
    } catch {
      setFailed(true)
    } finally {
      setSaving(false)
    }
  }

  const capMB =
    totalSystemKB !== null
      ? formatMB((totalSystemKB * (Number(values.ramCapPercent) || 0)) / 100, i18n.language)
      : '…'

  return (
    <section className="tab-settings" aria-labelledby={`${baseId}-title`}>
      <h2 id={`${baseId}-title`}>{t('tabSettings.title')}</h2>
      <p className="field-hint">{t('tabSettings.intro')}</p>
      <form
        ref={formRef}
        id={`${baseId}-form`}
        className="tab-settings-form"
        onSubmit={(e) => void submit(e)}
        noValidate
      >
        {FIELDS.map(({ id, label, hint }) => {
          const inputId = `${baseId}-${id}`
          const invalid = badFields.has(id)
          const [min, max] = LIMITS[id]
          return (
            <div className="field" key={id}>
              <label className="field-label" htmlFor={inputId}>
                {t(label)}
              </label>
              <input
                id={inputId}
                className="input"
                type="number"
                inputMode="numeric"
                min={min}
                max={max}
                value={values[id]}
                aria-invalid={invalid || undefined}
                aria-describedby={`${inputId}-hint${invalid ? ` ${inputId}-error` : ''}`}
                onChange={(e) => {
                  setValues({ ...values, [id]: e.target.value })
                  setSaved(false)
                }}
              />
              <p className="field-hint" id={`${inputId}-hint`}>
                {t(hint, { mb: capMB })}
              </p>
              {invalid && (
                <p className="field-error" id={`${inputId}-error`} role="alert">
                  {t(`tabSettings.errors.${id}`)}
                </p>
              )}
            </div>
          )
        })}
        {failed && (
          <p className="field-error" role="alert">
            {t('tabSettings.errors.generic')}
          </p>
        )}
        <SettingsFooter>
          <span className="settings-saved" role="status">
            {saved && t('tabSettings.saved')}
          </span>
          <button
            type="submit"
            form={`${baseId}-form`}
            className="btn btn-primary"
            aria-busy={saving || undefined}
          >
            {t('tabSettings.save')}
          </button>
        </SettingsFooter>
      </form>
    </section>
  )
}

function toText(s: TabLifecycleSettings): Record<Field, string> {
  return {
    sleepAfterMinutes: String(s.sleepAfterMinutes),
    closeAfterMinutes: String(s.closeAfterMinutes),
    ramCapPercent: String(s.ramCapPercent),
    rotationMinutes: String(s.rotationMinutes),
  }
}
