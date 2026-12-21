import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { SUPPORTED_LANGUAGES, setLanguage, type Language } from '../i18n'
import { SettingsFooter } from './SettingsFooter'

/**
 * Chọn ngôn ngữ (Cài đặt › Chung). Đổi ngôn ngữ khi bấm Lưu ở chân hộp Cài đặt, như mọi trang cài
 * đặt khác (rà soát UI 2026-12-21, mục 11B).
 */
export function LanguageSwitcher() {
  const { t, i18n } = useTranslation()
  const [choice, setChoice] = useState<Language>(i18n.language as Language)

  const save = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    if (choice !== i18n.language) void setLanguage(choice)
  }

  return (
    <form id="language-form" className="language-switcher" noValidate onSubmit={save}>
      <div className="field">
        <label className="field-label" htmlFor="language-select">
          {t('language.label')}
        </label>
        <select
          id="language-select"
          className="input"
          value={choice}
          onChange={(event) => setChoice(event.target.value as Language)}
        >
          {SUPPORTED_LANGUAGES.map((lang) => (
            <option key={lang} value={lang}>
              {t(`language.${lang}`)}
            </option>
          ))}
        </select>
      </div>
      <SettingsFooter>
        <button type="submit" form="language-form" className="btn btn-primary">
          {t('common.save')}
        </button>
      </SettingsFooter>
    </form>
  )
}
