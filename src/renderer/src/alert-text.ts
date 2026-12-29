// Câu của cảnh báo "Cần xử lý" trong bảng thông báo. Hàm thuần.
import type { TFunction } from 'i18next'
import { daysUntil, type AlertItem } from '../../shared/alerts'
import type { SentencePart } from './activity-text'

/** Chỗ trống cho tên proxy/tài khoản; chèn sau khi dịch để tên không bị dịch. */
const TARGET = '\u0002'

function targetParts(item: AlertItem): SentencePart[] {
  if (item.kind !== 'signedOut') {
    return item.name ? [{ text: item.name, bold: true }] : []
  }
  const rest = `#${item.targetId}${item.name ? ` (${item.name})` : ''}`
  if (!item.typeName) return [{ text: rest, bold: true }]
  return [
    { text: item.typeName, bold: true, type: true },
    { text: ` ${rest}`, bold: true },
  ]
}

function sentenceKey(item: AlertItem, now: Date): { key: string; count?: number } {
  if (item.kind === 'proxyDown') {
    return item.accounts === 0
      ? { key: 'notifications.alerts.proxyDown' }
      : { key: 'notifications.alerts.proxyDownBlocked', count: item.accounts }
  }
  if (item.kind === 'signedOut') return { key: 'notifications.alerts.signedOut' }
  const days = item.expiresOn === null ? 0 : daysUntil(item.expiresOn, now)
  if (days < 0) return { key: 'notifications.alerts.expired' }
  if (days === 0) return { key: 'notifications.alerts.expiresToday' }
  if (days === 1) return { key: 'notifications.alerts.expiresTomorrow' }
  return { key: 'notifications.alerts.expiresIn', count: days }
}

/** Câu, tên tài khoản hoặc proxy in đậm. */
export function alertSentence(t: TFunction, item: AlertItem, now: Date): SentencePart[] {
  const { key, count } = sentenceKey(item, now)
  const target = targetParts(item)
  const raw = count === undefined ? t(key, { target: TARGET }) : t(key, { target: TARGET, count })
  const pieces = raw.split(TARGET)
  const parts: SentencePart[] = []
  pieces.forEach((piece, index) => {
    if (piece) parts.push({ text: piece, bold: false })
    if (index < pieces.length - 1) parts.push(...target)
  })
  return parts
}
