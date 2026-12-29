/** Cài đặt › Chung › Khác: bấm X thì thu xuống khay. Bấm là áp ngay. */
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { AppBehavior } from '../../../shared/types'

export function BackgroundSetting() {
  const { t } = useTranslation()
  const trayHintId = useId()
  const [behavior, setBehavior] = useState<AppBehavior | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false
    void window.api
      .getAppBehavior()
      .then((value) => {
        if (!cancelled) setBehavior(value)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
  }, [])

  const change = (closeToTray: boolean): void => {
    setFailed(false)
    void window.api
      .setAppBehavior({ closeToTray })
      .then((value) => setBehavior(value))
      .catch(() => setFailed(true))
  }

  return (
    <>
      <div className="alert-toast-setting">
        <label className="check">
          <input
            type="checkbox"
            checked={behavior?.closeToTray ?? false}
            disabled={behavior === null}
            aria-describedby={trayHintId}
            onChange={(event) => change(event.target.checked)}
          />
          <span>{t('background.closeToTray')}</span>
        </label>
        <p className="field-hint" id={trayHintId}>
          {t('background.closeToTrayHint')}
        </p>
      </div>
      {failed && (
        <p className="field-error" role="alert">
          {t('background.error')}
        </p>
      )}
    </>
  )
}
