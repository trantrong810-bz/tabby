import type { TFunction } from 'i18next'
import { beforeAll, describe, expect, it } from 'vitest'
import type { ActivityField, ActivityItem } from '../../shared/activity'
import {
  activityDestination,
  activityDetail,
  activitySentence,
  activityTargetLabel,
  activityTime,
  matchesActivity,
  type ActivityFilter,
} from './activity-text'
import { initI18n } from './i18n'

let t: TFunction
beforeAll(async () => {
  t = (await initI18n()).t
})

const item = (patch: Partial<ActivityItem> = {}): ActivityItem => ({
  id: 1,
  at: '2026-12-24T10:00:00.000Z',
  actor: 'ai',
  kind: 'account',
  action: 'update',
  targetIds: [2],
  name: 'Shop giày',
  typeName: 'Facebook',
  fields: ['notes'],
  amount: null,
  read: false,
  ...patch,
})
const many = (n: number, from = 21): number[] => Array.from({ length: n }, (_, i) => from + i)
/** Câu với phần đậm trong ngoặc vuông. */
const say = (patch: Partial<ActivityItem>): string =>
  activitySentence(t, item(patch))
    .map((p) => (p.bold ? `[${p.text}]` : p.text))
    .join('')

describe('status of videos and utilities', () => {
  const video = {
    kind: 'video',
    action: 'done',
    name: 'Bánh chưng',
    fields: [] as ActivityField[],
  } as const

  it('says what finished, without saying who', () => {
    expect(say(video)).toBe('Đã tải xong video [Bánh chưng]')
    expect(say({ ...video, action: 'failed', targetIds: [2, 3], name: '' })).toBe(
      'Không tải được [2 video]',
    )
    expect(say({ ...video, kind: 'utility', name: 'Tải video' })).toBe(
      'Tiện ích [Tải video] đã sẵn sàng',
    )
  })

  it('leads to the video downloader, and can be filtered', () => {
    const none = { accountIds: new Set<number>(), proxyIds: new Set<number>() }
    expect(activityDestination(item(video), none)).toEqual({ kind: 'utility', id: 'video' })
    const filter: ActivityFilter = {
      text: '',
      unread: false,
      actors: new Set(),
      kinds: new Set(['video']),
      verbs: new Set(['failed']),
    }
    expect(matchesActivity(t, item({ ...video, action: 'failed' }), filter)).toBe(true)
    expect(matchesActivity(t, item(video), filter)).toBe(false)
  })
})

describe('activitySentence', () => {
  it('says who did what to which account', () => {
    expect(say({})).toBe('[AI] đã sửa ghi chú của [#2 (Shop giày)]')
    expect(say({ actor: 'user', fields: ['password'] })).toBe(
      '[Bạn] đã đổi mật khẩu của [#2 (Shop giày)]',
    )
    expect(say({ fields: ['password', 'totp', 'nickname'] })).toBe(
      '[AI] đã sửa mật khẩu, khóa 2FA, tên gợi nhớ của [#2 (Shop giày)]',
    )
    expect(say({ action: 'create', fields: [], name: '' })).toBe('[AI] đã thêm tài khoản [#2]')
    expect(say({ action: 'restore', fields: [] })).toBe('[AI] đã khôi phục [#2 (Shop giày)]')
    expect(say({ action: 'purge', fields: [] })).toBe('[AI] đã xóa vĩnh viễn [#2 (Shop giày)]')
  })

  it('counts a group and names its type when there is one', () => {
    const group = { fields: [], targetIds: many(100), name: '' }
    expect(say({ ...group, action: 'create' })).toBe('[AI] đã thêm [100 tài khoản] Facebook')
    // Tên loại là một đoạn riêng để vẽ icon trước tên.
    expect(activitySentence(t, item({ ...group, action: 'create' })).at(-1)).toEqual({
      text: 'Facebook',
      bold: false,
      type: true,
    })
    expect(say({ ...group, action: 'create', typeName: null })).toBe('[AI] đã thêm [100 tài khoản]')
    expect(say({ ...group, action: 'delete' })).toBe('[AI] đã chuyển [100 tài khoản] vào Thùng rác')
  })

  it('covers proxies and cookies', () => {
    const proxy = { kind: 'proxy' as const, name: 'HN-02', typeName: null, fields: [] }
    expect(say({ ...proxy, action: 'create' })).toBe('[AI] đã thêm proxy [HN-02]')
    expect(say({ ...proxy, action: 'update', fields: ['port'] })).toBe('[AI] đã sửa proxy [HN-02]')
    expect(say({ ...proxy, action: 'delete' })).toBe('[AI] đã xóa proxy [HN-02]')
    expect(say({ ...proxy, action: 'create', targetIds: [1, 2], name: '' })).toBe(
      '[AI] đã thêm [2 proxy]',
    )
    expect(say({ ...proxy, action: 'delete', targetIds: [1, 2], name: '' })).toBe(
      '[AI] đã xóa [2 proxy]',
    )
    expect(say({ ...proxy, action: 'update', targetIds: [1, 2], name: '' })).toBe(
      '[AI] đã sửa [2 proxy]',
    )
    const cookie = { kind: 'cookie' as const, fields: [], name: 'Kênh phụ', targetIds: [4] }
    expect(say({ ...cookie, action: 'create', amount: 24 })).toBe(
      '[AI] đã nhập 24 cookie vào [#4 (Kênh phụ)]',
    )
    expect(say({ ...cookie, action: 'update', amount: 1 })).toBe(
      '[AI] đã sửa 1 cookie của [#4 (Kênh phụ)]',
    )
    expect(say({ ...cookie, action: 'delete', amount: 3 })).toBe(
      '[AI] đã xóa 3 cookie của [#4 (Kênh phụ)]',
    )
    expect(say({ ...cookie, action: 'restore', amount: 3 })).toBe(
      '[AI] đã khôi phục 3 cookie của [#4 (Kênh phụ)]',
    )
  })

  it('shows a name with special characters as it is', () => {
    expect(say({ name: '<b>{{actor}}</b> $t(x)' })).toBe(
      '[AI] đã sửa ghi chú của [#2 (<b>{{actor}}</b> $t(x))]',
    )
  })

  it('never leaves an empty part', () => {
    for (const p of activitySentence(t, item())) expect(p.text).not.toBe('')
  })
})

describe('activityTargetLabel and activityDetail', () => {
  it('label', () => {
    expect(activityTargetLabel(t, item())).toBe('#2 (Shop giày)')
    expect(activityTargetLabel(t, item({ name: '' }))).toBe('#2')
    expect(activityTargetLabel(t, item({ targetIds: many(12) }))).toBe('12 tài khoản')
    expect(activityTargetLabel(t, item({ kind: 'proxy', name: 'HN-02' }))).toBe('HN-02')
  })

  it('detail names fields, counts cookies, lists ids of a group', () => {
    expect(activityDetail(t, item({ fields: ['notes', 'tags'] }))).toBe('Ghi chú, Nhãn')
    expect(
      activityDetail(t, item({ kind: 'cookie', action: 'delete', fields: [], amount: 3 })),
    ).toBe('3 cookie')
    const added = { action: 'create' as const, fields: [] }
    expect(activityDetail(t, item(added))).toBe('Facebook')
    expect(activityDetail(t, item({ ...added, targetIds: [120, ...many(99)] }))).toBe(
      '#21 đến #120',
    )
    expect(activityDetail(t, item({ ...added, targetIds: [9, 3, 5] }))).toBe('#3, #5, #9')
    expect(activityDetail(t, item({ ...added, targetIds: [2, 4, 6, 8, 10, 12] }))).toBe(
      '#2, #4, #6, #8, #10…',
    )
    expect(activityDetail(t, item({ action: 'delete', fields: [] }))).toBe(
      'Đã chuyển vào Thùng rác',
    )
    expect(
      activityDetail(t, item({ kind: 'proxy', action: 'delete', typeName: null, fields: [] })),
    ).toBe('')
  })
})

describe('activityTime', () => {
  const now = new Date(2026, 11, 24, 15, 30, 0)
  const at = (d: Date) => activityTime(t, d.toISOString(), now, 'vi')
  it('goes from minutes to a date', () => {
    expect(at(new Date(2026, 11, 24, 15, 29, 30))).toBe('Vừa xong')
    // Đồng hồ máy chỉnh lùi: không ra số âm.
    expect(at(new Date(2026, 11, 24, 15, 31, 0))).toBe('Vừa xong')
    expect(at(new Date(2026, 11, 24, 15, 25, 0))).toBe('5 phút trước')
    expect(at(new Date(2026, 11, 24, 13, 30, 0))).toBe('2 giờ trước')
    expect(at(new Date(2026, 11, 24, 9, 12, 0))).toBe('Hôm nay lúc 09:12')
    expect(at(new Date(2026, 11, 23, 21, 14, 0))).toBe('Hôm qua lúc 21:14')
    expect(at(new Date(2026, 11, 22, 16, 5, 0))).toBe('22/12 lúc 16:05')
    expect(at(new Date(2025, 11, 22, 16, 5, 0))).toBe('22/12/2025 lúc 16:05')
  })
})

describe('matchesActivity', () => {
  const none: ActivityFilter = {
    text: '',
    unread: false,
    actors: new Set(),
    kinds: new Set(),
    verbs: new Set(),
  }
  const ok = (filter: Partial<ActivityFilter>, patch: Partial<ActivityItem> = {}) =>
    matchesActivity(t, item(patch), { ...none, ...filter })

  it('filters by unread, who, kind and action; no chip means all', () => {
    expect(ok({})).toBe(true)
    expect(ok({ unread: true })).toBe(true)
    expect(ok({ unread: true }, { read: true })).toBe(false)
    expect(ok({ actors: new Set(['user']) })).toBe(false)
    expect(ok({ kinds: new Set(['proxy', 'account']) })).toBe(true)
    expect(ok({ verbs: new Set(['delete']) })).toBe(false)
    expect(ok({ verbs: new Set(['delete']) }, { action: 'purge' })).toBe(true)
    expect(ok({ verbs: new Set(['create']) }, { action: 'restore' })).toBe(true)
  })

  it('searches the sentence, details and ids without accents', () => {
    expect(ok({ text: ' shop giay ' })).toBe(true)
    expect(ok({ text: 'SUA GHI CHU' })).toBe(true)
    expect(ok({ text: 'facebook' }, { action: 'create', fields: [] })).toBe(true)
    expect(ok({ text: 'mat khau' })).toBe(false)
    expect(ok({ text: '#25' }, { targetIds: many(10), name: '' })).toBe(true)
    expect(ok({ text: '25' }, { targetIds: many(10), name: '' })).toBe(true)
    expect(ok({ text: '#99' }, { targetIds: many(10), name: '' })).toBe(false)
  })
})

describe('activityDestination', () => {
  const live = { accountIds: new Set([2, 3]), proxyIds: new Set([7]) }
  it('goes to what still exists', () => {
    expect(activityDestination(item({ targetIds: [2, 3, 9] }), live)).toEqual({
      kind: 'accounts',
      ids: [2, 3],
    })
    expect(activityDestination(item({ kind: 'cookie' }), live)).toEqual({
      kind: 'accounts',
      ids: [2],
    })
    expect(activityDestination(item({ kind: 'proxy', targetIds: [7] }), live)).toEqual({
      kind: 'proxies',
      id: 7,
    })
    expect(activityDestination(item({ kind: 'proxy', targetIds: [6, 7, 8] }), live)).toEqual({
      kind: 'proxies',
      id: 7,
    })
  })

  it('goes to the trash for a deleted account, nowhere for what is gone', () => {
    expect(activityDestination(item({ action: 'delete', targetIds: [9] }), live)).toEqual({
      kind: 'trash',
    })
    expect(activityDestination(item({ action: 'purge', targetIds: [9] }), live)).toBeNull()
    expect(
      activityDestination(item({ kind: 'proxy', action: 'delete', targetIds: [8] }), live),
    ).toBeNull()
  })
})
