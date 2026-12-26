/** Cài đặt › Chung: bấm X thì thu xuống khay, và tự chạy cùng Windows. Bấm là áp ngay. */
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { AppBehavior } from '../../../shared/types'

export function BackgroundSetting() {
  const { t } = useTranslation()
  const trayHintId = useId()
  const startupHintId = useId()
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

  const change = (patch: { closeToTray?: boolean; startWithWindows?: boolean }): void => {
    setFailed(false)
    void window.api
      .setAppBehavior(patch)
      .then((value) => setBehavior(value))
      .catch(() => setFailed(true))
  }

  const startupUnavailable = behavior?.startWithWindows === null

  return (
    <>
      <div className="alert-toast-setting">
        <label className="check">
          <input
            type="checkbox"
            checked={behavior?.closeToTray ?? false}
            disabled={behavior === null}
            aria-describedby={trayHintId}
            onChange={(event) => change({ closeToTray: event.target.checked })}
          />
          <span>{t('background.closeToTray')}</span>
        </label>
        <p className="field-hint" id={trayHintId}>
          {t('background.closeToTrayHint')}
        </p>
      </div>
      <div className="alert-toast-setting">
        <label className="check">
          <input
            type="checkbox"
            checked={behavior?.startWithWindows === true}
            disabled={behavior === null || startupUnavailable}
            aria-describedby={startupHintId}
            onChange={(event) => change({ startWithWindows: event.target.checked })}
          />
          <span>{t('background.startup')}</span>
        </label>
        <p className="field-hint" id={startupHintId}>
          {startupUnavailable ? t('background.startupUnavailable') : t('background.startupHint')}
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
