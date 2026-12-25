import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { AlertToastSetting } from './AlertToastSetting'
import { LanguageSwitcher } from './LanguageSwitcher'
import { CloseIcon } from './icons'
import { ThemePicker } from './ThemePicker'
import { ConfirmDialog } from './ConfirmDialog'
import { SettingsDirtyContext } from './SettingsDirty'
import { SettingsFooterContext } from './SettingsFooter'

export type SettingsSection = 'general' | 'tabs' | 'security' | 'mcp' | 'metrics' | 'updates'

export interface SettingsScreenProps {
  section: SettingsSection
  /** Đóng hộp Cài đặt (nút X, Esc, bấm ra ngoài). */
  onClose: () => void
  onSection: (section: SettingsSection) => void
  /** Nội dung từng mục (trừ "Chung" do màn này tự vẽ). */
  tabs: ReactNode
  security: ReactNode
  mcp: ReactNode
  metrics: ReactNode
  updates: ReactNode
}

/**
 * Hộp Cài đặt (UI-5, modal `<dialog class="settings-dialog">`): menu mục bên trái, nội dung bên phải.
 * Mục: Chung (giao diện, ngôn ngữ, thông báo Windows), Tab và RAM, Bảo mật, MCP cho AI, Đo RAM, Cập nhật. Mục đang xem có `aria-current="page"`.
 * Đóng bằng nút X, Esc hoặc bấm vào nền mờ bên ngoài hộp.
 * Mục còn thay đổi chưa lưu thì đổi mục hay đóng hộp đều hỏi lại (SettingsDirtyContext).
 * Header cố định, chỉ phần nội dung cuộn; mục có nút lưu đặt nút ở footer cố định (SettingsFooter).
 */
export function SettingsScreen({
  section,
  onClose,
  onSection,
  tabs,
  security,
  mcp,
  metrics,
  updates,
}: SettingsScreenProps) {
  const { t } = useTranslation()
  const ref = useRef<HTMLDialogElement>(null)
  const [footer, setFooter] = useState<HTMLDivElement | null>(null)

  const dirty = useRef(false)
  /** Việc đang chờ người dùng quyết bỏ thay đổi chưa lưu hay ở lại. */
  const [pending, setPending] = useState<(() => void) | null>(null)
  const guard = useCallback((action: () => void): void => {
    if (dirty.current) setPending(() => action)
    else action()
  }, [])
  const dirtyApi = useMemo(
    () => ({
      report: (value: boolean): void => {
        dirty.current = value
      },
      guard,
    }),
    [guard],
  )
  const close = (): void => guard(onClose)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (!dialog.open) dialog.showModal()
    return () => {
      if (dialog.open) dialog.close()
    }
  }, [])

  const items: { id: SettingsSection; label: string }[] = [
    { id: 'general', label: t('settings.general') },
    { id: 'tabs', label: t('tabSettings.open') },
    { id: 'security', label: t('security.open') },
    { id: 'mcp', label: t('mcp.open') },
    { id: 'metrics', label: t('metrics.open') },
    { id: 'updates', label: t('updates.open') },
  ]

  return (
    <SettingsDirtyContext.Provider value={dirtyApi}>
      <dialog
        ref={ref}
        className="settings-dialog"
        aria-labelledby="settings-title"
        onCancel={(event) => {
          event.preventDefault()
          close()
        }}
        onClick={(event) => {
          // Bấm vào nền mờ (chính phần tử dialog, ngoài khung) thì đóng.
          if (event.target === event.currentTarget) close()
        }}
      >
        <div className="settings-header">
          <h1 id="settings-title" className="settings-title">
            {t('settings.title')}
          </h1>
          <button
            type="button"
            className="btn btn-ghost btn-icon"
            aria-label={t('settings.close')}
            title={t('settings.close')}
            onClick={close}
          >
            <CloseIcon />
          </button>
        </div>
        <div className="settings">
          <nav className="settings-nav" aria-label={t('settings.nav')}>
            {items.map((item) => (
              <button
                key={item.id}
                type="button"
                className="nav-row"
                aria-current={item.id === section ? 'page' : undefined}
                onClick={() => {
                  if (item.id !== section) guard(() => onSection(item.id))
                }}
              >
                <span className="nav-row-label">{item.label}</span>
              </button>
            ))}
          </nav>
          <div className="settings-main">
            <div className="settings-content">
              <SettingsFooterContext.Provider value={footer}>
                {section === 'general' && (
                  <section className="settings-general" aria-labelledby="settings-general-title">
                    <h2 id="settings-general-title">{t('settings.general')}</h2>
                    <ThemePicker />
                    <LanguageSwitcher />
                    <AlertToastSetting />
                  </section>
                )}
                {section === 'tabs' && tabs}
                {section === 'security' && security}
                {section === 'mcp' && mcp}
                {section === 'metrics' && metrics}
                {section === 'updates' && updates}
              </SettingsFooterContext.Provider>
            </div>
            {/* Nút lưu của mục đang xem (SettingsFooter đưa vào), cố định dưới phần nội dung cuộn. */}
            <div ref={setFooter} className="settings-footer form-actions" />
          </div>
        </div>
      </dialog>
      {pending && (
        <ConfirmDialog
          title={t('settings.unsavedTitle')}
          message={t('settings.unsavedMessage')}
          confirmLabel={t('settings.discard')}
          cancelLabel={t('settings.stay')}
          onConfirm={() => {
            setPending(null)
            pending()
            return Promise.resolve()
          }}
          onCancel={() => setPending(null)}
        />
      )}
    </SettingsDirtyContext.Provider>
  )
}
