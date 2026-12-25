/** Cài đặt › Chung: bật tắt thông báo Windows cho cảnh báo "Cần xử lý". Bấm là áp ngay, không cần Lưu. */
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

export function AlertToastSetting() {
  const { t } = useTranslation()
  const hintId = useId()
  const [enabled, setEnabled] = useState<boolean | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    void window.api
      .getAlertToasts()
      .then((value) => {
        if (!cancelled) setEnabled(value)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  const change = (next: boolean): void => {
    setFailed(false)
    void window.api
      .setAlertToasts(next)
      .then((value) => setEnabled(value))
      .catch(() => setFailed(true))
  }

  return (
    <div className="alert-toast-setting">
      <label className="check">
        <input
          type="checkbox"
          checked={enabled ?? false}
          disabled={enabled === null}
          aria-describedby={hintId}
          onChange={(event) => change(event.target.checked)}
        />
        <span>{t('alertToast.label')}</span>
      </label>
      <p className="field-hint" id={hintId}>
        {t('alertToast.hint')}
      </p>
      {failed && (
        <p className="field-error" role="alert">
          {t('alertToast.error')}
        </p>
      )}
    </div>
  )
}
