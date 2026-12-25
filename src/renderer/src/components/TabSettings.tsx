import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react'
import { useTranslation } from 'react-i18next'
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
 * Mục Cài đặt "Tab và RAM": ngủ sau X phút, đóng sau Y phút (> X), trần RAM theo % RAM máy,
 * chu kỳ luân phiên. Kiểm tra ngay trên form (cùng giới hạn với main). Không còn nút Lưu: rời ô
 * (onBlur) hoặc bấm Enter trong ô thì lưu ngay, chỉ gọi window.api.setTabLifecycle khi các giá
 * trị hợp lệ và khác giá trị đang lưu. Ô sai báo lỗi (role="alert", aria-invalid); cặp ngủ/đóng
 * sai thì cả hai giữ giá trị đang lưu. "Đã lưu" hiện ngay dưới ô vừa lưu, mất khi gõ tiếp.
 */
export function TabSettings({ totalSystemKB }: TabSettingsProps) {
  const { t, i18n } = useTranslation()
  const baseId = useId()
  const [values, setValues] = useState<Record<Field, string> | null>(null)
  const [badFields, setBadFields] = useState<ReadonlySet<Field>>(() => new Set())
  const [failed, setFailed] = useState(false)
  const [savedField, setSavedField] = useState<Field | null>(null)
  /** Giá trị đang lưu ở main; để trong ref cho hai lần lưu liền nhau so đúng. */
  const storedRef = useRef<TabLifecycleSettings | null>(null)

  useEffect(() => {
    let cancelled = false
    void window.api
      .getTabLifecycle()
      .then((settings) => {
        if (cancelled) return
        storedRef.current = settings
        setValues(toText(settings))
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

  const commit = async (field: Field): Promise<void> => {
    const stored = storedRef.current
    if (!stored) return
    setFailed(false)
    const bad = new Set<Field>()
    const parsed: Partial<Record<Field, number>> = {}
    for (const { id } of FIELDS) {
      const text = values[id].trim()
      const n = text === '' ? Number.NaN : Number(text)
      const [min, max] = LIMITS[id]
      if (Number.isInteger(n) && n >= min && n <= max) parsed[id] = n
      else bad.add(id)
    }
    const next: TabLifecycleSettings = { ...stored }
    for (const { id } of FIELDS) {
      const n = parsed[id]
      if (n !== undefined) next[id] = n
    }
    const sleep = parsed.sleepAfterMinutes
    const close = parsed.closeAfterMinutes
    if (sleep !== undefined && close !== undefined && close <= sleep) {
      bad.add('closeAfterMinutes')
    }
    // Cặp ngủ/đóng sai (hoặc thiếu): cả hai giữ nguyên giá trị đang lưu.
    if (bad.has('sleepAfterMinutes') || bad.has('closeAfterMinutes')) {
      next.sleepAfterMinutes = stored.sleepAfterMinutes
      next.closeAfterMinutes = stored.closeAfterMinutes
    }
    setBadFields(bad)
    if (!FIELDS.some(({ id }) => next[id] !== stored[id])) return
    storedRef.current = next
    try {
      storedRef.current = await window.api.setTabLifecycle(next)
      setSavedField(field)
    } catch {
      if (storedRef.current === next) storedRef.current = stored
      setFailed(true)
    }
  }

  const revertOnEscape = (id: Field, event: KeyboardEvent<HTMLInputElement>): void => {
    if (event.key !== 'Escape' || event.nativeEvent.isComposing) return
    const stored = storedRef.current
    if (!stored || values[id] === String(stored[id])) return
    event.preventDefault()
    event.stopPropagation()
    setValues((prev) => (prev ? { ...prev, [id]: String(stored[id]) } : prev))
    setBadFields((prev) => {
      const next = new Set(prev)
      next.delete(id)
      if (id === 'sleepAfterMinutes' || id === 'closeAfterMinutes') {
        next.delete('closeAfterMinutes')
      }
      return next
    })
  }

  const capMB =
    totalSystemKB !== null
      ? formatMB((totalSystemKB * (Number(values.ramCapPercent) || 0)) / 100, i18n.language)
      : '…'

  return (
    <section className="tab-settings" aria-labelledby={`${baseId}-title`}>
      <h2 id={`${baseId}-title`}>{t('tabSettings.title')}</h2>
      <p className="field-hint">{t('tabSettings.intro')}</p>
      <div className="tab-settings-form">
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
                  setSavedField(null)
                }}
                onBlur={() => void commit(id)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') void commit(id)
                  else revertOnEscape(id, event)
                }}
              />
              {savedField === id && (
                <span className="settings-saved" role="status">
                  {t('tabSettings.saved')}
                </span>
              )}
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
      </div>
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
