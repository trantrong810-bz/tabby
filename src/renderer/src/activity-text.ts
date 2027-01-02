// Chữ của thông báo: câu, chi tiết, thời gian; lọc và chỗ tới khi bấm. Hàm thuần.
import type { TFunction } from 'i18next'
import {
  isStatusKind,
  type ActivityActor,
  type ActivityField,
  type ActivityItem,
  type ActivityKind,
} from '../../shared/activity'
import { normalizeText } from '../../shared/text'
import type { UtilityId } from './utilities'

/** Một đoạn của câu; `bold`: người làm và tên tài khoản, proxy. */
export interface SentencePart {
  text: string
  bold: boolean
  /** Đoạn này là tên loại tài khoản: hiện kèm icon. */
  type?: true
}

/** Chip "Việc": khôi phục tính là thêm, xóa vĩnh viễn tính là xóa. */
export type ActivityVerb = 'create' | 'update' | 'delete' | 'done' | 'failed'

export interface ActivityFilter {
  text: string
  unread: boolean
  actors: ReadonlySet<ActivityActor>
  kinds: ReadonlySet<ActivityKind>
  verbs: ReadonlySet<ActivityVerb>
}

export type ActivityDestination =
  | { kind: 'accounts'; ids: number[] }
  | { kind: 'proxies'; id: number }
  | { kind: 'trash' }
  | { kind: 'utility'; id: UtilityId }

const ACTOR_MARK = '\u0001'
const TARGET_MARK = '\u0002'
const TYPE_MARK = '\u0003'
const MINUTE = 60_000
const HOUR = 3_600_000

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  )
}

function fieldLabel(t: TFunction, field: ActivityField): string {
  return t(`notifications.field.${field}`)
}

function lowerFirst(value: string): string {
  return value.charAt(0).toLowerCase() + value.slice(1)
}

function lowerFields(t: TFunction, fields: ActivityField[]): string {
  return fields.map((field) => lowerFirst(fieldLabel(t, field))).join(', ')
}

export function activityTargetLabel(t: TFunction, item: ActivityItem): string {
  if (item.targetIds.length === 1) {
    const id = item.targetIds[0] ?? 0
    if (item.kind === 'proxy' || isStatusKind(item.kind)) return item.name
    return item.name === '' ? `#${id}` : `#${id} (${item.name})`
  }
  if (isStatusKind(item.kind)) return t('notifications.videos', { count: item.targetIds.length })
  return item.kind === 'proxy'
    ? t('notifications.proxies', { count: item.targetIds.length })
    : t('notifications.accounts', { count: item.targetIds.length })
}

function pushPart(parts: SentencePart[], text: string, bold: boolean): void {
  if (text !== '') parts.push({ text, bold })
}

function splitSentence(t: TFunction, item: ActivityItem, raw: string): SentencePart[] {
  const actor = t(`notifications.actor.${item.actor}`)
  const target = activityTargetLabel(t, item)
  const parts: SentencePart[] = []
  let buffer = ''
  for (const ch of raw) {
    if (ch === ACTOR_MARK || ch === TARGET_MARK || ch === TYPE_MARK) {
      pushPart(parts, buffer, false)
      buffer = ''
      if (ch === TYPE_MARK) {
        const typeName = item.typeName ?? ''
        if (typeName !== '') parts.push({ text: typeName, bold: false, type: true })
      } else {
        pushPart(parts, ch === ACTOR_MARK ? actor : target, true)
      }
    } else {
      buffer += ch
    }
  }
  pushPart(parts, buffer, false)
  return parts
}

function sentenceKey(
  t: TFunction,
  item: ActivityItem,
): { key: string; params: Record<string, string | number> } {
  const many = item.targetIds.length > 1
  if (item.kind === 'account') {
    if (item.action === 'create') {
      if (!many) return { key: 'create', params: {} }
      if (item.typeName) return { key: 'createManyOfType', params: { type: TYPE_MARK } }
      return { key: 'createMany', params: {} }
    }
    if (item.action === 'update') {
      if (item.fields.length === 1 && item.fields[0] === 'password') {
        return { key: 'password', params: {} }
      }
      return { key: 'update', params: { fields: lowerFields(t, item.fields) } }
    }
    return { key: item.action, params: {} }
  }
  if (item.kind === 'proxy') {
    const verb =
      item.action === 'restore' ? 'create' : item.action === 'purge' ? 'delete' : item.action
    return { key: many ? `${verb}Many` : verb, params: {} }
  }
  if (isStatusKind(item.kind)) return { key: many ? `${item.action}Many` : item.action, params: {} }
  const verb = item.action === 'purge' ? 'delete' : item.action
  return { key: verb, params: { count: item.amount ?? 0 } }
}

export function activitySentence(t: TFunction, item: ActivityItem): SentencePart[] {
  const { key, params } = sentenceKey(t, item)
  const raw = t(`notifications.text.${item.kind}.${key}`, {
    actor: ACTOR_MARK,
    target: TARGET_MARK,
    ...params,
  })
  return splitSentence(t, item, raw)
}

export function activityDetail(t: TFunction, item: ActivityItem): string {
  if (item.kind === 'cookie') {
    return t('notifications.cookieCount', { count: item.amount ?? 0 })
  }
  if (item.action === 'update') {
    return item.fields.map((field) => fieldLabel(t, field)).join(', ')
  }
  if (item.kind === 'account' && item.action === 'create') {
    if (item.targetIds.length === 1) return item.typeName ?? ''
    const ids = [...item.targetIds].sort((a, b) => a - b)
    const first = ids[0] ?? 0
    const last = ids[ids.length - 1] ?? 0
    let consecutive = ids.length >= 3
    for (let i = 1; i < ids.length && consecutive; i += 1) {
      if (ids[i] !== (ids[i - 1] ?? 0) + 1) consecutive = false
    }
    if (consecutive) return t('notifications.range', { first, last })
    const shown = ids
      .slice(0, 5)
      .map((id) => `#${id}`)
      .join(', ')
    return ids.length > 5 ? `${shown}…` : shown
  }
  if (item.kind === 'account' && item.action === 'delete') {
    return t('notifications.toTrash')
  }
  return ''
}

function formatDate(date: Date, now: Date, locale: string): string {
  const sameYear = date.getFullYear() === now.getFullYear()
  if (locale.toLowerCase().startsWith('en')) {
    const options: Intl.DateTimeFormatOptions = sameYear
      ? { month: 'short', day: 'numeric' }
      : { month: 'short', day: 'numeric', year: 'numeric' }
    return date.toLocaleDateString('en-US', options)
  }
  const day = pad(date.getDate())
  const month = pad(date.getMonth() + 1)
  return sameYear ? `${day}/${month}` : `${day}/${month}/${date.getFullYear()}`
}

export function activityTime(t: TFunction, iso: string, now: Date, locale: string): string {
  const date = new Date(iso)
  const diff = now.getTime() - date.getTime()
  if (diff < MINUTE) return t('notifications.time.now')
  if (diff < HOUR) return t('notifications.time.minutes', { count: Math.floor(diff / MINUTE) })
  if (diff < 4 * HOUR) return t('notifications.time.hours', { count: Math.floor(diff / HOUR) })
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`
  if (sameDay(date, now)) return t('notifications.time.today', { time })
  const yesterday = new Date(now.getTime())
  yesterday.setDate(yesterday.getDate() - 1)
  if (sameDay(date, yesterday)) return t('notifications.time.yesterday', { time })
  return t('notifications.time.date', { date: formatDate(date, now, locale), time })
}

function verbOf(action: ActivityItem['action']): ActivityVerb {
  if (action === 'restore') return 'create'
  if (action === 'purge') return 'delete'
  return action
}

export function matchesActivity(t: TFunction, item: ActivityItem, filter: ActivityFilter): boolean {
  if (filter.unread && item.read) return false
  if (filter.actors.size > 0 && !filter.actors.has(item.actor)) return false
  if (filter.kinds.size > 0 && !filter.kinds.has(item.kind)) return false
  if (filter.verbs.size > 0 && !filter.verbs.has(verbOf(item.action))) return false
  const query = normalizeText(filter.text.trim())
  if (query === '') return true
  const sentence = activitySentence(t, item)
    .map((part) => part.text)
    .join('')
  const haystack = [
    sentence,
    activityTargetLabel(t, item),
    activityDetail(t, item),
    item.typeName ?? '',
    t(`notifications.action.${item.kind}.${item.action}`),
  ]
  if (haystack.some((value) => normalizeText(value).includes(query))) return true
  const id = query.startsWith('#') ? query.slice(1) : query
  return item.targetIds.some((targetId) => String(targetId) === id)
}

export function activityDestination(
  item: ActivityItem,
  live: { accountIds: ReadonlySet<number>; proxyIds: ReadonlySet<number> },
): ActivityDestination | null {
  if (isStatusKind(item.kind)) return { kind: 'utility', id: 'video' }
  if (item.kind === 'proxy') {
    const id = item.targetIds.find((targetId) => live.proxyIds.has(targetId))
    return id === undefined ? null : { kind: 'proxies', id }
  }
  const ids = item.targetIds.filter((targetId) => live.accountIds.has(targetId))
  if (ids.length > 0) return { kind: 'accounts', ids }
  return item.action === 'purge' ? null : { kind: 'trash' }
}
