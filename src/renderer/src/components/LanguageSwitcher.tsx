import { useTranslation } from 'react-i18next'
import { SUPPORTED_LANGUAGES, setLanguage, type Language } from '../i18n'
import { AlertToastSetting } from './AlertToastSetting'
import { BackgroundSetting } from './BackgroundSetting'
import { StartupSetting } from './StartupSetting'

/**
 * Chọn ngôn ngữ, mục "Khi khởi động", và mục "Khác": chạy nền, thông báo Windows (Cài đặt › Chung).
 * Mọi thay đổi lưu ngay, không còn nút Lưu ở chân hộp Cài đặt.
 */
export function LanguageSwitcher() {
  const { t, i18n } = useTranslation()

  return (
    <div className="language-switcher">
      <div className="field">
        <label className="field-label" htmlFor="language-select">
          {t('language.label')}
        </label>
        <select
          id="language-select"
          className="input"
          value={i18n.language}
          onChange={(event) => void setLanguage(event.target.value as Language)}
        >
          {SUPPORTED_LANGUAGES.map((lang) => (
            <option key={lang} value={lang}>
              {t(`language.${lang}`)}
            </option>
          ))}
        </select>
      </div>
      <StartupSetting />
      <fieldset className="settings-other">
        <legend className="field-label">{t('settings.other')}</legend>
        <BackgroundSetting />
        <AlertToastSetting />
      </fieldset>
    </div>
  )
}
