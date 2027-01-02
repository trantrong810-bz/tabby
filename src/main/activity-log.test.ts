import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ActivityEntry } from '../shared/activity'
import { ACTIVITY_FRESH_MS, ACTIVITY_MERGE_MS, ActivityLog } from './activity-log'
import { openDatabase } from './db'

const entry = (patch: Partial<ActivityEntry> = {}): ActivityEntry => ({
  actor: 'ai',
  kind: 'account',
  action: 'update',
  targetIds: [2],
  name: 'Shop giày',
  typeName: 'Facebook',
  fields: ['notes'],
  amount: null,
  ...patch,
})
const T0 = Date.parse('2026-12-24T10:00:00.000Z')
const at = (ms: number): Date => new Date(T0 + ms)

describe('ActivityLog', () => {
  let log: ActivityLog
  const onChange = vi.fn()
  const items = (accountId: number | null = null) => log.list({ limit: 100, accountId }).items
  const unseen = () => log.list({ limit: 1, accountId: null }).unseen

  beforeEach(() => {
    onChange.mockClear()
    log = new ActivityLog(openDatabase(':memory:'), onChange)
  })

  it('keeps every field, newest first, and reports the change', () => {
    log.record(entry(), at(0))
    log.record(entry({ kind: 'cookie', action: 'create', amount: 24, fields: [] }), at(1))
    expect(items().map((i) => i.kind)).toEqual(['cookie', 'account'])
    expect(items()[1]).toEqual({
      ...entry(),
      id: expect.any(Number) as number,
      at: at(0).toISOString(),
      read: false,
    })
    expect(items()[0]!.amount).toBe(24)
    expect(onChange).toHaveBeenCalledTimes(2)
  })

  it('always tells the user about finished videos, one by one', () => {
    const video = entry({ actor: 'user', kind: 'video', action: 'done', fields: [] })
    log.record(video, at(0))
    log.record({ ...video, targetIds: [3] }, at(1))
    expect(items()).toHaveLength(2)
    expect(items()[0]!.read).toBe(false)
    expect(unseen()).toBe(2)
  })

  it('counts only what AI did; what the user did is already read', () => {
    log.record(entry({ actor: 'user' }), at(0))
    expect(unseen()).toBe(0)
    expect(items()[0]!.read).toBe(true)
    log.record(entry(), at(1))
    expect(unseen()).toBe(1)
  })

  it('ignores an entry without targets', () => {
    log.record(entry({ targetIds: [] }), at(0))
    expect(items()).toEqual([])
    expect(onChange).not.toHaveBeenCalled()
  })

  it('merges the same step on more accounts into one row at the latest time', () => {
    log.record(entry({ action: 'create', fields: [], targetIds: [1], name: 'A' }), at(0))
    log.record(entry({ action: 'create', fields: [], targetIds: [2], name: 'B' }), at(30_000))
    log.record(entry({ action: 'create', fields: [], targetIds: [3], name: 'C' }), at(80_000))
    expect(items()).toHaveLength(1)
    expect(items()[0]).toMatchObject({
      targetIds: [1, 2, 3],
      name: '',
      typeName: 'Facebook',
      at: at(80_000).toISOString(),
    })
    expect(unseen()).toBe(1)
  })

  it('drops the type name when the merged accounts have different types', () => {
    log.record(entry({ action: 'delete', fields: [], targetIds: [1] }), at(0))
    log.record(entry({ action: 'delete', fields: [], targetIds: [2], typeName: 'Gmail' }), at(1))
    expect(items()[0]).toMatchObject({ targetIds: [1, 2], typeName: null })
  })

  it('merges edits of the same account and adds the fields together', () => {
    log.record(entry({ fields: ['notes'] }), at(0))
    log.record(entry({ fields: ['tags', 'notes'], name: 'Tên mới' }), at(1))
    expect(items()).toHaveLength(1)
    expect(items()[0]).toMatchObject({
      targetIds: [2],
      fields: ['notes', 'tags'],
      name: 'Tên mới',
    })
  })

  it('does not merge different fields of different accounts', () => {
    log.record(entry({ fields: ['notes'] }), at(0))
    log.record(entry({ fields: ['tags'], targetIds: [3] }), at(1))
    expect(items()).toHaveLength(2)
  })

  it('adds up cookies of the same account but keeps accounts apart', () => {
    const cookies = entry({ kind: 'cookie', action: 'delete', fields: [], amount: 2 })
    log.record(cookies, at(0))
    log.record({ ...cookies, amount: 3 }, at(1))
    log.record({ ...cookies, targetIds: [9], amount: 1 }, at(2))
    expect(items().map((i) => [i.targetIds, i.amount])).toEqual([
      [[9], 1],
      [[2], 5],
    ])
  })

  it('starts a new row after the merge window, for another actor, or once seen or read', () => {
    log.record(entry(), at(0))
    log.record(entry(), at(ACTIVITY_MERGE_MS + 1))
    expect(items()).toHaveLength(2)
    log.record(entry({ actor: 'user' }), at(ACTIVITY_MERGE_MS + 2))
    expect(items()).toHaveLength(3)
    log.record(entry(), at(ACTIVITY_MERGE_MS + 3))
    log.markSeen()
    log.record(entry(), at(ACTIVITY_MERGE_MS + 4))
    expect(items()).toHaveLength(5)
    expect(unseen()).toBe(1)
    log.setRead([items()[0]!.id], true)
    log.record(entry(), at(ACTIVITY_MERGE_MS + 5))
    expect(items()).toHaveLength(6)
  })

  it('merges what the user did, though it is already read', () => {
    log.record(entry({ actor: 'user' }), at(0))
    log.record(entry({ actor: 'user', fields: ['tags'] }), at(1))
    expect(items()).toHaveLength(1)
  })

  it('leaves out edits and cookies that belong to adding the account', () => {
    log.record(entry({ action: 'create', fields: [], targetIds: [1, 2] }), at(0))
    log.record(entry({ fields: ['password'], targetIds: [2] }), at(ACTIVITY_FRESH_MS - 1))
    log.record(
      entry({ kind: 'cookie', action: 'create', fields: [], amount: 5, targetIds: [1] }),
      at(ACTIVITY_FRESH_MS - 1),
    )
    expect(items()).toHaveLength(1)
    log.record(entry({ fields: ['password'], targetIds: [2] }), at(ACTIVITY_FRESH_MS + 1))
    expect(items()).toHaveLength(2)
  })

  it('does not hide an edit by someone else, a delete, or a proxy with the same id', () => {
    log.record(entry({ action: 'create', fields: [], targetIds: [2] }), at(0))
    log.record(entry({ actor: 'user' }), at(1))
    log.record(entry({ kind: 'proxy', fields: ['port'] }), at(2))
    log.record(entry({ action: 'delete', fields: [] }), at(3))
    expect(items()).toHaveLength(4)
  })

  it('forgets an account that was added and discarded', () => {
    log.record(entry({ action: 'create', fields: [], targetIds: [1] }), at(0))
    log.record(entry({ action: 'create', fields: [], targetIds: [2] }), at(1))
    log.forget(1)
    expect(items()[0]!.targetIds).toEqual([2])
    log.forget(2)
    expect(items()).toEqual([])
  })

  it('lists one account with its cookies, not a proxy with the same id', () => {
    log.record(entry({ targetIds: [2, 3], name: '' }), at(0))
    log.record(entry({ kind: 'proxy', action: 'create', fields: [], targetIds: [3] }), at(1))
    log.record(
      entry({ kind: 'cookie', action: 'delete', fields: [], amount: 1, targetIds: [3] }),
      at(2),
    )
    log.record(entry({ targetIds: [30] }), at(3))
    expect(items(3).map((i) => i.kind)).toEqual(['cookie', 'account'])
  })

  it('respects the limit but counts every unseen row', () => {
    log.record(entry({ targetIds: [1] }), at(0))
    log.record(entry({ kind: 'proxy' }), at(1))
    const page = log.list({ limit: 1, accountId: null })
    expect(page.items).toHaveLength(1)
    expect(page.unseen).toBe(2)
  })

  it('opening the panel clears the count and keeps rows unread', () => {
    log.record(entry(), at(0))
    log.markSeen()
    expect(unseen()).toBe(0)
    expect(items()[0]!.read).toBe(false)
    onChange.mockClear()
    log.markSeen()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('marks some or all rows read, back to unread, and removes one', () => {
    log.record(entry(), at(0))
    log.record(entry({ kind: 'proxy' }), at(1))
    const [proxy, account] = items()
    log.setRead([proxy!.id], true)
    expect(items().map((i) => i.read)).toEqual([true, false])
    log.setRead(null, true)
    expect(items().map((i) => i.read)).toEqual([true, true])
    expect(unseen()).toBe(0)
    log.setRead([account!.id], false)
    expect(items().map((i) => i.read)).toEqual([true, false])
    expect(unseen()).toBe(0)
    log.remove(account!.id)
    expect(items().map((i) => i.id)).toEqual([proxy!.id])
  })

  it('drops rows older than 90 days', () => {
    log.record(entry(), new Date('2026-01-01T00:00:00Z'))
    log.record(entry(), new Date('2026-06-01T00:00:00Z'))
    expect(log.prune(new Date('2026-06-02T00:00:00Z'))).toBe(1)
    expect(items()).toHaveLength(1)
  })
})
