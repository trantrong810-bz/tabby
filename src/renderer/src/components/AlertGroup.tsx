import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { daysUntil, type AlertItem } from '../../../shared/alerts'
import { alertSentence } from '../alert-text'
import { activityTime } from '../activity-text'
import { MenuList } from './MenuList'
import { GlobeIcon, UserIcon } from './icons'

export interface AlertGroupProps {
  /** Mới nhất trước. */
  items: AlertItem[]
  now: Date
  /** Bấm một dòng: tới proxy, hoặc mở tài khoản để đăng nhập lại. */
  onOpen: (item: AlertItem) => void
  onDismiss: (item: AlertItem) => void
  /** Menu chuột phải vừa đóng: bảng lấy lại con trỏ. */
  onMenuClosed: () => void
}

/** Số dòng hiện trước khi bấm "Hiện thêm". */
export const ALERTS_SHOWN = 5

const GROUP_ID = 'noti-group-alerts'

interface ContextMenu {
  item: AlertItem
  x: number
  y: number
}

/** Nhóm "Cần xử lý" ghim đầu bảng thông báo. */
export function AlertGroup({ items, now, onOpen, onDismiss, onMenuClosed }: AlertGroupProps) {
  const { t, i18n } = useTranslation()
  const [expanded, setExpanded] = useState(false)
  const [context, setContext] = useState<ContextMenu | null>(null)

  if (items.length === 0) return null

  const locale = i18n.language
  const visible = expanded ? items : items.slice(0, ALERTS_SHOWN)
  const hidden = items.length - ALERTS_SHOWN

  const renderRow = (item: AlertItem): ReactNode => {
    const warning =
      item.kind === 'proxyExpiry' && item.expiresOn !== null && daysUntil(item.expiresOn, now) >= 0
    return (
      <button
        key={`${item.kind}-${item.targetId}`}
        type="button"
        className={'noti-row noti-alert' + (warning ? ' noti-alert-warning' : '')}
        onClick={() => onOpen(item)}
        onContextMenu={(event) => {
          event.preventDefault()
          setContext({ item, x: event.clientX, y: event.clientY })
        }}
      >
        <span className="noti-icon" aria-hidden="true">
          {item.kind === 'signedOut' ? <UserIcon /> : <GlobeIcon />}
        </span>
        <span className="noti-text">
          {alertSentence(t, item, now).map((part, index) =>
            part.bold ? (
              <strong key={index}>{part.text}</strong>
            ) : (
              <span key={index}>{part.text}</span>
            ),
          )}{' '}
          <time dateTime={item.since}>{activityTime(t, item.since, now, locale)}</time>
        </span>
      </button>
    )
  }

  return (
    <div role="group" aria-labelledby={GROUP_ID}>
      <h3 className="noti-section" id={GROUP_ID}>
        {t('notifications.alerts.title')}
      </h3>
      {visible.map(renderRow)}
      {!expanded && hidden > 0 && (
        <button
          type="button"
          className="btn btn-ghost btn-sm noti-alert-more"
          onClick={() => setExpanded(true)}
        >
          {t('notifications.alerts.more', { count: hidden })}
        </button>
      )}
      {context && (
        <MenuList
          key={`${context.item.kind}-${context.item.targetId}-${context.x}-${context.y}`}
          at={{ x: context.x, y: context.y }}
          items={[
            {
              label: t('notifications.alerts.dismiss'),
              onSelect: () => onDismiss(context.item),
            },
          ]}
          onClose={() => {
            setContext(null)
            onMenuClosed()
          }}
        />
      )}
    </div>
  )
}
