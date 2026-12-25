import { describe, expect, it } from 'vitest'
import {
  formatTokens,
  isOldChats,
  isOldUsage,
  museTone,
  shortDate,
  shortTime,
  videoLength,
} from './muse-format'
import { museUsage } from './test-muse'

const now = new Date(2026, 11, 25, 15, 0)
const quota = museUsage().quota!

describe('formatTokens', () => {
  it.each([
    [570_200_000, '570,2 triệu', '570.2M'],
    [1_900_000_000, '1,9 tỷ', '1.9B'],
    [2_000_000, '2 triệu', '2M'],
    [12_000, '12 nghìn', '12K'],
    [999, '999', '999'],
    [0, '0', '0'],
  ])('%s', (n, vi, en) => {
    expect(formatTokens(n, 'vi')).toBe(vi)
    expect(formatTokens(n, 'en')).toBe(en)
  })
})

describe('museTone', () => {
  it('is ok while the weekly limit lasts, or before the first read', () => {
    expect(museTone(museUsage())).toBe('ok')
    expect(museTone(museUsage({ quota: null }))).toBe('ok')
    expect(museTone(museUsage({ quota: { ...quota, weekUsed: null } }))).toBe('ok')
  })
  it('is low below 20% of the week', () => {
    const week = (weekUsed: number) => museTone(museUsage({ quota: { ...quota, weekUsed } }))
    expect([80, 81, 99.5].map(week)).toEqual(['ok', 'weekLow', 'weekLow'])
  })
  it('tells apart "week used up" and "all used up"', () => {
    expect(museTone(museUsage({ quota: { ...quota, weekUsed: 100 } }))).toBe('weekOut')
    const noExtra = { ...quota, weekUsed: 100, extraUsed: null, extraLeft: null }
    expect(museTone(museUsage({ quota: noExtra }))).toBe('allOut')
    expect(museTone(museUsage({ quota: { ...quota, weekUsed: 100, extraLeft: 0 } }))).toBe('allOut')
    const full = { ...quota, weekUsed: 100, extraUsed: 100, extraLeft: null }
    expect(museTone(museUsage({ quota: full }))).toBe('allOut')
  })
})

describe('isOldUsage', () => {
  it('is old after a failed read', () => {
    expect(isOldUsage(museUsage(), now)).toBe(false)
    expect(isOldUsage(museUsage({ error: 'signedOut' }), now)).toBe(true)
  })
  it('is old when the weekly limit was reset after the read', () => {
    expect(isOldUsage(museUsage(), new Date(2026, 11, 31, 0, 5))).toBe(true)
    const today = museUsage({ quota: { ...quota, weekResetsOn: '2026-12-25' } })
    // Đọc trong ngày đặt lại: số vẫn dùng được.
    expect(isOldUsage(today, now)).toBe(false)
  })
  it('is old when it was read more than 24 hours ago', () => {
    expect(isOldUsage(museUsage(), new Date(2026, 11, 26, 14, 0))).toBe(false)
    expect(isOldUsage(museUsage(), new Date(2026, 11, 26, 14, 21))).toBe(true)
  })
  it('is not old before the first read', () => {
    expect(isOldUsage(museUsage({ quota: null, readAt: null, error: null }), now)).toBe(false)
  })
})

describe('shortTime, shortDate', () => {
  it('shows only the hour today, and adds the date on other days', () => {
    expect(shortTime(new Date(2026, 11, 25, 9, 5).toISOString(), now)).toBe('09:05')
    expect(shortTime(new Date(2026, 11, 23, 9, 5).toISOString(), now)).toBe('09:05 23/12')
  })
  it('writes a date as dd/mm', () => expect(shortDate('2026-12-31')).toBe('31/12'))
})

describe('videoLength', () => {
  const length = (videosToday: number, videoSecondsToday: number, videosWithoutLength = 0) =>
    videoLength(museUsage({ videosToday, videoSecondsToday, videosWithoutLength }))
  it('is minutes:seconds, with hours only when there are any', () => {
    expect([0, 6, 65, 725, 3600, 3725].map((s) => length(1, s))).toEqual([
      '0:00',
      '0:06',
      '1:05',
      '12:05',
      '1:00:00',
      '1:02:05',
    ])
    expect(length(0, 0)).toBe('0:00')
  })
  it('says when it is a part of the whole, or not known at all', () => {
    expect(length(2, 12, 1)).toBe('0:12+')
    expect(length(2, 0, 2)).toBe('?')
  })
})

describe('isOldChats', () => {
  it('is old after a failed read, or when the last read was not today', () => {
    expect(isOldChats(museUsage(), now)).toBe(false)
    expect(isOldChats(museUsage({ error: 'offline' }), now)).toBe(false)
    expect(isOldChats(museUsage({ chatsError: 'unreadable' }), now)).toBe(true)
    expect(isOldChats(museUsage({ chatsError: 'partial' }), now)).toBe(false)
    expect(isOldChats(museUsage(), new Date(2026, 11, 26, 0, 5))).toBe(true)
    expect(isOldChats(museUsage({ chatsReadAt: null }), now)).toBe(false)
  })
})
