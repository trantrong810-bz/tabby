import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  ACTIVITY_MAX_LIMIT,
  type ActivityActor,
  type ActivityItem,
  type ActivityKind,
} from '../../../shared/activity'
import {
  activityDetail,
  activityTargetLabel,
  activityTime,
  matchesActivity,
  type ActivityFilter,
  type ActivityVerb,
} from '../activity-text'
import { useActivity } from '../hooks/useActivity'
import { EmptyState } from './EmptyState'
import { FilterPanel } from './FilterPanel'
import { MenuList } from './MenuList'
import { SortableTh, useTableSort } from './SortableTh'
import { Tabs } from './Tabs'
import { TypeName } from './TypeName'
import { CloseIcon, FilterIcon, RobotIcon } from './icons'

/** Mỗi lần "Hiện thêm" vẽ thêm bấy nhiêu dòng. */
export const NOTIFICATIONS_PAGE = 200

export interface NotificationsScreenProps {
  /** "Xem lịch sử" của một tài khoản; null = mọi thông báo. */
  account: { id: number; name: string } | null
  onClearAccount: () => void
  /** Còn chỗ để tới không (proxy đã xóa thì không). */
  canOpen: (item: ActivityItem) => boolean
  onOpen: (item: ActivityItem) => void
  onSetRead: (ids: number[] | null, read: boolean) => void
  onRemove: (id: number) => void
  onClose: () => void
}

type ScreenTab = 'all' | 'unread'

/** Các cột bấm tiêu đề để sắp xếp; mặc định (không chọn cột) là mới nhất trước. */
const COLUMNS = ['at', 'actor', 'action', 'target', 'detail'] as const
type Column = (typeof COLUMNS)[number]

interface ContextMenu {
  item: ActivityItem
  x: number
  y: number
}

const ACTORS: readonly ActivityActor[] = ['user', 'ai']
const KINDS: readonly ActivityKind[] = ['account', 'proxy', 'cookie', 'video', 'utility']
const VERBS: readonly ActivityVerb[] = ['create', 'update', 'delete', 'done', 'failed']

function toggled<T>(set: ReadonlySet<T>, value: T): Set<T> {
  const next = new Set(set)
  if (next.has(value)) next.delete(value)
  else next.add(value)
  return next
}

/** Màn "Xem tất cả thông báo": bảng có tìm và lọc. */
export function NotificationsScreen({
  account,
  onClearAccount,
  canOpen,
  onOpen,
  onSetRead,
  onRemove,
  onClose,
}: NotificationsScreenProps) {
  const { t, i18n } = useTranslation()
  const page = useActivity(ACTIVITY_MAX_LIMIT, account?.id ?? null)
  const [text, setText] = useState('')
  const [tab, setTab] = useState<ScreenTab>('all')
  const [actors, setActors] = useState<ReadonlySet<ActivityActor>>(() => new Set())
  const [kinds, setKinds] = useState<ReadonlySet<ActivityKind>>(() => new Set())
  const [verbs, setVerbs] = useState<ReadonlySet<ActivityVerb>>(() => new Set())
  const [visible, setVisible] = useState(NOTIFICATIONS_PAGE)
  const [filterOpen, setFilterOpen] = useState(false)
  const [context, setContext] = useState<ContextMenu | null>(null)
  const [now, setNow] = useState(() => new Date())
  const popoverRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000)
    return () => clearInterval(id)
  }, [])

  useEffect(() => {
    if (!filterOpen) return
    const close = (event: MouseEvent): void => {
      if (!popoverRef.current?.contains(event.target as Node)) setFilterOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [filterOpen])

  useEffect(() => {
    // Như các màn quản lý: Esc đóng khối đang mở trước, rồi mới tới màn.
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || event.defaultPrevented || context !== null) return
      if (document.querySelector('dialog[open], .noti-panel') !== null) return
      if (filterOpen) setFilterOpen(false)
      else onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [context, filterOpen, onClose])

  const locale = i18n.language
  const items = useMemo(() => page?.items ?? [], [page])
  const unreadIds = items.filter((item) => !item.read).map((item) => item.id)
  const hasUnread = unreadIds.length > 0
  const hasChips = actors.size > 0 || kinds.size > 0 || verbs.size > 0

  const matched = useMemo(() => {
    const filter: ActivityFilter = { text, unread: tab === 'unread', actors, kinds, verbs }
    return items.filter((item) => matchesActivity(t, item, filter))
  }, [t, items, text, tab, actors, kinds, verbs])
  const sortValue = useCallback(
    (item: ActivityItem, column: Column): string | number => {
      switch (column) {
        case 'at':
          return Date.parse(item.at)
        case 'actor':
          return t(`notifications.actor.${item.actor}`)
        case 'action':
          return t(`notifications.action.${item.kind}.${item.action}`)
        case 'target':
          return activityTargetLabel(t, item)
        case 'detail':
          return activityDetail(t, item)
      }
    },
    [t],
  )
  const { sort, toggle, sorted } = useTableSort(matched, sortValue, locale)
  const rows = sorted.slice(0, visible)

  const resetPage = (): void => setVisible(NOTIFICATIONS_PAGE)

  const changeSort = (column: Column): void => {
    toggle(column)
    resetPage()
  }

  const changeText = (value: string): void => {
    setText(value)
    resetPage()
  }

  const changeTab = (next: ScreenTab): void => {
    setTab(next)
    resetPage()
  }

  const toggleActor = (key: string): void => {
    setActors((prev) => toggled(prev, key as ActivityActor))
    resetPage()
  }

  const toggleKind = (key: string): void => {
    setKinds((prev) => toggled(prev, key as ActivityKind))
    resetPage()
  }

  const toggleVerb = (key: string): void => {
    setVerbs((prev) => toggled(prev, key as ActivityVerb))
    resetPage()
  }

  const clearFilters = (): void => {
    setActors(new Set<ActivityActor>())
    setKinds(new Set<ActivityKind>())
    setVerbs(new Set<ActivityVerb>())
    resetPage()
  }

  const markAllRead = (): void => {
    if (account) onSetRead(unreadIds, true)
    else onSetRead(null, true)
  }

  const groups = [
    {
      id: 'actor',
      label: t('notifications.by'),
      options: ACTORS.map((actor) => ({
        key: actor,
        label: t(`notifications.actor.${actor}`),
        selected: actors.has(actor),
      })),
      onToggle: toggleActor,
    },
    {
      id: 'kind',
      label: t('notifications.kindLabel'),
      options: KINDS.map((kind) => ({
        key: kind,
        label: t(`notifications.kind.${kind}`),
        selected: kinds.has(kind),
      })),
      onToggle: toggleKind,
    },
    {
      id: 'verb',
      label: t('notifications.verbLabel'),
      options: VERBS.map((verb) => ({
        key: verb,
        label: t(`notifications.verb.${verb}`),
        selected: verbs.has(verb),
      })),
      onToggle: toggleVerb,
    },
  ]

  return (
    <section className="accounts-screen notifications-screen" aria-label={t('notifications.title')}>
      <header className="accounts-header">
        <h1 className="accounts-title">{t('notifications.title')}</h1>
        <button
          type="button"
          className="btn btn-icon"
          aria-label={t('notifications.close')}
          title={t('notifications.close')}
          onClick={onClose}
        >
          <CloseIcon />
        </button>
      </header>

      <div className="accounts-toolbar">
        <input
          className="input accounts-filter"
          type="search"
          aria-label={t('notifications.search')}
          placeholder={t('notifications.searchPlaceholder')}
          spellCheck={false}
          autoComplete="off"
          value={text}
          onChange={(event) => changeText(event.target.value)}
        />
        <Tabs
          variant="segmented"
          label={t('notifications.filterLabel')}
          idPrefix="noti-all"
          items={[
            { id: 'all', label: t('notifications.all') },
            { id: 'unread', label: t('notifications.unread') },
          ]}
          value={tab}
          onChange={changeTab}
        />
        <div className="accounts-popover" ref={popoverRef}>
          <button
            type="button"
            className={`btn btn-icon${hasChips ? ' active' : ''}`}
            aria-label={t('notifications.filter')}
            title={t('notifications.filter')}
            aria-expanded={filterOpen}
            onClick={() => setFilterOpen((open) => !open)}
          >
            <FilterIcon />
          </button>
          {filterOpen && (
            <FilterPanel
              label={t('notifications.filter')}
              groups={groups}
              onClearAll={hasChips ? clearFilters : undefined}
            />
          )}
        </div>
        <div className="proxies-toolbar-spacer" />
        <button type="button" className="btn" disabled={!hasUnread} onClick={markAllRead}>
          {t('notifications.markAllRead')}
        </button>
      </div>

      {account && (
        <div className="filter-chips-row">
          <ul className="filter-chips">
            <li className="chip">
              {t('notifications.history', { name: account.name })}
              <button
                type="button"
                className="chip-remove"
                aria-label={t('notifications.historyClear')}
                title={t('notifications.historyClear')}
                onClick={onClearAccount}
              >
                <CloseIcon />
              </button>
            </li>
          </ul>
        </div>
      )}

      <div
        className="accounts-table-scroll"
        role="tabpanel"
        id={`noti-all-panel-${tab}`}
        aria-labelledby={`noti-all-tab-${tab}`}
      >
        {page !== null &&
          (items.length === 0 ? (
            <EmptyState title={t('notifications.empty')} hint={t('notifications.emptyHint')} />
          ) : matched.length === 0 ? (
            <EmptyState title={t('notifications.noRows')} />
          ) : (
            <table className="table notifications-table">
              <thead>
                <tr>
                  <th className="col-unread">
                    <span className="sr-only">{t('notifications.unreadMark')}</span>
                  </th>
                  {COLUMNS.map((column) => (
                    <SortableTh
                      key={column}
                      sortKey={column}
                      sort={sort}
                      onSort={changeSort}
                      className={`col-${column}`}
                    >
                      {t(`notifications.col.${column}`)}
                    </SortableTh>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((item) => {
                  const unread = !item.read
                  const detail = activityDetail(t, item)
                  const target = activityTargetLabel(t, item)
                  return (
                    <tr
                      key={item.id}
                      className={unread ? 'unread' : undefined}
                      onContextMenu={(event) => {
                        event.preventDefault()
                        setContext({ item, x: event.clientX, y: event.clientY })
                      }}
                    >
                      <td className="col-unread">
                        {unread && (
                          <span className="noti-dot">
                            <span className="sr-only">{t('notifications.unreadMark')}</span>
                          </span>
                        )}
                      </td>
                      <td className="col-at">
                        <time dateTime={item.at} title={new Date(item.at).toLocaleString(locale)}>
                          {activityTime(t, item.at, now, locale)}
                        </time>
                      </td>
                      <td className="col-actor">
                        <span className={item.actor === 'ai' ? 'by-ai' : undefined}>
                          {item.actor === 'ai' && <RobotIcon />}
                          {t(`notifications.actor.${item.actor}`)}
                        </span>
                      </td>
                      <td className="col-action">
                        {t(`notifications.action.${item.kind}.${item.action}`)}
                      </td>
                      <td className="col-target">
                        {canOpen(item) ? (
                          <button
                            type="button"
                            className="link-button"
                            onClick={() => onOpen(item)}
                          >
                            {target}
                          </button>
                        ) : (
                          target
                        )}
                      </td>
                      <td className="col-detail" title={detail}>
                        {item.kind === 'account' &&
                        item.action === 'create' &&
                        item.typeName !== null &&
                        detail === item.typeName ? (
                          <TypeName name={detail} />
                        ) : (
                          detail
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          ))}
      </div>

      {matched.length > visible && (
        <button
          type="button"
          className="btn btn-ghost notifications-more"
          onClick={() => setVisible((count) => count + NOTIFICATIONS_PAGE)}
        >
          {t('notifications.showMore')}
        </button>
      )}

      <div className="table-status-bar">
        <span className="selection-bar-count" aria-live="polite">
          {t('notifications.count', { count: matched.length })}
        </span>
        <span className="table-status-hint">{t('notifications.retention')}</span>
      </div>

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
          onClose={() => setContext(null)}
        />
      )}
    </section>
  )
}
