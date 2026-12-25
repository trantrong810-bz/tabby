// Chữ của thông báo Windows cho cảnh báo "Cần xử lý". Hàm thuần.
import { daysUntil, type AlertItem } from '../shared/alerts'

export interface ToastText {
  title: string
  body: string
}

type Lang = 'vi' | 'en'

function accountLabel(item: AlertItem): string {
  const parts: string[] = []
  if (item.typeName) parts.push(item.typeName)
  parts.push(`#${item.targetId}`)
  if (item.name) parts.push(`(${item.name})`)
  return parts.join(' ')
}

function alertSentence(item: AlertItem, lang: Lang, now: Date): string {
  if (item.kind === 'signedOut') {
    const label = accountLabel(item)
    return lang === 'vi' ? `${label} đã bị đăng xuất` : `${label} was signed out`
  }

  if (item.kind === 'proxyDown') {
    return lang === 'vi' ? `Proxy ${item.name} bị lỗi` : `Proxy ${item.name} is down`
  }

  const days = item.expiresOn === null ? -1 : daysUntil(item.expiresOn, now)
  const proxy = `Proxy ${item.name}`

  if (lang === 'vi') {
    if (days < 0) return `${proxy} đã hết hạn`
    if (days === 0) return `${proxy} hết hạn hôm nay`
    if (days === 1) return `${proxy} hết hạn ngày mai`
    return `${proxy} còn ${days} ngày hết hạn`
  }

  if (days < 0) return `${proxy} has expired`
  if (days === 0) return `${proxy} expires today`
  if (days === 1) return `${proxy} expires tomorrow`
  return `${proxy} expires in ${days} days`
}

function accountsSentence(item: AlertItem, lang: Lang): string | null {
  if (item.kind === 'signedOut' || item.accounts <= 0) return null

  const n = item.accounts
  if (item.kind === 'proxyDown') {
    if (lang === 'vi') return `${n} tài khoản đang bị chặn.`
    return n === 1 ? '1 account is blocked.' : `${n} accounts are blocked.`
  }

  if (lang === 'vi') return `${n} tài khoản đang dùng.`
  return n === 1 ? '1 account uses it.' : `${n} accounts use it.`
}

function singleBody(item: AlertItem, lang: Lang): string {
  if (item.kind === 'signedOut') {
    return lang === 'vi' ? 'Bấm để mở và đăng nhập lại.' : 'Click to open it and sign in again.'
  }

  const cta = lang === 'vi' ? 'Bấm để xem.' : 'Click to view.'
  const accounts = accountsSentence(item, lang)
  return accounts === null ? cta : `${accounts} ${cta}`
}

/** Một hoặc nhiều cảnh báo mới thành một thông báo; `items` không rỗng. */
export function alertToast(items: AlertItem[], lang: 'vi' | 'en', now: Date): ToastText {
  if (items.length === 1) {
    const item = items[0]!
    return { title: alertSentence(item, lang, now), body: singleBody(item, lang) }
  }

  const count = items.length
  const title = lang === 'vi' ? `${count} việc cần xử lý` : `${count} things need attention`

  const lines = items.slice(0, count > 3 ? 2 : 3).map((item) => alertSentence(item, lang, now))
  if (count > 3) {
    const rest = count - 2
    lines.push(lang === 'vi' ? `và ${rest} việc khác` : `and ${rest} more`)
  }

  return { title, body: lines.join('\n') }
}
