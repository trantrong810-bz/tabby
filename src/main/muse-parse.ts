// Đọc chữ ở Settings › Usage của muse.ai và tìm video mới trong Library. Hàm thuần.
import type { MuseQuota } from '../shared/types'

/** Một thanh hạn mức trên trang: tên, chữ quanh thanh, phần trăm đã dùng nếu trang khai báo. */
export interface UsageBar {
  name: string
  text: string
  percent: number | null
}

const TOKEN_UNITS: Record<string, number> = { '': 1, K: 1e3, M: 1e6, B: 1e9, T: 1e12 }

export function parseTokens(text: string): number | null {
  const match = /(\d[\d,]*(?:\.\d+)?)\s*([kmbt])?\s*tokens?\b/i.exec(text)
  if (!match) return null
  const value = Number(match[1]!.replace(/,/g, ''))
  const unit = TOKEN_UNITS[(match[2] ?? '').toUpperCase()] ?? 1
  return value * unit
}

const MONTHS: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
}

const DAY_MS = 24 * 60 * 60 * 1000

function pad2(value: number): string {
  return String(value).padStart(2, '0')
}

function localDay(year: number, month: number, day: number): string | null {
  const date = new Date(year, month - 1, day)
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null
  }
  return `${year}-${pad2(month)}-${pad2(day)}`
}

export function parseResetDate(text: string, now: Date): string | null {
  const marker = /\bresets\b/i.exec(text)
  if (!marker) return null
  const part = text.slice(marker.index + marker[0].length)

  if (/\btoday\b/i.test(part)) {
    return localDay(now.getFullYear(), now.getMonth() + 1, now.getDate())
  }
  if (/\btomorrow\b/i.test(part)) {
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
    return localDay(next.getFullYear(), next.getMonth() + 1, next.getDate())
  }

  const match = /\b([a-z]{3,9})\s+(\d{1,2})(?:st|nd|rd|th)?(?:\s*,?\s*(\d{4}))?\b/i.exec(part)
  if (!match) return null
  const month = MONTHS[match[1]!.toLowerCase()]
  if (month === undefined) return null
  const day = Number(match[2])

  if (match[3] !== undefined) return localDay(Number(match[3]), month, day)

  const year = now.getFullYear()
  const sameYear = localDay(year, month, day)
  if (!sameYear) return null
  const today = new Date(year, now.getMonth(), now.getDate()).getTime()
  const candidate = new Date(year, month - 1, day).getTime()
  if (Math.round((today - candidate) / DAY_MS) > 7) return localDay(year + 1, month, day)
  return sameYear
}

function barPercent(bar: UsageBar): number | null {
  const match = /(\d+(?:\.\d+)?)\s*%\s*used/i.exec(bar.text)
  const raw = match ? Number(match[1]) : bar.percent
  if (raw === null || Number.isNaN(raw)) return null
  return Math.min(100, Math.max(0, raw))
}

export function parseQuota(bars: readonly UsageBar[], now: Date): MuseQuota | null {
  const week = bars.find((bar) => /weekly/i.test(bar.text))
  if (!week) return null
  const weekUsed = barPercent(week)
  if (weekUsed === null) return null

  const extra = bars.find(
    (bar) => bar !== week && (/additional/i.test(bar.name) || /additional/i.test(bar.text)),
  )
  return {
    weekUsed,
    weekResetsOn: parseResetDate(week.text, now),
    extraUsed: extra ? barPercent(extra) : null,
    extraLeft: extra ? parseTokens(extra.text) : null,
  }
}

export function newVideoKeys(list: readonly string[], known: ReadonlySet<string>): string[] {
  const out: string[] = []
  const seen = new Set<string>()
  for (const key of list) {
    if (known.has(key)) break
    if (seen.has(key)) continue
    seen.add(key)
    out.push(key)
  }
  return out
}

/** Một mục trong Activity của Muse, chữ như trên trang (`Today`, `5:32 pm`). */
export interface ActivityItem {
  day: string
  time: string
  title: string
  summary: string
}

/** Một việc trong Activity đã hiểu ngày giờ, kèm dấu hiệu lỗi. */
export interface MuseTask {
  key: string
  failed: boolean
}

/** Việc mới hơn khoảng này so với lúc đọc thì chưa chốt, bỏ qua. */
export const TASK_SETTLE_MS = 2 * 60_000

const EN_FAILURE_WORD =
  /\b(?:failed|fails|failure|blocked|unavailable|unable|refused|declined|rejected|cannot|can['’]t|couldn['’]t)\b/i
const EN_FAILURE_PHRASE = /\bcould\s+not\b|\bnot\s+available\b|\blimit\s+reached\b/i
const VI_FAILURE = ['thất bại', 'không tạo được', 'chưa tạo được', 'không thể', 'bị chặn']

function isFailure(summary: string): boolean {
  if (EN_FAILURE_WORD.test(summary) || EN_FAILURE_PHRASE.test(summary)) return true
  const lower = summary.toLowerCase()
  return VI_FAILURE.some((phrase) => lower.includes(phrase))
}

function parseActivityDay(text: string, now: Date): string | null {
  const raw = text.trim()
  const lower = raw.toLowerCase()
  if (lower === 'today') {
    return localDay(now.getFullYear(), now.getMonth() + 1, now.getDate())
  }
  if (lower === 'yesterday') {
    const prev = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1)
    return localDay(prev.getFullYear(), prev.getMonth() + 1, prev.getDate())
  }
  const match = /^([a-z]{3,9})\s+(\d{1,2})(?:st|nd|rd|th)?(?:\s*,?\s*(\d{4}))?$/i.exec(raw)
  if (!match) return null
  const month = MONTHS[match[1]!.toLowerCase()]
  if (month === undefined) return null
  const day = Number(match[2])
  if (match[3] !== undefined) return localDay(Number(match[3]), month, day)

  const today = localDay(now.getFullYear(), now.getMonth() + 1, now.getDate())
  const year = now.getFullYear()
  const date = localDay(year, month, day)
  if (date === null) return null
  if (today !== null && date > today) return localDay(year - 1, month, day)
  return date
}

function parseActivityTime(text: string): { hour: number; minute: number } | null {
  const raw = text.trim()
  const ampm = /^(\d{1,2}):(\d{2})\s*(am|pm)$/i.exec(raw)
  if (ampm) {
    let hour = Number(ampm[1])
    const minute = Number(ampm[2])
    if (hour < 1 || hour > 12 || minute > 59) return null
    if (ampm[3]!.toLowerCase() === 'am') hour = hour === 12 ? 0 : hour
    else hour = hour === 12 ? 12 : hour + 12
    return { hour, minute }
  }
  const h24 = /^(\d{1,2}):(\d{2})$/.exec(raw)
  if (h24) {
    const hour = Number(h24[1])
    const minute = Number(h24[2])
    if (hour > 23 || minute > 59) return null
    return { hour, minute }
  }
  return null
}

/** `YYYY-MM-DD HH:mm` theo giờ máy, như đầu khóa của việc. */
export function minuteKey(at: Date): string {
  const day = `${at.getFullYear()}-${pad2(at.getMonth() + 1)}-${pad2(at.getDate())}`
  return `${day} ${pad2(at.getHours())}:${pad2(at.getMinutes())}`
}

export function parseActivity(items: readonly ActivityItem[], now: Date): MuseTask[] {
  const entries: { key: string; failed: boolean }[] = []
  const nowMs = now.getTime()
  for (const item of items) {
    const title = item.title.trim()
    if (title === '') continue
    const day = parseActivityDay(item.day, now)
    if (day === null) continue
    const time = parseActivityTime(item.time)
    if (time === null) continue
    const parts = day.split('-')
    const year = Number(parts[0])
    const month = Number(parts[1])
    const dateDay = Number(parts[2])
    const at = new Date(year, month - 1, dateDay, time.hour, time.minute)
    if (at.getFullYear() !== year || at.getMonth() !== month - 1 || at.getDate() !== dateDay) {
      continue
    }
    if (nowMs - at.getTime() < TASK_SETTLE_MS) continue
    entries.push({
      key: `${minuteKey(at)} ${title}`,
      failed: isFailure(item.summary),
    })
  }

  const keys = entries.map((entry) => entry.key)
  const counts = new Map<string, number>()
  for (let i = entries.length - 1; i >= 0; i--) {
    const base = entries[i]!.key
    const count = counts.get(base) ?? 0
    counts.set(base, count + 1)
    keys[i] = count === 0 ? base : `${base} #${count + 1}`
  }
  return entries.map((entry, index) => ({ key: keys[index]!, failed: entry.failed }))
}
