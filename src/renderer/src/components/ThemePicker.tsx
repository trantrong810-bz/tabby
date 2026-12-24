/** Chọn theme ở Cài đặt › Chung: bấm thẻ là đổi ngay và nhớ, không cần Lưu (docs/plans/theme.md). */
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { THEME_CHOICES, type Theme, type ThemeChoice } from '../../../shared/theme'

export function ThemePicker() {
  const { t } = useTranslation()
  const baseId = useId()
  const [selected, setSelected] = useState<ThemeChoice | null>(null)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    let cancelled = false

    const unsubscribe = window.api.onThemeChanged((state) => {
      if (!cancelled) setSelected(state.choice)
    })

    void window.api
      .getTheme()
      .then((state) => {
        if (!cancelled) setSelected(state.choice)
      })
      .catch(() => undefined)

    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [])

  const choose = (choice: ThemeChoice): void => {
    setFailed(false)
    void window.api
      .setTheme(choice)
      .then((state) => setSelected(state.choice))
      .catch(() => setFailed(true))
  }

  return (
    <fieldset className="theme-picker">
      <legend className="field-label">{t('theme.label')}</legend>
      <div className="theme-cards">
        {THEME_CHOICES.map((choice) => (
          <label
            key={choice}
            className={selected === choice ? 'theme-card selected' : 'theme-card'}
          >
            <ThemePreview choice={choice} />
            <span className="theme-card-name">
              <input
                type="radio"
                name="theme"
                value={choice}
                checked={selected === choice}
                onChange={() => choose(choice)}
                aria-describedby={`${baseId}-hint-${choice}`}
                aria-label={t(`theme.${choice}`)}
              />
              {t(`theme.${choice}`)}
            </span>
            <span className="theme-card-hint" id={`${baseId}-hint-${choice}`}>
              {t(`theme.${choice}Hint`)}
            </span>
          </label>
        ))}
      </div>
      {failed && (
        <p className="field-error" role="alert">
          {t('theme.error')}
        </p>
      )}
    </fieldset>
  )
}

function ThemePreview({ choice }: { choice: ThemeChoice }) {
  const themes: Theme[] = choice === 'system' ? ['light', 'dark'] : [choice]

  return (
    <span className="theme-preview" aria-hidden="true">
      {themes.map((theme) => (
        <span key={theme} className="theme-mini" data-theme={theme}>
          <span className="theme-mini-side">
            <span className="theme-mini-row on" />
            <span className="theme-mini-row" />
            <span className="theme-mini-row" />
          </span>
          <span className="theme-mini-page">
            <span className="theme-mini-line strong" />
            <span className="theme-mini-line" />
            <span className="theme-mini-line" />
          </span>
        </span>
      ))}
    </span>
  )
}
