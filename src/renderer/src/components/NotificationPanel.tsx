import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { ActivityItem } from '../../../shared/activity'
import type { AlertItem } from '../../../shared/alerts'
import { activitySentence, activityTime } from '../activity-text'
import { AlertGroup } from './AlertGroup'
import { EmptyState } from './EmptyState'
import { MenuList } from './MenuList'
import { NotificationIcon } from './NotificationIcon'
import { Tabs } from './Tabs'
import { MoreIcon } from './icons'

export interface NotificationPanelProps {
  /** Mới nhất trước; null khi chưa tải xong. */
  items: ActivityItem[] | null
  /** Cảnh báo "Cần xử lý", ghim đầu cả hai tab. */
  alerts?: AlertItem[]
  onOpenAlert?: (item: AlertItem) => void
  onDismissAlert?: (item: AlertItem) => void
  /** Bấm một dòng: đánh dấu đã đọc và đi tới tài khoản, proxy đó (App đóng bảng). */
  onOpen: (item: ActivityItem) => void
  /** null = tất cả. */
  onSetRead: (ids: number[] | null, read: boolean) => void
  onRemove: (id: number) => void
  onSeeAll: () => void
  onClose: () => void
}

type PanelTab = 'all' | 'unread'

interface ContextMenu {
  item: ActivityItem
  x: number
  y: number
}

const NO_ALERTS: AlertItem[] = []
const GROUP_NEW = 'noti-group-new'
const GROUP_EARLIER = 'noti-group-earlier'

/** Bảng thông báo thả xuống từ chuông. */
export function NotificationPanel({
  items,
  alerts = NO_ALERTS,
  onOpenAlert,
  onDismissAlert,
  onOpen,
  onSetRead,
  onRemove,
  onSeeAll,
  onClose,
}: NotificationPanelProps) {
  const { t, i18n } = useTranslation()
  const [tab, setTab] = useState<PanelTab>('all')
  const [menuOpen, setMenuOpen] = useState(false)
  const [context, setContext] = useState<ContextMenu | null>(null)
  const [now, setNow] = useState(() => new Date())
  const panelRef = useRef<HTMLDivElement>(null)
  const moreRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    panelRef.current?.focus()
  }, [])

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    if (!menuOpen) return
    const close = (event: MouseEvent): void => {
      if (!moreRef.current?.contains(event.target as Node)) setMenuOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [menuOpen])

  /** Menu vừa đóng: giữ con trỏ trong bảng để Esc tiếp theo đóng được bảng. */
  const refocus = (): void => panelRef.current?.focus()

  const locale = i18n.language
  const unreadItems = items ? items.filter((item) => !item.read) : []
  const readItems = items ? items.filter((item) => item.read) : []
  const noRows =
    alerts.length === 0 && unreadItems.length === 0 && (tab === 'unread' || readItems.length === 0)

  const renderRow = (item: ActivityItem): ReactNode => {
    const unread = !item.read
    return (
      <button
        key={item.id}
        type="button"
        className={'noti-row' + (unread ? ' unread' : '')}
        onClick={() => onOpen(item)}
        onContextMenu={(event) => {
          event.preventDefault()
          setContext({ item, x: event.clientX, y: event.clientY })
        }}
      >
        <NotificationIcon item={item} />
        <span className="noti-text">
          {activitySentence(t, item).map((part, index) =>
            part.bold ? (
              <strong key={index}>{part.text}</strong>
            ) : (
              <span key={index}>{part.text}</span>
            ),
          )}{' '}
          <time dateTime={item.at}>{activityTime(t, item.at, now, locale)}</time>
        </span>
        {unread && (
          <span className="noti-dot">
            <span className="sr-only">{t('notifications.unreadMark')}</span>
          </span>
        )}
      </button>
    )
  }

  return (
    <div
      ref={panelRef}
      className="noti-panel"
      role="dialog"
      aria-label={t('notifications.title')}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          event.stopPropagation()
          onClose()
        }
      }}
    >
      <header className="noti-head">
        <h2>{t('notifications.title')}</h2>
        <div className="noti-more" ref={moreRef}>
          <button
            type="button"
            className="btn btn-icon btn-ghost btn-sm"
            aria-label={t('notifications.more')}
            title={t('notifications.more')}
            aria-haspopup="menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((open) => !open)}
          >
            <MoreIcon />
          </button>
          {menuOpen && (
            <MenuList
              className="menu"
              items={[
                {
                  label: t('notifications.markAllRead'),
                  onSelect: () => onSetRead(null, true),
                },
              ]}
              onClose={() => {
                setMenuOpen(false)
                refocus()
              }}
            />
          )}
        </div>
      </header>

      <div className="noti-tabs">
        <Tabs
          variant="segmented"
          idPrefix="noti"
          label={t('notifications.filterLabel')}
          items={[
            { id: 'all', label: t('notifications.all') },
            { id: 'unread', label: t('notifications.unread') },
          ]}
          value={tab}
          onChange={setTab}
        />
      </div>

      <div
        className="noti-list"
        role="tabpanel"
        id={`noti-panel-${tab}`}
        aria-labelledby={`noti-tab-${tab}`}
      >
        <AlertGroup
          items={alerts}
          now={now}
          onOpen={(item) => onOpenAlert?.(item)}
          onDismiss={(item) => onDismissAlert?.(item)}
          onMenuClosed={refocus}
        />
        {items !== null && (
          <>
            {unreadItems.length > 0 && (
              <div role="group" aria-labelledby={GROUP_NEW}>
                <h3 className="noti-section" id={GROUP_NEW}>
                  {t('notifications.new')}
                </h3>
                {unreadItems.map(renderRow)}
              </div>
            )}
            {tab === 'all' && readItems.length > 0 && (
              <div role="group" aria-labelledby={GROUP_EARLIER}>
                <h3 className="noti-section" id={GROUP_EARLIER}>
                  {t('notifications.earlier')}
                </h3>
                {readItems.map(renderRow)}
              </div>
            )}
            {noRows && (
              <EmptyState
                className="noti-empty"
                title={tab === 'unread' ? t('notifications.emptyUnread') : t('notifications.empty')}
                hint={
                  tab === 'unread'
                    ? t('notifications.emptyUnreadHint')
                    : t('notifications.emptyHint')
                }
              />
            )}
          </>
        )}
      </div>

      <footer className="noti-foot">
        <button type="button" className="btn btn-ghost" onClick={onSeeAll}>
          {t('notifications.seeAll')}
        </button>
      </footer>

      {context && (
        <MenuList
          key={`ctx-${context.item.id}`}
          at={{ x: context.x, y: context.y }}
          items={[
            {
              label: context.item.read
                ? t('notifications.markUnread')
                : t('notifications.markRead'),
              onSelect: () => onSetRead([context.item.id], !context.item.read),
            },
            {
              label: t('notifications.remove'),
              onSelect: () => onRemove(context.item.id),
            },
          ]}
          onClose={() => {
            setContext(null)
            refocus()
          }}
        />
      )}
    </div>
  )
}
