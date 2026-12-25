import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { SUPPORTED_LANGUAGES, setLanguage, type Language } from '../i18n'
import { loadSwitchWarning, saveSwitchWarning } from '../switch-warning'
import { AlertToastSetting } from './AlertToastSetting'
import { useSettingsDirty } from './SettingsDirty'
import { SettingsFooter } from './SettingsFooter'

/**
 * Chọn ngôn ngữ, và mục "Khác": hỏi trước khi đổi tài khoản, thông báo Windows (Cài đặt › Chung).
 * Ngôn ngữ và ô hỏi chỉ lưu khi bấm Lưu
 * ở chân hộp Cài đặt, như mọi trang cài đặt khác (rà soát UI 2026-12-21, mục 11B).
 */
export function LanguageSwitcher() {
  const { t, i18n } = useTranslation()
  const [saved, setSaved] = useState(() => ({
    language: i18n.language as Language,
    ask: loadSwitchWarning(window.localStorage),
  }))
  const [choice, setChoice] = useState<Language>(saved.language)
  const [ask, setAsk] = useState(saved.ask)

  useSettingsDirty(choice !== saved.language || ask !== saved.ask)

  const save = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault()
    if (choice !== i18n.language) void setLanguage(choice)
    saveSwitchWarning(window.localStorage, ask)
    setSaved({ language: choice, ask })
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
      <fieldset className="settings-other">
        <legend className="field-label">{t('settings.other')}</legend>
        <label className="check">
          <input type="checkbox" checked={ask} onChange={(event) => setAsk(event.target.checked)} />
          {t('switchAccount.setting')}
        </label>
        <AlertToastSetting />
      </fieldset>
      <SettingsFooter>
        <button type="submit" form="language-form" className="btn btn-primary">
          {t('common.save')}
        </button>
      </SettingsFooter>
    </form>
  )
}
