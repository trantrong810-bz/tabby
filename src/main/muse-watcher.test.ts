import { beforeEach, describe, expect, it } from 'vitest'
import type { MusePart, MuseUsage } from '../shared/types'
import { openDatabase } from './db'
import type { MuseMessage } from './muse-chats'
import { MuseStore } from './muse-store'
import {
  AUTO_READ_MS,
  CHATS_READ_MS,
  MAX_PARALLEL,
  MAX_RETRIES,
  MuseWatcher,
  RETRY_MS,
  type MuseAccountState,
  type MuseAsk,
  type MuseReading,
} from './muse-watcher'
import { createRepository } from './repository'

const BOTH: MusePart[] = ['quota', 'chats']
const bars = [{ name: 'Free plan', text: '40% used\nWeekly limit resets on Dec 31', percent: null }]
const video = (id: string): MuseMessage => ({ id, kind: 'video', videos: 1 })
const chats = (...messages: MuseMessage[]) => ({
  chats: [{ id: 'main', messages }],
  incomplete: false,
})

let ids: number[]
let state: Map<number, MuseAccountState>
let locked: boolean
let clock: number
let started: { id: number; ask: MuseAsk; end: (r: MuseReading | Error) => void }[]
let published: MuseUsage[]
let store: MuseStore
let watcher: MuseWatcher

beforeEach(() => {
  const db = openDatabase(':memory:')
  const repo = createRepository(db)
  const type = repo.createAccountType({ name: 'M', homeUrl: 'https://muse.ai/' })
  ids = [1, 2, 3, 4, 5].map(() => repo.createAccount({ typeId: type.id }).id)
  state = new Map()
  locked = false
  clock = new Date(2026, 11, 25, 9, 0).getTime()
  started = []
  published = []
  const now = (): Date => new Date(clock)
  store = new MuseStore(db, now)
  watcher = new MuseWatcher({
    store,
    accounts: () => ids.map((id) => ({ id, state: state.get(id) ?? 'closed' })),
    locked: () => locked,
    read: (id, ask) =>
      new Promise((resolve, reject) =>
        started.push({ id, ask, end: (r) => (r instanceof Error ? reject(r) : resolve(r)) }),
      ),
    publish: (usage) => published.push(usage),
    now,
  })
})

const settle = async (): Promise<void> => {
  for (let i = 0; i < 12; i++) await Promise.resolve()
}
/** Phần được hỏi đều đọc tốt. */
const good = (ask: MuseAsk): MuseReading => ({
  bars: ask.quota ? bars : null,
  chats: ask.chats ? chats() : null,
})
let ended = new Set<object>()
beforeEach(() => {
  ended = new Set()
})
const running = () => started.filter((s) => !ended.has(s))
const end = async (id: number, result?: MuseReading | Error): Promise<void> => {
  const run = running().find((s) => s.id === id)!
  ended.add(run)
  run.end(result ?? good(run.ask))
  await settle()
}
const endAll = async (): Promise<void> => {
  while (running().length > 0) await end(running()[0]!.id)
}
const tick = async (ms = 0): Promise<number> => {
  clock += ms
  watcher.tick()
  await settle()
  return started.length
}
/** Qua lượt đọc lúc mở app, rồi quên các lượt đó. */
const open = async (): Promise<void> => {
  await tick()
  await endAll()
  started = []
  published = []
}
const order = () => started.map((s) => s.id)
const parts = (ask: MuseAsk): string => `${ask.quota ? 'q' : ''}${ask.chats ? 'c' : ''}`

describe('MuseWatcher when the app opens', () => {
  it('reads every account once: viewing, running, then the rest, three at a time', async () => {
    state.set(ids[4]!, 'viewing').set(ids[2]!, 'running')
    await tick()
    expect(order()).toEqual([ids[4], ids[2], ids[0]])
    expect(started).toHaveLength(MAX_PARALLEL)
    await end(ids[2]!)
    expect(order()).toEqual([ids[4], ids[2], ids[0], ids[1]])
    await endAll()
    // Hạn mức của mọi tài khoản trước, rồi mới tới khung chat, cùng thứ tự.
    const all = [ids[4], ids[2], ids[0], ids[1], ids[3]]
    expect(order()).toEqual([...all, ...all])
    expect(started.map((s) => parts(s.ask)).join('')).toBe('qqqqqccccc')
    expect(started.slice(5).every((s) => s.ask.chats?.full)).toBe(true)
    // Tài khoản không mở thì không đọc lại nữa.
    state.clear()
    expect(await tick(AUTO_READ_MS)).toBe(10)
  })

  it('waits until the app is unlocked', async () => {
    locked = true
    expect(await tick()).toBe(0)
    locked = false
    expect(await tick()).toBe(3)
  })

  it('stops starting reads when the app locks, keeps the ones running, then goes on', async () => {
    await tick()
    locked = true
    await end(ids[0]!)
    expect(store.usage(ids[0]!).readAt).not.toBeNull()
    expect(started).toHaveLength(3)
    locked = false
    expect(await tick()).toBe(4)
  })
})

describe('MuseWatcher later', () => {
  it('reads the chats of viewing and running accounts every 5 minutes, limits every 30', async () => {
    state.set(ids[0]!, 'viewing').set(ids[1]!, 'running')
    await open()
    expect(await tick(CHATS_READ_MS - 1)).toBe(0)
    expect(await tick(1)).toBe(2)
    expect(started.map((s) => parts(s.ask))).toEqual(['c', 'c'])
    expect(started[0]!.ask.chats?.full).toBe(false)
    await endAll()
    for (let i = 2; i < AUTO_READ_MS / CHATS_READ_MS; i++) {
      await tick(CHATS_READ_MS)
      await endAll()
    }
    expect(started.every((s) => parts(s.ask) === 'c')).toBe(true)
    started = []
    expect(await tick(CHATS_READ_MS)).toBe(2)
    expect(started.map((s) => parts(s.ask))).toEqual(['qc', 'qc'])
  })

  it('reads a sleeping account every 30 minutes only', async () => {
    state.set(ids[0]!, 'sleeping')
    await open()
    expect(await tick(CHATS_READ_MS)).toBe(0)
    expect(await tick(AUTO_READ_MS - CHATS_READ_MS)).toBe(1)
    expect(parts(started[0]!.ask)).toBe('qc')
  })

  it('reads an account at once when it is opened after its last read got old', async () => {
    await open()
    clock += CHATS_READ_MS
    state.set(ids[3]!, 'viewing')
    expect(await tick()).toBe(1)
    expect(started[0]).toMatchObject({ id: ids[3], ask: { quota: false } })
  })

  it('reads a new account that is open, not one that is closed', async () => {
    const [last] = ids.splice(4, 1)
    await open()
    ids.push(last!)
    expect(await tick()).toBe(0)
    state.set(last!, 'running')
    expect(await tick()).toBe(1)
    expect(parts(started[0]!.ask)).toBe('qc')
  })

  it('does not queue a part twice while it waits or is being read', async () => {
    state.set(ids[0]!, 'viewing')
    await open()
    expect(await tick(CHATS_READ_MS)).toBe(1)
    expect(await tick(CHATS_READ_MS)).toBe(1)
    await endAll()
    expect(started).toHaveLength(1)
  })
})

describe('MuseWatcher when a part fails', () => {
  it('tries that part again after 2 minutes, three times, even for a closed account', async () => {
    await tick()
    const bad = ids[0]!
    while (running().length > 0) {
      const next = running()[0]!
      await end(next.id, next.id === bad && next.ask.chats ? { bars, chats: null } : undefined)
    }
    started = []
    for (let i = 1; i <= MAX_RETRIES; i++) {
      expect(await tick(RETRY_MS - 1)).toBe(i - 1)
      expect(await tick(1)).toBe(i)
      expect(parts(started.at(-1)!.ask)).toBe('c')
      expect(started.at(-1)!.ask.chats?.full).toBe(true)
      await end(bad, { bars: null, chats: null })
    }
    expect(await tick(RETRY_MS)).toBe(MAX_RETRIES)
    state.set(bad, 'running')
    expect(await tick(CHATS_READ_MS - RETRY_MS)).toBe(MAX_RETRIES + 1)
  })

  it.each<[string, MuseReading | Error, Partial<MuseUsage>]>([
    ['offline', { error: 'offline' }, { error: 'offline', chatsError: 'offline' }],
    ['a crash', new Error('boom'), { error: 'unreadable', chatsError: 'unreadable' }],
    ['no limits', { bars: [], chats: chats() }, { error: 'unreadable', chatsError: null }],
    ['no chats', { bars, chats: null }, { error: null, chatsError: 'unreadable' }],
  ])('says so: %s', async (_name, result, want) => {
    watcher.request([ids[0]!], BOTH)
    await end(ids[0]!, result)
    expect(watcher.usage(ids[0]!)).toMatchObject(want)
  })

  it('a failed read of the chats alone says nothing about the limits', async () => {
    watcher.request([ids[0]!], ['chats'])
    await end(ids[0]!, { error: 'offline' })
    expect(watcher.usage(ids[0]!)).toMatchObject({ error: null, chatsError: 'offline' })
  })

  it('keeps what it could read when some chats could not be read', async () => {
    watcher.request([ids[0]!], ['chats'])
    await end(ids[0]!, { bars: null, chats: { ...chats(video('1')), incomplete: true } })
    expect(watcher.usage(ids[0]!)).toMatchObject({
      videosToday: 1,
      chatsError: 'partial',
      chatsReadAt: new Date(clock).toISOString(),
    })
  })

  it('does not hurry for a signed-out account, and notices when it is signed in again', async () => {
    const id = ids[0]!
    state.set(id, 'viewing')
    await tick()
    await end(id)
    await endAll()
    started = []
    await tick(CHATS_READ_MS)
    await end(id, { error: 'signedOut' })
    expect(watcher.usage(id)).toMatchObject({ error: 'signedOut', chatsError: 'signedOut' })
    expect(await tick(RETRY_MS)).toBe(1)
    await tick(CHATS_READ_MS - RETRY_MS)
    await end(id)
    expect(watcher.usage(id)).toMatchObject({ error: null, chatsError: null })
  })
})

describe('MuseWatcher when asked', () => {
  it('reads only the part asked for, thoroughly', async () => {
    await open()
    watcher.request([ids[0]!], ['quota'])
    watcher.request([ids[1]!], ['chats'])
    expect(started.map((s) => parts(s.ask))).toEqual(['q', 'c'])
    expect(started[1]!.ask.chats?.full).toBe(true)
    expect(watcher.usage(ids[0]!)).toMatchObject({ reading: true, chatsReading: false })
    expect(watcher.usage(ids[1]!)).toMatchObject({ reading: false, chatsReading: true })
    expect(published.map((u) => [u.accountId, u.reading, u.chatsReading])).toEqual([
      [ids[0], true, false],
      [ids[1], false, true],
    ])
  })

  it('goes before the reads that were waiting, and joins the one of the same account', async () => {
    await tick()
    expect(order()).toEqual(ids.slice(0, 3))
    watcher.request([ids[4]!], ['chats'])
    await end(ids[0]!)
    expect(order().at(-1)).toBe(ids[4])
    await endAll()
    expect(order().slice(0, 5)).toEqual([ids[0], ids[1], ids[2], ids[4], ids[3]])
  })

  it('reads again after a read that is running, never the same account twice at once', async () => {
    watcher.request([ids[0]!], ['chats'])
    watcher.request([ids[0]!], ['chats'])
    watcher.request([ids[1]!], ['chats'])
    expect(order()).toEqual([ids[0], ids[1]])
    await end(ids[0]!)
    expect(order()).toEqual([ids[0], ids[1], ids[0]])
    expect(watcher.usage(ids[0]!).chatsReading).toBe(true)
    await endAll()
    expect(watcher.usage(ids[0]!).chatsReading).toBe(false)
  })

  it('reads the limits of all picked accounts before any chat', async () => {
    watcher.request(ids.slice(0, 4), BOTH)
    expect(started.map((s) => parts(s.ask))).toEqual(['q', 'q', 'q'])
    expect(watcher.usage(ids[0]!)).toMatchObject({ reading: true, chatsReading: true })
    await end(ids[0]!)
    expect(watcher.usage(ids[0]!)).toMatchObject({ reading: false, chatsReading: true })
    // Một tài khoản hỏng hạn mức không làm kẹt các tài khoản khác.
    await end(ids[1]!, new Error('boom'))
    await end(ids[2]!)
    // Còn hạn mức của tài khoản thứ tư: chưa đọc chat dù có chỗ trống.
    expect(started.map((s) => parts(s.ask))).toEqual(['q', 'q', 'q', 'q'])
    await end(ids[3]!)
    expect(started.slice(4).map((s) => parts(s.ask))).toEqual(['c', 'c', 'c'])
    await endAll()
    expect(order()).toEqual([...ids.slice(0, 4), ...ids.slice(0, 4)])
    expect(watcher.list().every((u) => !u.reading && !u.chatsReading)).toBe(true)
  })

  it('reads one account in a single visit', async () => {
    watcher.request([ids[0]!, 999], BOTH)
    expect(started.map((s) => parts(s.ask))).toEqual(['qc'])
    await endAll()
    expect(started).toHaveLength(1)
  })

  it('does not make picked accounts wait for the limits of the automatic reads', async () => {
    await tick()
    watcher.request([ids[3]!, ids[4]!], BOTH)
    await end(ids[0]!)
    await end(ids[1]!)
    await end(ids[3]!)
    await end(ids[4]!)
    expect(started.slice(-2).map((s) => [s.id, parts(s.ask)])).toEqual([
      [ids[3], 'c'],
      [ids[4], 'c'],
    ])
    // Lượt tự động thì vẫn chờ.
    expect(running().map((s) => s.id)).toContain(ids[2])
  })

  it('readNow does not wait for the limits of other accounts', async () => {
    await tick()
    const p = watcher.readNow(ids[4]!, BOTH)
    await end(ids[0]!)
    expect(started.at(-1)!.id).toBe(ids[4])
    expect(parts(started.at(-1)!.ask)).toBe('qc')
    await end(ids[4]!)
    await expect(p).resolves.toMatchObject({ reading: false, chatsReading: false })
  })

  it('readNow during the limits of its own account waits for the chats too', async () => {
    watcher.request(ids.slice(0, 2), BOTH)
    let done = false
    const p = watcher.readNow(ids[0]!, ['chats']).then(() => (done = true))
    await end(ids[0]!)
    expect(done).toBe(false)
    expect(parts(started.at(-1)!.ask)).toBe('c')
    await end(ids[0]!)
    await p
    await endAll()
    expect(started).toHaveLength(4)
  })

  it('ignores ids that are not Muse accounts, and nothing to read', async () => {
    watcher.request([999], BOTH)
    watcher.request([ids[0]!], [])
    await settle()
    expect(started).toEqual([])
    expect(published).toEqual([])
  })

  it('hands over what is already known and joins the new part to it', async () => {
    store.saveChats(ids[0]!, [{ id: 'main', messages: [video('1'), video('2')] }])
    watcher.request([ids[0]!], ['chats'])
    expect(started[0]!.ask.chats?.known).toEqual({ main: [video('1'), video('2')] })
    await end(ids[0]!, { bars: null, chats: chats(video('2'), video('3')) })
    expect(watcher.usage(ids[0]!)).toMatchObject({
      videosToday: 3,
      chatsReadAt: new Date(clock).toISOString(),
      chatsReading: false,
    })
    expect(published.at(-1)).toMatchObject({ videosToday: 3, chatsReading: false })
  })

  it('drops an account deleted while waiting or during its read', async () => {
    watcher.request(ids, ['chats'])
    const [gone, , , waiting] = ids as [number, number, number, number]
    ids = ids.filter((id) => id !== gone && id !== waiting)
    published = []
    await end(gone)
    await endAll()
    expect(order()).not.toContain(waiting)
    expect(published.some((u) => u.accountId === gone)).toBe(false)
  })

  it('goes on when saving fails', async () => {
    store.saveChats = () => {
      throw new Error('disk full')
    }
    watcher.request(ids, ['chats'])
    await endAll()
    expect(order()).toEqual(ids)
    expect(watcher.list().every((u) => !u.chatsReading)).toBe(true)
  })

  it('readNow resolves with the numbers of that read', async () => {
    const p = watcher.readNow(ids[0]!, BOTH)
    await end(ids[0]!, { bars, chats: chats(video('1')) })
    await expect(p).resolves.toMatchObject({
      quota: { weekUsed: 40, weekResetsOn: '2026-12-31' },
      videosToday: 1,
      reading: false,
      chatsReading: false,
    })
  })

  it('readNow resolves even when the read failed', async () => {
    const p = watcher.readNow(ids[0]!, ['quota'])
    await end(ids[0]!, new Error('boom'))
    await expect(p).resolves.toMatchObject({ error: 'unreadable' })
  })

  it('readNow rejects for other accounts, when locked, and for an account deleted meanwhile', async () => {
    await expect(watcher.readNow(999, BOTH)).rejects.toThrow('not a Muse account')
    const p = watcher.readNow(ids[0]!, BOTH)
    const check = expect(p).rejects.toThrow('not a Muse account')
    const gone = ids[0]!
    ids = ids.slice(1)
    await end(gone)
    await check
    locked = true
    await expect(watcher.readNow(ids[0]!, BOTH)).rejects.toThrow('locked')
  })
})
