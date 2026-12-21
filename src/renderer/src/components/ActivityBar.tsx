import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { DownloadIcon, GlobeIcon, LockIcon, SettingsIcon, TableIcon, TrashIcon } from './icons'

export type Feature = 'accounts' | 'proxies' | 'downloads' | 'trash' | 'lock' | 'settings'

/** Mỗi nhóm của cột tính năng có tối đa 5 icon (chủ dự án, 2026-12-20). */
export const MAX_ICONS_PER_GROUP = 5
/** Nhóm trên, xếp từ trên xuống; tính năng mới thêm vào đây. */
export const TOP_FEATURES: readonly Feature[] = ['accounts', 'proxies']
/**
 * Nhóm dưới, dính đáy, xếp từ dưới lên theo thứ tự chủ dự án đặt: Cài đặt sát đáy, rồi Tải về,
 * Khóa, Thùng rác. Mảng này theo thứ tự từ trên xuống (thứ tự DOM).
 */
export const BOTTOM_FEATURES: readonly Feature[] = ['trash', 'lock', 'downloads', 'settings']

export interface ActivityBarProps {
  /** Màn hoặc hộp đang mở. */
  active: Feature | null
  /** > 0 thì hiện số trên icon Tải về. */
  activeDownloads: number
  /** false khi không dùng mã PIN: không có khóa app nên ẩn icon Khóa. Mặc định true. */
  showLock?: boolean
  onSelect: (feature: Feature) => void
}

const ICON: Record<Feature, () => ReactNode> = {
  accounts: TableIcon,
  proxies: GlobeIcon,
  downloads: DownloadIcon,
  trash: TrashIcon,
  lock: LockIcon,
  settings: SettingsIcon,
}

/** Cột icon hẹp sát mép trái (kiểu VS Code). */
export function ActivityBar({
  active,
  activeDownloads,
  showLock = true,
  onSelect,
}: ActivityBarProps) {
  const { t } = useTranslation()

  const button = (feature: Feature) => {
    const Icon = ICON[feature]
    const label =
      feature === 'downloads' && activeDownloads > 0
        ? t('activity.downloadsCount', { count: activeDownloads })
        : t(`activity.${feature}`)
    return (
      <button
        key={feature}
        type="button"
        className={`activity-button${active === feature ? ' active' : ''}`}
        aria-label={label}
        title={label}
        aria-current={active === feature ? 'page' : undefined}
        onClick={() => onSelect(feature)}
      >
        <Icon />
        {feature === 'downloads' && activeDownloads > 0 && (
          <span className="activity-badge" aria-hidden="true">
            {activeDownloads}
          </span>
        )}
      </button>
    )
  }

  return (
    <nav className="activity-bar theme-sidebar" aria-label={t('activity.label')}>
      <div className="activity-group" role="group" aria-label={t('activity.label')}>
        {TOP_FEATURES.map(button)}
      </div>
      <div
        className="activity-group activity-group-bottom"
        role="group"
        aria-label={t('activity.label')}
      >
        {BOTTOM_FEATURES.filter((f) => showLock || f !== 'lock').map(button)}
      </div>
    </nav>
  )
}
