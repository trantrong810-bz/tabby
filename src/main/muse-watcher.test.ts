import { beforeEach, describe, expect, it } from 'vitest'
import { openDatabase } from './db'
import { createRepository } from './repository'
import { MuseStore } from './muse-store'
import { AUTO_READ_MS, MuseWatcher, type MuseReading } from './muse-watcher'
import type { MuseUsage } from '../shared/types'

const good: MuseReading = {
  bars: [{ name: 'Free plan', text: '40% used\nWeekly limit resets on Dec 31', percent: null }],
  videos: ['a'],
}

let ids: number[]
let open: Set<number>
let locked: boolean
let clock: number
let started: number[]
let finish: ((r: MuseReading | Error) => void)[]
let published: MuseUsage[]
let watcher: MuseWatcher

beforeEach(() => {
  const db = openDatabase(':memory:')
  const repo = createRepository(db)
  const type = repo.createAccountType({ name: 'M', homeUrl: 'https://muse.ai/' })
  ids = [1, 2, 3].map(() => repo.createAccount({ typeId: type.id }).id)
  open = new Set()
  locked = false
  clock = new Date(2026, 11, 25, 9, 0).getTime()
  started = []
  finish = []
  published = []
  const now = (): Date => new Date(clock)
  watcher = new MuseWatcher({
    store: new MuseStore(db, now),
    accounts: () => ids.map((id) => ({ id, open: open.has(id) })),
    locked: () => locked,
    read: (id) => {
      started.push(id)
      return new Promise((resolve, reject) =>
        finish.push((r) => (r instanceof Error ? reject(r) : resolve(r))),
      )
    },
    publish: (usage) => published.push(usage),
    now,
  })
})

const settle = async (): Promise<void> => {
  for (let i = 0; i < 10; i++) await Promise.resolve()
}
const done = async (r: MuseReading | Error = good): Promise<void> => {
  finish.shift()!(r)
  await settle()
}

describe('MuseWatcher', () => {
  it('reads one account at a time, in order, and marks waiting ones as reading', async () => {
    watcher.request([ids[0]!, ids[1]!])
    await settle()
    expect(started).toEqual([ids[0]])
    expect(watcher.list().map((u) => u.reading)).toEqual([true, true, false])
    await done()
    expect(started).toEqual([ids[0], ids[1]])
    expect(watcher.usage(ids[0]!)).toMatchObject({
      reading: false,
      error: null,
      quota: { weekUsed: 40, weekResetsOn: '2026-12-31' },
      countingSince: new Date(clock).toISOString(),
    })
    await done()
    expect(watcher.list().every((u) => !u.reading)).toBe(true)
  })

  it('publishes when an account starts waiting and when its numbers change', async () => {
    watcher.request([ids[0]!])
    expect(published.at(-1)).toMatchObject({ accountId: ids[0], reading: true })
    await settle()
    await done()
    expect(published.at(-1)).toMatchObject({
      accountId: ids[0],
      reading: false,
      readAt: new Date(clock).toISOString(),
    })
  })

  it('ignores ids that are not Muse accounts and does not queue the same account twice', async () => {
    watcher.request([999, ids[0]!, ids[1]!, ids[1]!])
    watcher.request([ids[1]!])
    await settle()
    await done()
    await done()
    expect(started).toEqual([ids[0], ids[1]])
  })

  it('reads again when asked during a read (a video was just made)', async () => {
    watcher.request([ids[0]!])
    await settle()
    watcher.request([ids[0]!])
    await done()
    expect(started).toEqual([ids[0], ids[0]])
    expect(watcher.usage(ids[0]!).reading).toBe(true)
  })

  it('saves the reason when a read fails and goes on with the next account', async () => {
    watcher.request(ids)
    await settle()
    await done({ error: 'signedOut' })
    expect(watcher.usage(ids[0]!).error).toBe('signedOut')
    await done(new Error('boom'))
    expect(watcher.usage(ids[1]!).error).toBe('unreadable')
    await done({ bars: [], videos: null })
    expect(watcher.usage(ids[2]!)).toMatchObject({ error: 'unreadable', countingSince: null })
  })

  it('keeps the quota when only the library could not be read', async () => {
    watcher.request([ids[0]!])
    await settle()
    await done({ ...good, videos: null })
    expect(watcher.usage(ids[0]!)).toMatchObject({ error: null, countingSince: null })
  })

  it('saves new videos even when the usage part changed', async () => {
    watcher.request([ids[0]!])
    await settle()
    await done({ bars: [], videos: ['a'] })
    expect(watcher.usage(ids[0]!)).toMatchObject({
      error: 'unreadable',
      countingSince: new Date(clock).toISOString(),
    })
  })

  it('reads open accounts on tick, then again only after AUTO_READ_MS, failed or not', async () => {
    open.add(ids[1]!)
    watcher.tick()
    await settle()
    expect(started).toEqual([ids[1]])
    await done({ error: 'offline' })
    clock += AUTO_READ_MS - 1
    watcher.tick()
    await settle()
    expect(started).toHaveLength(1)
    clock += 1
    watcher.tick()
    await settle()
    expect(started).toHaveLength(2)
  })

  it('does nothing while locked and continues waiting accounts on the next tick', async () => {
    locked = true
    open.add(ids[0]!)
    watcher.tick()
    watcher.request([ids[1]!])
    await settle()
    expect(started).toEqual([])
    locked = false
    watcher.tick()
    await settle()
    expect(started).toEqual([ids[1]])
    await done()
    expect(started).toEqual([ids[1], ids[0]])
  })

  it('drops a waiting account that was deleted', async () => {
    watcher.request([ids[0]!, ids[1]!])
    await settle()
    const gone = ids[1]!
    ids = ids.filter((id) => id !== gone)
    await done()
    expect(started).not.toContain(gone)
  })

  it('does not save a result for an account deleted during the read', async () => {
    watcher.request([ids[0]!])
    await settle()
    ids = ids.slice(1)
    const before = published.length
    await done()
    expect(published.length).toBe(before)
  })

  it('readNow resolves with the numbers of that read; rejects for other accounts and when locked', async () => {
    const p = watcher.readNow(ids[0]!)
    await settle()
    await done()
    await expect(p).resolves.toMatchObject({ quota: { weekUsed: 40 }, reading: false })
    await expect(watcher.readNow(999)).rejects.toThrow('not a Muse account')
    locked = true
    await expect(watcher.readNow(ids[0]!)).rejects.toThrow('locked')
  })

  it('readNow rejects when its account is deleted before its turn', async () => {
    watcher.request([ids[0]!])
    await settle()
    const p = watcher.readNow(ids[1]!)
    const check = expect(p).rejects.toThrow('not a Muse account')
    ids = [ids[0]!]
    await done()
    await check
  })

  it('report adds the result, publishes it and reads the account again', async () => {
    expect(watcher.report(ids[0]!, 2, 1)).toMatchObject({ tasksDone: 2, tasksFailed: 1 })
    expect(published.at(-1)).toMatchObject({ tasksDone: 2, tasksFailed: 1, reading: true })
    await settle()
    expect(started).toEqual([ids[0]])
    expect(() => watcher.report(999, 1, 0)).toThrow('not a Muse account')
  })
})
