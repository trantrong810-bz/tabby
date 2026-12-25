import { beforeEach, describe, expect, it } from 'vitest'
import type { DatabaseSync } from 'node:sqlite'
import { openDatabase } from './db'
import { createRepository } from './repository'
import { MuseStore } from './muse-store'

let db: DatabaseSync
let store: MuseStore
let id: number
let clock: Date

beforeEach(() => {
  db = openDatabase(':memory:')
  const repo = createRepository(db)
  const type = repo.createAccountType({ name: 'M', homeUrl: 'https://muse.ai/' })
  id = repo.createAccount({ typeId: type.id }).id
  clock = new Date(2026, 11, 25, 9, 0)
  store = new MuseStore(db, () => clock)
})

const quota = { weekUsed: 36, weekResetsOn: '2026-12-31', extraUsed: 2, extraLeft: 1.9e9 }

describe('MuseStore', () => {
  it('starts empty', () => {
    expect(store.usage(id)).toEqual({
      accountId: id,
      quota: null,
      readAt: null,
      error: null,
      videosToday: 0,
      videosDay: 0,
      countingSince: null,
      videosUnread: false,
      tasksDone: 0,
      tasksFailed: 0,
      tasksSince: null,
      tasksUnread: false,
    })
  })

  it('keeps the last numbers when a later read fails, and clears the error on success', () => {
    store.saveQuota(id, quota)
    const readAt = clock.toISOString()
    clock = new Date(2026, 11, 25, 10, 0)
    store.saveError(id, 'signedOut')
    expect(store.usage(id)).toMatchObject({ quota, readAt, error: 'signedOut' })
    store.saveQuota(id, { ...quota, weekUsed: 50, extraUsed: null, extraLeft: null })
    expect(store.usage(id)).toMatchObject({
      quota: { ...quota, weekUsed: 50, extraUsed: null, extraLeft: null },
      readAt: clock.toISOString(),
      error: null,
    })
  })

  it('has no quota yet when only an error was saved', () => {
    store.saveError(id, 'offline')
    expect(store.usage(id)).toMatchObject({ quota: null, readAt: null, error: 'offline' })
  })

  it('does not count videos that were there at the first read', () => {
    store.saveVideos(id, ['b', 'a'])
    expect(store.usage(id)).toMatchObject({
      videosToday: 0,
      videosDay: 0,
      countingSince: clock.toISOString(),
    })
  })

  it('counts new videos today and in the last 24 hours', () => {
    clock = new Date(2026, 11, 24, 8, 0)
    store.saveVideos(id, [])
    store.saveVideos(id, ['a'])
    clock = new Date(2026, 11, 24, 20, 0)
    store.saveVideos(id, ['c', 'b', 'a'])
    clock = new Date(2026, 11, 25, 9, 0)
    store.saveVideos(id, ['d', 'c', 'b', 'a'])
    expect(store.usage(id)).toMatchObject({ videosToday: 1, videosDay: 3 })
    expect(store.usage(id).countingSince).toBe(new Date(2026, 11, 24, 8, 0).toISOString())
  })

  it('remembers older videos shown later without counting them, and never counts one twice', () => {
    store.saveVideos(id, ['b'])
    store.saveVideos(id, ['b', 'a'])
    store.saveVideos(id, ['a'])
    store.saveVideos(id, ['b', 'a'])
    expect(store.usage(id).videosDay).toBe(0)
  })

  it('saving quota or an error keeps the counting start', () => {
    store.saveVideos(id, ['a'])
    store.saveQuota(id, quota)
    store.saveError(id, 'unreadable')
    expect(store.usage(id).countingSince).toBe(clock.toISOString())
  })

  it('adds up task results', () => {
    store.addTasks(id, 1, 0)
    store.addTasks(id, 2, 1)
    expect(store.usage(id)).toMatchObject({ tasksDone: 3, tasksFailed: 1 })
  })

  const ok = (key: string) => ({ key, failed: false })
  const bad = (key: string) => ({ key, failed: true })

  it('counts only tasks that came after the first read', () => {
    store.saveTasks(id, [bad('b'), ok('a')])
    expect(store.usage(id)).toMatchObject({
      tasksDone: 0,
      tasksFailed: 0,
      tasksSince: clock.toISOString(),
    })
    const since = clock.toISOString()
    clock = new Date(2026, 11, 25, 10, 0)
    store.saveTasks(id, [ok('e'), bad('d'), ok('c'), bad('b'), ok('a'), ok('older')])
    store.saveTasks(id, [ok('e'), bad('d'), ok('c'), bad('b'), ok('a'), ok('older')])
    expect(store.usage(id)).toMatchObject({ tasksDone: 2, tasksFailed: 1, tasksSince: since })
  })

  it('does not count old tasks that only showed up after the first read', () => {
    store.saveTasks(id, [])
    store.saveTasks(id, [ok('2026-12-25 08:59 new'), ok('2026-12-25 08:57 old')])
    expect(store.usage(id)).toMatchObject({ tasksDone: 1, tasksFailed: 0 })
  })

  it('counts the first tasks of an account that had none, and follows a changed outcome', () => {
    store.saveTasks(id, [])
    store.saveTasks(id, [ok('a')])
    expect(store.usage(id)).toMatchObject({ tasksDone: 1, tasksFailed: 0 })
    store.saveTasks(id, [bad('a')])
    expect(store.usage(id)).toMatchObject({ tasksDone: 0, tasksFailed: 1 })
  })

  it('does not count a task twice when the AI also reported it', () => {
    store.saveTasks(id, [])
    store.addTasks(id, 1, 0)
    expect(store.usage(id)).toMatchObject({ tasksDone: 1, tasksFailed: 0 })
    store.saveTasks(id, [ok('a')])
    expect(store.usage(id)).toMatchObject({ tasksDone: 1, tasksFailed: 0 })
    // Muse ghi như việc xong nhưng AI báo lỗi: tin AI.
    store.saveTasks(id, [ok('b'), ok('a')])
    store.addTasks(id, 0, 1)
    expect(store.usage(id)).toMatchObject({ tasksDone: 1, tasksFailed: 1 })
  })

  it('keeps results reported before the first read of Activity', () => {
    store.addTasks(id, 5, 2)
    store.saveTasks(id, [ok('a')])
    expect(store.usage(id)).toMatchObject({ tasksDone: 5, tasksFailed: 2 })
    store.saveTasks(id, [bad('c'), ok('b'), ok('a')])
    expect(store.usage(id)).toMatchObject({ tasksDone: 6, tasksFailed: 3 })
  })

  it('remembers which part could not be read, without touching the counts', () => {
    store.saveReads(id, { videosFailed: true, tasksFailed: false })
    expect(store.usage(id)).toMatchObject({ videosUnread: true, tasksUnread: false })
    store.saveTasks(id, [])
    store.saveTasks(id, [ok('a')])
    store.saveReads(id, { videosFailed: false, tasksFailed: true })
    expect(store.usage(id)).toMatchObject({
      videosUnread: false,
      tasksUnread: true,
      tasksDone: 1,
      tasksSince: clock.toISOString(),
    })
  })

  it('is removed with the account', () => {
    store.saveQuota(id, quota)
    store.saveVideos(id, ['a'])
    store.addTasks(id, 1, 0)
    store.saveTasks(id, [ok('a')])
    db.prepare('DELETE FROM accounts WHERE id = ?').run(id)
    for (const table of ['muse_quota', 'muse_videos', 'muse_tasks', 'muse_activity', 'muse_reads'])
      expect(db.prepare(`SELECT count(*) AS n FROM ${table}`).get()?.n).toBe(0)
  })
})
