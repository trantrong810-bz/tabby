import { useEffect, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useCoversPage } from '../hooks/usePageCovers'
import { LanguageSwitcher } from './LanguageSwitcher'
import { CloseIcon } from './icons'
import { ThemePicker } from './ThemePicker'

export type SettingsSection = 'general' | 'tabs' | 'security' | 'mcp' | 'metrics' | 'updates'

export interface SettingsScreenProps {
  section: SettingsSection
  /** Đóng hộp Cài đặt (nút X hoặc Esc). */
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
 * Chỉ đóng bằng nút X hoặc Esc; bấm ra ngoài không đóng (chủ dự án, 2026-12-25).
 * Không có nút Lưu (chủ dự án, 2026-12-25): ô tick, ô chọn áp ngay; ô nhập lưu khi rời ô hoặc Enter, Esc trả lại
 * giá trị đang lưu rồi mới tới lượt đóng hộp.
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
  useCoversPage(true)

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
    <dialog
      ref={ref}
      className="settings-dialog"
      aria-labelledby="settings-title"
      onCancel={(event) => {
        // Esc ở hộp thoại bên trong (đặt mã PIN): React báo cả lên đây, chỉ hộp đó đóng.
        if (event.target !== event.currentTarget) return
        event.preventDefault()
        onClose()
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
          onClick={onClose}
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
                if (item.id !== section) onSection(item.id)
              }}
            >
              <span className="nav-row-label">{item.label}</span>
            </button>
          ))}
        </nav>
        <div className="settings-main">
          <div className="settings-content">
            {section === 'general' && (
              <section className="settings-general" aria-labelledby="settings-general-title">
                <h2 id="settings-general-title">{t('settings.general')}</h2>
                <ThemePicker />
                <LanguageSwitcher />
              </section>
            )}
            {section === 'tabs' && tabs}
            {section === 'security' && security}
            {section === 'mcp' && mcp}
            {section === 'metrics' && metrics}
            {section === 'updates' && updates}
          </div>
        </div>
      </div>
    </dialog>
  )
}
