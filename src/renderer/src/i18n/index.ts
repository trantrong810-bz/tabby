import i18next from 'i18next'
import en from './en.json'
import vi from './vi.json'

export const SUPPORTED_LANGUAGES = ['vi', 'en'] as const

export type Language = (typeof SUPPORTED_LANGUAGES)[number]

export const LANGUAGE_STORAGE_KEY = 'tabby.language'

let currentI18n: typeof i18next | null = null

function isLanguage(value: unknown): value is Language {
  return SUPPORTED_LANGUAGES.includes(value as Language)
}

export async function initI18n(): Promise<typeof i18next> {
  const instance = i18next.createInstance()
  const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY)
  const lng = isLanguage(saved) ? saved : 'vi'

  await instance.init({
    lng,
    fallbackLng: 'vi',
    resources: {
      vi: { translation: vi },
      en: { translation: en },
    },
    interpolation: { escapeValue: false },
  })

  currentI18n = instance
  reportLanguage(lng)
  return instance
}

export async function setLanguage(lang: Language): Promise<void> {
  if (currentI18n) {
    await currentI18n.changeLanguage(lang)
  }
  localStorage.setItem(LANGUAGE_STORAGE_KEY, lang)
  reportLanguage(lang)
}

/** Báo main ngôn ngữ giao diện (trang lỗi proxy do main tạo). Test không có window.api thì bỏ qua. */
function reportLanguage(lang: Language): void {
  const api = (globalThis as { api?: { setUiLanguage?: (l: Language) => Promise<void> } }).api
  void api?.setUiLanguage?.(lang).catch(() => undefined)
}
