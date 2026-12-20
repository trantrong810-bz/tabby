/** Hạn mức đã dùng của tài khoản muse.ai (ql-tai-khoan phần 4): số video và tổng thời lượng. */
export interface UsageBucket {
  videos: number
  seconds: number
}

export interface MuseUsage {
  day: UsageBucket
  week: UsageBucket
  all: UsageBucket
}

/** Một video trong danh sách `GET /api/files/videos` của muse.ai (chỉ các trường dùng tới). */
export interface MuseVideoLike {
  tcreated?: unknown
  duration?: unknown
  own?: unknown
}

/** Trang chủ của loại là muse.ai (hoặc tên miền con): loại có cột Muse. */
export function isMuseHome(homeUrl: string): boolean {
  try {
    const host = new URL(homeUrl).hostname.toLowerCase()
    return host === 'muse.ai' || host.endsWith('.muse.ai')
  } catch {
    return false
  }
}

/** 0:00 hôm nay theo giờ máy. */
export function startOfDay(now: Date): Date {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate())
}

/** 0:00 thứ Hai của tuần (tuần từ thứ Hai tới hết Chủ nhật, chủ dự án 2026-12-20). */
export function startOfWeek(now: Date): Date {
  const day = startOfDay(now)
  const sinceMonday = (day.getDay() + 6) % 7
  return new Date(day.getFullYear(), day.getMonth(), day.getDate() - sinceMonday)
}

const empty = (): UsageBucket => ({ videos: 0, seconds: 0 })

/**
 * Đếm video của chính tài khoản (`own === false` thì bỏ) theo Ngày / Tuần / Tất cả, theo giờ
 * tải lên `tcreated` (giây Unix). Bản ghi không có giờ hợp lệ bị bỏ; thời lượng hỏng tính 0.
 */
export function summarizeVideos(videos: MuseVideoLike[], now: Date): MuseUsage {
  const dayStart = startOfDay(now).getTime() / 1000
  const weekStart = startOfWeek(now).getTime() / 1000
  const usage: MuseUsage = { day: empty(), week: empty(), all: empty() }
  for (const v of videos) {
    if (v.own === false) continue
    const created = v.tcreated
    if (typeof created !== 'number' || !Number.isFinite(created)) continue
    const d = v.duration
    const seconds = typeof d === 'number' && Number.isFinite(d) && d > 0 ? d : 0
    const add = (b: UsageBucket) => {
      b.videos += 1
      b.seconds += seconds
    }
    add(usage.all)
    if (created >= weekStart) add(usage.week)
    if (created >= dayStart) add(usage.day)
  }
  for (const b of [usage.day, usage.week, usage.all]) b.seconds = Math.floor(b.seconds)
  return usage
}

/** `m:ss` dưới 1 giờ, `h:mm:ss` từ 1 giờ; làm tròn xuống giây. */
export function formatDuration(totalSeconds: number): string {
  const s = Math.max(0, Math.floor(totalSeconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = String(s % 60).padStart(2, '0')
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`
}

/** Ô cột Hạn mức: `video / thời lượng` cho Ngày | Tuần | Tất cả. */
export function formatUsage(u: MuseUsage): string {
  const cell = (b: UsageBucket) => `${b.videos} / ${formatDuration(b.seconds)}`
  return `${cell(u.day)} | ${cell(u.week)} | ${cell(u.all)}`
}
