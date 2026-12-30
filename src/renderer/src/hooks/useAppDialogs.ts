import { useCallback, useMemo, useState } from 'react'
import type { SettingsSection } from '../components/SettingsScreen'
import type { Account, AccountType } from '../../../shared/types'

/** Hộp thoại chỉ có mở hay đóng. Vài hộp có thể mở chồng nhau (Ctrl+K khi đang ở Cài đặt). */
export type DialogName = 'settings' | 'trash' | 'downloads' | 'palette' | 'types'

/** Hộp thêm, sửa loại hoặc tài khoản. */
export type FormDialog =
  { kind: 'type'; type?: AccountType } | { kind: 'account'; typeId?: number; account?: Account }

export interface AppDialogsState {
  isOpen: (name: DialogName) => boolean
  show: (name: DialogName) => void
  hide: (...names: DialogName[]) => void
  form: FormDialog | null
  setForm: (form: FormDialog | null) => void
  /** Mục đang xem ở Cài đặt; mở lại hộp thì vẫn ở mục đó. */
  section: SettingsSection
  setSection: (section: SettingsSection) => void
  openSettings: (section: SettingsSection) => void
  /** Hộp Cookie đang mở cho trình duyệt này (đổi tab thì tự ẩn). */
  cookieFor: number | null
  setCookieFor: (browserId: number | null) => void
}

/** Hộp thoại nào của khung app đang mở. `show`, `hide` giữ nguyên giữa các lần vẽ. */
export function useAppDialogs(): AppDialogsState {
  const [opened, setOpened] = useState<ReadonlySet<DialogName>>(() => new Set())
  const [form, setForm] = useState<FormDialog | null>(null)
  const [section, setSection] = useState<SettingsSection>('general')
  const [cookieFor, setCookieFor] = useState<number | null>(null)
  const show = useCallback(
    (name: DialogName) => setOpened((prev) => (prev.has(name) ? prev : new Set([...prev, name]))),
    [],
  )
  const hide = useCallback(
    (...names: DialogName[]) =>
      setOpened((prev) =>
        names.some((name) => prev.has(name))
          ? new Set([...prev].filter((name) => !names.includes(name)))
          : prev,
      ),
    [],
  )
  return useMemo(
    () => ({
      isOpen: (name) => opened.has(name),
      show,
      hide,
      form,
      setForm,
      section,
      setSection,
      openSettings: (next) => {
        setSection(next)
        show('settings')
      },
      cookieFor,
      setCookieFor,
    }),
    [opened, show, hide, form, section, cookieFor],
  )
}
