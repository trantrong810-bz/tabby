import { beforeEach, describe, expect, it } from 'vitest'
import type { DatabaseSync } from 'node:sqlite'
import { openDatabase } from './db'
import { createRepository } from './repository'
import type { MuseMessage } from './muse-chats'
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
      videoSecondsToday: 0,
      videosWithoutLength: 0,
      requestsToday: 0,
      requestsWithVideo: 0,
      chatsReadAt: null,
      chatsError: null,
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

  const msg = (id: string, kind: MuseMessage['kind'], videos = 0): MuseMessage => ({
    id,
    kind,
    videos,
  })

  it('counts videos and requests of today over all chats', () => {
    store.saveChats(id, [
      { id: 'main', messages: [msg('1', 'ask'), msg('2', 'video', 2)] },
      { id: 'x', messages: [msg('3', 'ask'), msg('4', 'refusal')] },
    ])
    store.saveChatsRead(id, null)
    expect(store.usage(id)).toMatchObject({
      videosToday: 2,
      requestsToday: 2,
      requestsWithVideo: 1,
      chatsReadAt: clock.toISOString(),
      chatsError: null,
    })
    expect(store.chats(id)).toEqual({
      main: [msg('1', 'ask'), msg('2', 'video', 2)],
      x: [msg('3', 'ask'), msg('4', 'refusal')],
    })
  })

  it('keeps the length of the videos, and tells which are not known', () => {
    const long: MuseMessage = { ...msg('1', 'video', 2), seconds: 65 }
    store.saveChats(id, [
      { id: 'main', messages: [long, msg('2', 'video', 1)] },
      { id: 'x', messages: [{ ...msg('3', 'video', 1), seconds: 3 }] },
    ])
    expect(store.usage(id)).toMatchObject({
      videosToday: 4,
      videoSecondsToday: 68,
      videosWithoutLength: 1,
    })
    expect(store.chats(id)).toEqual({
      main: [long, msg('2', 'video', 1)],
      x: [{ ...msg('3', 'video', 1), seconds: 3 }],
    })
  })

  it('replaces only the chats it is given, and an empty list empties a chat', () => {
    store.saveChats(id, [
      { id: 'main', messages: [msg('1', 'ask')] },
      { id: 'x', messages: [msg('3', 'video', 1)] },
    ])
    store.saveChats(id, [{ id: 'main', messages: [msg('1', 'ask'), msg('2', 'video', 1)] }])
    expect(store.usage(id)).toMatchObject({ videosToday: 2, requestsWithVideo: 1 })
    store.saveChats(id, [{ id: 'x', messages: [] }])
    expect(Object.keys(store.chats(id))).toEqual(['main'])
  })

  it('starts again at midnight and forgets older days', () => {
    store.saveChats(id, [{ id: 'main', messages: [msg('1', 'ask'), msg('2', 'video', 1)] }])
    clock = new Date(2026, 11, 26, 0, 1)
    expect(store.usage(id)).toMatchObject({ videosToday: 0, requestsToday: 0 })
    expect(store.chats(id)).toEqual({})
    store.saveChats(id, [{ id: 'y', messages: [msg('9', 'video', 1)] }])
    expect(db.prepare('SELECT count(*) AS n FROM muse_messages').get()).toEqual({ n: 1 })
  })

  it('keeps accounts apart', () => {
    const type = createRepository(db).listAccountTypes()[0]!
    const other = createRepository(db).createAccount({ typeId: type.id }).id
    store.saveChats(id, [{ id: 'main', messages: [msg('1', 'video', 1)] }])
    store.saveChats(other, [{ id: 'main', messages: [msg('1', 'video', 3)] }])
    expect([store.usage(id).videosToday, store.usage(other).videosToday]).toEqual([1, 3])
  })

  it('keeps the time and the numbers when a later read of the chats fails', () => {
    store.saveChats(id, [{ id: 'main', messages: [msg('1', 'video', 1)] }])
    store.saveChatsRead(id, null)
    const chatsReadAt = clock.toISOString()
    clock = new Date(2026, 11, 25, 10, 0)
    store.saveChatsRead(id, 'unreadable')
    expect(store.usage(id)).toMatchObject({ videosToday: 1, chatsReadAt, chatsError: 'unreadable' })
    store.saveChatsRead(id, null)
    expect(store.usage(id)).toMatchObject({ chatsReadAt: clock.toISOString(), chatsError: null })
  })

  it('clearSignedOut forgets only a sign-out', () => {
    store.clearSignedOut(id)
    store.saveError(id, 'offline')
    store.clearSignedOut(id)
    expect(store.usage(id).error).toBe('offline')
    store.saveError(id, 'signedOut')
    store.clearSignedOut(id)
    expect(store.usage(id).error).toBeNull()
  })
})
