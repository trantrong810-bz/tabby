import type { ActivityItem } from '../../../shared/activity'
import { isStatusKind } from '../../../shared/activity'
import { CookieIcon, GlobeIcon, RobotIcon, TrashIcon, UserIcon, VideoIcon } from './icons'

/** Icon của một thông báo: loại việc trong ô tròn, thêm robot cam khi AI làm. */
export function NotificationIcon({ item }: { item: ActivityItem }) {
  const Icon = isStatusKind(item.kind)
    ? VideoIcon
    : item.kind === 'proxy'
      ? GlobeIcon
      : item.kind === 'cookie'
        ? CookieIcon
        : item.action === 'delete' || item.action === 'purge'
          ? TrashIcon
          : UserIcon
  return (
    <span className="noti-icon" aria-hidden="true">
      <Icon />
      {item.actor === 'ai' && (
        <span className="noti-icon-ai">
          <RobotIcon />
        </span>
      )}
    </span>
  )
}
