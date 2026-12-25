import { describe, expect, it } from 'vitest'
import { newVideoKeys, parseQuota, parseResetDate, parseTokens, parseActivity } from './muse-parse'

const now = new Date(2026, 11, 25, 9, 0)

describe('parseTokens', () => {
  it.each([
    ['2% used (1.9B tokens left)', 1_900_000_000],
    ['570.2M tokens left', 570_200_000],
    ['12K tokens left', 12_000],
    ['1,234 tokens left', 1234],
    ['0 tokens left', 0],
    ['1 token left', 1],
  ])('%s', (text, want) => expect(parseTokens(text)).toBeCloseTo(want))
  it('returns null without a token count', () => {
    expect(parseTokens('0% used')).toBeNull()
    expect(parseTokens('Never expires')).toBeNull()
  })
})

describe('parseResetDate', () => {
  it.each([
    ['Weekly limit resets on Dec 31', '2026-12-31'],
    ['Weekly limit resets on Dec 25', '2026-12-25'],
    ['Weekly limit resets on December 31', '2026-12-31'],
    ['Weekly limit resets on Jan 3', '2027-01-03'],
    ['Weekly limit resets on Jan 3, 2027', '2027-01-03'],
    ['Weekly limit resets today', '2026-12-25'],
    ['Weekly limit resets tomorrow', '2026-12-26'],
  ])('%s', (text, want) => expect(parseResetDate(text, now)).toBe(want))
  it('keeps a date that has just passed in this year', () => {
    expect(parseResetDate('Weekly limit resets on Dec 24', now)).toBe('2026-12-24')
  })
  it('ignores text without a valid reset date', () => {
    expect(parseResetDate('Never expires', now)).toBeNull()
    expect(parseResetDate('Weekly limit resets on Feb 31', now)).toBeNull()
  })
})

describe('parseQuota', () => {
  const week = {
    name: 'Free plan',
    text: 'Free plan\n0% used\nWeekly limit resets on Dec 31',
    percent: null,
  }
  const extra = {
    name: 'Additional tokens',
    text: 'Additional tokens\n2% used (1.9B tokens left)\nNever expires',
    percent: null,
  }
  it('reads the weekly limit and the additional tokens', () => {
    expect(parseQuota([week, extra], now)).toEqual({
      weekUsed: 0,
      weekResetsOn: '2026-12-31',
      extraUsed: 2,
      extraLeft: 1_900_000_000,
    })
  })
  it('has no extra part when the account has no additional tokens, whatever the plan name', () => {
    expect(parseQuota([{ ...week, name: 'Pro plan' }], now)).toEqual({
      weekUsed: 0,
      weekResetsOn: '2026-12-31',
      extraUsed: null,
      extraLeft: null,
    })
  })
  it('prefers the percentage in the text, falls back to the bar value, and clamps it', () => {
    const plain = { ...week, text: 'Weekly limit resets on Dec 31', percent: 140 }
    expect(parseQuota([plain], now)?.weekUsed).toBe(100)
    expect(parseQuota([{ ...week, percent: 55 }], now)?.weekUsed).toBe(0)
    expect(parseQuota([{ ...week, text: 'Weekly limit\n12.5% used' }], now)?.weekUsed).toBe(12.5)
  })
  it('returns null when no weekly limit is found (Muse changed the page)', () => {
    expect(parseQuota([], now)).toBeNull()
    expect(parseQuota([extra], now)).toBeNull()
    expect(parseQuota([{ name: 'Storage', text: '10% used', percent: 10 }], now)).toBeNull()
    expect(parseQuota([{ ...week, text: 'Weekly limit', percent: null }], now)).toBeNull()
  })
})

describe('newVideoKeys', () => {
  const known = new Set(['c', 'd', 'e'])
  it('takes only videos listed before the first known one (newest first)', () => {
    expect(newVideoKeys(['a', 'b', 'c', 'd'], known)).toEqual(['a', 'b'])
  })
  it('does not count older videos that a longer list reveals', () => {
    expect(newVideoKeys(['c', 'd', 'e', 'x', 'y'], known)).toEqual([])
    expect(newVideoKeys(['a', 'd', 'x'], known)).toEqual(['a'])
  })
  it('counts the whole list when nothing in it is known, without duplicates', () => {
    expect(newVideoKeys(['a', 'b', 'a'], known)).toEqual(['a', 'b'])
    expect(newVideoKeys([], known)).toEqual([])
  })
})

describe('parseActivity', () => {
  const now = new Date(2026, 11, 25, 17, 40)
  const item = (day: string, time: string, title: string, summary = 'Created it') => ({
    day,
    time,
    title,
    summary,
  })
  const keys = (...items: ReturnType<typeof item>[]) => parseActivity(items, now).map((t) => t.key)

  it('gives each task a key from its day, time and title, in page order', () => {
    expect(
      keys(
        item('Today', '5:32 pm', 'Create 1-second video'),
        item('Yesterday', '7:40 AM', 'Create 3-second video'),
        item('Dec 22', '12:05\u202fam', 'Edit image'),
        item('Nov 3, 2025', '12:30 pm', 'Old'),
        item('Dec 21', '19:22', 'Tạo video'),
      ),
    ).toEqual([
      '2026-12-25 17:32 Create 1-second video',
      '2026-12-24 07:40 Create 3-second video',
      '2026-12-22 00:05 Edit image',
      '2025-11-03 12:30 Old',
      '2026-12-21 19:22 Tạo video',
    ])
  })

  it('takes last year for a day that has not come yet', () => {
    expect(keys(item('Dec 31', '5:00 pm', 'A'))).toEqual(['2025-12-31 17:00 A'])
    expect(
      parseActivity([item('Yesterday', '5:00 pm', 'A')], new Date(2027, 0, 1, 9, 0))[0]!.key,
    ).toBe('2026-12-31 17:00 A')
  })

  it('leaves out tasks that may still be running, and lines it does not understand', () => {
    expect(
      keys(
        item('Today', '5:41 pm', 'future'),
        item('Today', '5:39 pm', 'just now'),
        item('Today', '5:38 pm', 'settled'),
        item('Soon', '5:00 pm', 'no day'),
        item('Today', 'Daily', 'no time'),
        item('Feb 31', '5:00 pm', 'no such day'),
        item('Today', '5:00 pm', ''),
      ),
    ).toEqual(['2026-12-25 17:38 settled'])
  })

  it('numbers tasks with the same day, time and title from the oldest', () => {
    const same = item('Today', '5:00 pm', 'Create video')
    expect(keys(same, same, item('Today', '4:00 pm', 'B'), same)).toEqual([
      '2026-12-25 17:00 Create video #3',
      '2026-12-25 17:00 Create video #2',
      '2026-12-25 16:00 B',
      '2026-12-25 17:00 Create video',
    ])
  })

  it.each([
    ['Video generation blocked; offered laughing pig image replacement', true],
    ['Asked for alternative image after video failed', true],
    ['Couldn’t create the video', true],
    ['Weekly limit reached', true],
    ['Chưa tạo được video', true],
    ['Created 1-second video ga-nhay-1s.mp4', false],
    ['Searched for failproof locks and unblocked the view', false],
  ])('tells a failed task by its summary: %s', (summary, failed) => {
    expect(parseActivity([item('Today', '5:00 pm', 'A', summary)], now)[0]!.failed).toBe(failed)
  })
})
