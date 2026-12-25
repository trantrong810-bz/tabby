// Đọc chữ ở Settings › Usage của muse.ai. Hàm thuần.
import type { MuseQuota } from '../shared/types'

/** Một thanh hạn mức trên trang: tên, chữ quanh thanh, phần trăm đã dùng nếu trang khai báo. */
export interface UsageBar {
  name: string
  text: string
  percent: number | null
}

const TOKEN_UNITS: Record<string, number> = { k: 1e3, m: 1e6, b: 1e9, t: 1e12 }
const VI_TOKEN_UNITS: Record<string, number> = { nghìn: 1e3, triệu: 1e6, tỷ: 1e9, tỉ: 1e9 }

function norm(text: string): string {
  return text.normalize('NFC').toLowerCase()
}

export function parseTokens(text: string): number | null {
  const match = /(\d[\d.,]*)\s*(nghìn|triệu|tỷ|tỉ|[kmbt])?\s*tokens?(?![\p{L}\p{N}])/u.exec(
    norm(text),
  )
  if (!match) return null
  const raw = match[1]!
  const unitRaw = match[2]
  const viUnit = unitRaw !== undefined && unitRaw in VI_TOKEN_UNITS
  let value: number
  if (viUnit) {
    value = Number(raw.replace(/,/g, '.'))
  } else if (unitRaw !== undefined) {
    value = Number(raw.replace(/,/g, ''))
  } else {
    value = Number(raw.replace(/([.,])(?=\d{3}(?!\d))/g, '').replace(/,/g, '.'))
  }
  if (!Number.isFinite(value)) return null
  const unit = viUnit
    ? (VI_TOKEN_UNITS[unitRaw] ?? 1)
    : unitRaw === undefined
      ? 1
      : (TOKEN_UNITS[unitRaw] ?? 1)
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

function relativeDay(now: Date, offset: number): string {
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset)
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

function resolveDate(month: number, day: number, year: number | null, now: Date): string | null {
  if (year !== null) return localDay(year, month, day)
  const current = now.getFullYear()
  const sameYear = localDay(current, month, day)
  if (!sameYear) return null
  const today = new Date(current, now.getMonth(), now.getDate()).getTime()
  const candidate = new Date(current, month - 1, day).getTime()
  if (Math.round((today - candidate) / DAY_MS) > 7) return localDay(current + 1, month, day)
  return sameYear
}

const RESET_MARKER = /\bresets\b|(?<![\p{L}\p{N}])đặt\s+lại(?![\p{L}\p{N}])/u

function parseEnglishReset(part: string, now: Date): string | null {
  if (/\btoday\b/.test(part)) return relativeDay(now, 0)
  if (/\btomorrow\b/.test(part)) return relativeDay(now, 1)
  const match = /\b([a-z]{3,9})\s+(\d{1,2})(?:st|nd|rd|th)?(?:\s*,?\s*(\d{4}))?\b/.exec(part)
  if (!match) return null
  const month = MONTHS[match[1]!]
  if (month === undefined) return null
  return resolveDate(month, Number(match[2]), match[3] ? Number(match[3]) : null, now)
}

function parseVietnameseReset(part: string, now: Date): string | null {
  if (/(?<![\p{L}\p{N}])hôm nay(?![\p{L}\p{N}])/u.test(part)) return relativeDay(now, 0)
  if (/(?<![\p{L}\p{N}])ngày mai(?![\p{L}\p{N}])/u.test(part)) return relativeDay(now, 1)
  const match =
    /(?<![\p{L}\p{N}])(\d{1,2})\s*(?:tháng|thg)\s*(\d{1,2})(?![\p{L}\p{N}])(?:\s*,?\s*(\d{4}))?/u.exec(
      part,
    )
  if (!match) return null
  const year = match[3] ? Number(match[3]) : null
  return resolveDate(Number(match[2]), Number(match[1]), year, now)
}

export function parseResetDate(text: string, now: Date): string | null {
  const normalized = norm(text)
  const marker = RESET_MARKER.exec(normalized)
  if (!marker) return null
  const part = normalized.slice(marker.index + marker[0].length)
  return marker[0].startsWith('đ') ? parseVietnameseReset(part, now) : parseEnglishReset(part, now)
}

const PERCENT_BEFORE_RE = /(?<![\p{L}\p{N}])(\d+(?:[.,]\d+)?)\s*%\s*used/u
const PERCENT_AFTER_RE = /(?<![\p{L}\p{N}])đã\s+dùng\s*(\d+(?:[.,]\d+)?)\s*%/u

function barPercent(bar: UsageBar): number | null {
  const text = norm(bar.text)
  const match = PERCENT_BEFORE_RE.exec(text) ?? PERCENT_AFTER_RE.exec(text)
  const raw = match ? Number(match[1]!.replace(',', '.')) : bar.percent
  if (raw === null || Number.isNaN(raw)) return null
  return Math.min(100, Math.max(0, raw))
}

const WEEK_RE = /(?<![\p{L}\p{N}])(?:weekly|hàng tuần)(?![\p{L}\p{N}])/u
const EXTRA_RE = /(?<![\p{L}\p{N}])(?:additional|bổ sung)(?![\p{L}\p{N}])/u

function hasLabel(bar: UsageBar, pattern: RegExp): boolean {
  return pattern.test(norm(bar.name)) || pattern.test(norm(bar.text))
}

export function parseQuota(bars: readonly UsageBar[], now: Date): MuseQuota | null {
  const week = bars.find((bar) => hasLabel(bar, WEEK_RE))
  if (!week) return null
  const weekUsed = barPercent(week)
  if (weekUsed === null) return null

  const extra = bars.find((bar) => bar !== week && hasLabel(bar, EXTRA_RE))
  return {
    weekUsed,
    weekResetsOn: parseResetDate(week.text, now),
    extraUsed: extra ? barPercent(extra) : null,
    extraLeft: extra ? parseTokens(extra.text) : null,
  }
}
