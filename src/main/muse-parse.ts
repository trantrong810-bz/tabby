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
