// Chữ và trạng thái của các cột Muse. Hàm thuần.
import type { MuseUsage } from '../../shared/types'

/** ok: tuần còn từ 20%; weekLow: còn dưới 20%; weekOut: hết tuần, còn bổ sung; allOut: hết cả hai. */
export type MuseTone = 'ok' | 'weekLow' | 'weekOut' | 'allOut'

const DAY_MS = 24 * 60 * 60 * 1000

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function dayString(date: Date): string {
  return `${String(date.getFullYear())}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

export function formatTokens(tokens: number, language: string): string {
  if (tokens < 1000) return String(tokens)
  let scale = 1000
  let viUnit = 'nghìn'
  let enUnit = 'K'
  if (tokens >= 1_000_000_000) {
    scale = 1_000_000_000
    viUnit = 'tỷ'
    enUnit = 'B'
  } else if (tokens >= 1_000_000) {
    scale = 1_000_000
    viUnit = 'triệu'
    enUnit = 'M'
  }
  const value = (tokens / scale).toLocaleString(language, { maximumFractionDigits: 1 })
  return language === 'vi' ? `${value} ${viUnit}` : `${value}${enUnit}`
}

export function museTone(usage: MuseUsage): MuseTone {
  const quota = usage.quota
  if (!quota || quota.weekUsed === null) return 'ok'
  if (quota.weekUsed < 100) return quota.weekUsed > 80 ? 'weekLow' : 'ok'
  const hasExtra =
    quota.extraLeft !== null
      ? quota.extraLeft > 0
      : quota.extraUsed !== null && quota.extraUsed < 100
  return hasExtra ? 'weekOut' : 'allOut'
}

export function isOldUsage(usage: MuseUsage, now: Date): boolean {
  const readAt = usage.readAt
  if (readAt === null) return false
  if (usage.error !== null) return true
  const read = new Date(readAt)
  if (now.getTime() - read.getTime() > DAY_MS) return true
  const resetsOn = usage.quota?.weekResetsOn ?? null
  if (resetsOn === null) return false
  return dayString(now) >= resetsOn && dayString(read) < resetsOn
}

/** Số video, yêu cầu là số cũ: lần đọc cuối lỗi, hoặc chưa đọc lại trong hôm nay. */
export function isOldChats(usage: MuseUsage, now: Date): boolean {
  const readAt = usage.chatsReadAt
  if (readAt === null) return false
  if (usage.chatsError !== null && usage.chatsError !== 'partial') return true
  return dayString(new Date(readAt)) !== dayString(now)
}

export function shortTime(iso: string, now: Date): string {
  const date = new Date(iso)
  const time = `${pad2(date.getHours())}:${pad2(date.getMinutes())}`
  if (dayString(date) === dayString(now)) return time
  return `${time} ${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}`
}

export function shortDate(date: string): string {
  return `${date.slice(8, 10)}/${date.slice(5, 7)}`
}

/** Tổng độ dài video hôm nay: m:ss, có giờ thì h:mm:ss; thiếu độ dài thì thêm +, hoặc ?. */
export function videoLength(usage: MuseUsage): string {
  const missing = usage.videosWithoutLength
  if (missing > 0 && missing >= usage.videosToday) return '?'
  const total = Math.max(0, Math.floor(usage.videoSecondsToday))
  const hours = Math.floor(total / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  const base =
    hours > 0 ? `${hours}:${pad2(minutes)}:${pad2(seconds)}` : `${minutes}:${pad2(seconds)}`
  return missing > 0 ? `${base}+` : base
}
