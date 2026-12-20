import { describe, expect, it } from 'vitest'
import { formatDuration, formatUsage, startOfDay, startOfWeek, summarizeVideos } from './muse-usage'

// Giờ máy Asia/Ho_Chi_Minh (vitest chạy với TZ của máy; các mốc dưới dùng giờ địa phương).
const at = (y: number, m: number, d: number, h = 0, min = 0) => new Date(y, m - 1, d, h, min)
const unix = (date: Date) => Math.floor(date.getTime() / 1000)

describe('ranh giới ngày và tuần', () => {
  it('ngày bắt đầu 0:00 giờ máy', () => {
    expect(startOfDay(at(2026, 12, 20, 16, 30)).getTime()).toBe(at(2026, 12, 20).getTime())
  })
  it('tuần từ 0:00 thứ Hai tới hết Chủ nhật', () => {
    // 2026-12-20 là Chủ nhật → tuần bắt đầu thứ Hai 2026-12-14.
    expect(startOfWeek(at(2026, 12, 20, 23, 59)).getTime()).toBe(at(2026, 12, 14).getTime())
    expect(startOfWeek(at(2026, 12, 14, 0, 0)).getTime()).toBe(at(2026, 12, 14).getTime())
    expect(startOfWeek(at(2026, 12, 21, 9)).getTime()).toBe(at(2026, 12, 21).getTime())
  })
})

describe('summarizeVideos', () => {
  const now = at(2026, 12, 20, 16)
  const v = (date: Date, duration: number, own = true) => ({ tcreated: unix(date), duration, own })

  it('đếm video và tổng giây theo ngày, tuần, tất cả; bỏ video không phải của mình', () => {
    const usage = summarizeVideos(
      [
        v(at(2026, 12, 20, 9), 90.7),
        v(at(2026, 12, 20, 0, 0), 120),
        v(at(2026, 12, 19, 23, 59), 60),
        v(at(2026, 12, 14, 0, 0), 30),
        v(at(2026, 12, 13, 23, 59), 600),
        v(at(2026, 12, 20, 10), 999, false),
      ],
      now,
    )
    expect(usage.day).toEqual({ videos: 2, seconds: 210 })
    expect(usage.week).toEqual({ videos: 4, seconds: 300 })
    expect(usage.all).toEqual({ videos: 5, seconds: 900 })
  })

  it('bỏ qua bản ghi hỏng (thiếu số, số âm)', () => {
    const usage = summarizeVideos(
      [
        { tcreated: unix(now), duration: Number.NaN },
        { duration: 5 },
        { tcreated: unix(now), duration: -3 },
      ],
      now,
    )
    expect(usage.all).toEqual({ videos: 2, seconds: 0 })
  })
})

describe('định dạng', () => {
  it('thời lượng m:ss dưới 1 giờ, h:mm:ss từ 1 giờ', () => {
    expect(formatDuration(0)).toBe('0:00')
    expect(formatDuration(210)).toBe('3:30')
    expect(formatDuration(3735)).toBe('1:02:15')
    expect(formatDuration(59.9)).toBe('0:59')
  })
  it('ô hạn mức: Ngày | Tuần | Tất cả', () => {
    expect(
      formatUsage({
        day: { videos: 3, seconds: 210 },
        week: { videos: 20, seconds: 1510 },
        all: { videos: 140, seconds: 10935 },
      }),
    ).toBe('3 / 3:30 | 20 / 25:10 | 140 / 3:02:15')
  })
})
