import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ActivityEntry } from '../shared/activity'
import type { CookieKey, CookieRecord, ProxyInput, ProxyServer } from '../shared/types'
import { createActivityRecorder, type CookieEdits } from './activity-recorder'
import { openDatabase } from './db'
import type { ProxiesController } from './ipc/types'
import { createRepository } from './repository'

const base = { fields: [], amount: null }

function setup() {
  const db = openDatabase(':memory:')
  const raw = createRepository(db)
  const fb = raw.createAccountType({ name: 'Mạng A', homeUrl: 'https://a.example/' })
  const other = raw.createAccountType({ name: 'Mạng B', homeUrl: 'https://b.example/' })
  const a = raw.createAccount({ typeId: fb.id, nickname: 'Shop giày', username: 'an@x.vn' })
  const b = raw.createAccount({ typeId: fb.id, nickname: 'Kênh phụ' })
  const c = raw.createAccount({ typeId: other.id, nickname: 'Hòm thư' })
  const entries: ActivityEntry[] = []
  const recorder = createActivityRecorder({ log: { record: (e) => entries.push(e) }, repo: raw })
  const as = <T>(fn: () => T): T => recorder.runAs('user', fn)
  return { db, raw, fb, other, a, b, c, entries, recorder, repo: recorder.repo, as }
}

describe('createActivityRecorder', () => {
  let s: ReturnType<typeof setup>
  beforeEach(() => {
    s = setup()
  })

  it('records nothing for changes the app makes by itself', () => {
    s.repo.updateAccount(s.a.id, { notes: 'x' })
    s.recorder.cookiesChanged(s.a.id, 'delete', 2)
    expect(s.entries).toEqual([])
    expect(s.raw.listAccounts().find((x) => x.id === s.a.id)!.notes).toBe('x')
  })

  it('knows who did it, also after an await and with both at the same time', async () => {
    const work = (notes: string) => async () => {
      await Promise.resolve()
      s.repo.updateAccount(s.a.id, { notes })
      await Promise.resolve()
      s.repo.updateAccount(s.a.id, { notes: `${notes}!` })
    }
    await Promise.all([s.recorder.runAs('ai', work('ai')), s.recorder.runAs('user', work('user'))])
    expect(s.entries.map((e) => e.actor).sort()).toEqual(['ai', 'ai', 'user', 'user'])
  })

  it('passes errors and return values through and records nothing on error', () => {
    expect(() => s.as(() => s.repo.updateAccount(999, { notes: 'x' }))).toThrow()
    expect(() => s.as(() => s.repo.removeAccount(999))).toThrow()
    expect(s.entries).toEqual([])
    expect(s.as(() => s.repo.updateAccount(s.a.id, { notes: 'x' })).notes).toBe('x')
  })

  it('records an added account', () => {
    const account = s.as(() => s.repo.createAccount({ typeId: s.fb.id, nickname: 'Mới' }))
    expect(s.entries).toEqual([
      {
        ...base,
        actor: 'user',
        kind: 'account',
        action: 'create',
        targetIds: [account.id],
        name: 'Mới',
        typeName: 'Mạng A',
      },
    ])
  })

  it('records only the fields that really changed, never their values', () => {
    s.as(() =>
      s.repo.updateAccount(s.a.id, {
        nickname: 'Shop giày',
        username: 'moi@x.vn',
        notes: 'bí mật',
        tags: [],
      }),
    )
    expect(s.entries).toHaveLength(1)
    expect(s.entries[0]).toMatchObject({
      action: 'update',
      fields: ['username', 'notes'],
      name: 'Shop giày',
    })
    expect(JSON.stringify(s.entries)).not.toMatch(/moi@x\.vn|an@x\.vn|bí mật/)
  })

  it('records nothing when saving without changes', () => {
    s.as(() => s.repo.updateAccount(s.a.id, { nickname: 'Shop giày', notes: '' }))
    s.as(() => s.repo.setAccountMcp(s.a.id, true))
    expect(s.entries).toEqual([])
  })

  it('records a bulk edit as one entry, only for accounts that changed', () => {
    s.raw.updateAccounts([s.a.id], { notes: 'như nhau' })
    s.as(() => s.repo.updateAccounts([s.a.id, s.b.id, s.c.id], { notes: 'như nhau' }))
    expect(s.entries).toEqual([
      {
        ...base,
        actor: 'user',
        kind: 'account',
        action: 'update',
        targetIds: [s.b.id, s.c.id],
        name: '',
        typeName: null,
        fields: ['notes'],
      },
    ])
  })

  it('records switches and a move to another type', () => {
    s.as(() => {
      s.repo.setAccountLifecycle(s.a.id, { alwaysOn: true })
      s.repo.setAccountLifecycle(s.a.id, { sleepAfterMinutes: 9 })
      s.repo.setAccountMcp(s.a.id, false)
      s.repo.updateAccounts([s.a.id], { typeId: s.other.id })
    })
    expect(s.entries.map((e) => e.fields)).toEqual([['alwaysOn'], ['idle'], ['mcp'], ['type']])
    expect(s.entries[3]!.typeName).toBe('Mạng B')
  })

  it('records moving to the trash, with the name, once for many', () => {
    s.as(() => s.repo.removeAccount(s.a.id))
    expect(s.as(() => s.repo.removeAccounts([s.a.id, s.b.id, s.c.id]))).toBe(2)
    expect(s.entries).toMatchObject([
      { action: 'delete', targetIds: [s.a.id], name: 'Shop giày', typeName: 'Mạng A' },
      { action: 'delete', targetIds: [s.b.id, s.c.id], name: '', typeName: null },
    ])
  })

  it('records deleting and restoring a type as its accounts', () => {
    // Xóa riêng từ trước (khác giờ với loại) thì không quay lại cùng loại.
    s.raw.removeAccount(s.b.id)
    s.db.exec("UPDATE accounts SET deleted_at = '2026-01-01' WHERE deleted_at IS NOT NULL")
    s.as(() => s.repo.removeAccountType(s.fb.id))
    s.as(() => s.repo.restoreAccountType(s.fb.id))
    expect(s.entries).toMatchObject([
      { action: 'delete', targetIds: [s.a.id], typeName: 'Mạng A' },
      { action: 'restore', targetIds: [s.a.id], typeName: 'Mạng A' },
    ])
  })

  it('records restoring and deleting forever', () => {
    s.raw.removeAccounts([s.a.id, s.b.id, s.c.id])
    s.as(() => s.repo.restoreAccounts([s.a.id, 999]))
    s.raw.removeAccount(s.a.id)
    expect(s.as(() => s.repo.purgeAccounts([s.a.id]))).toEqual([s.a.uid])
    s.as(() => s.repo.emptyTrash())
    expect(s.entries).toMatchObject([
      { action: 'restore', targetIds: [s.a.id], name: 'Shop giày' },
      { action: 'purge', targetIds: [s.a.id], name: 'Shop giày', typeName: 'Mạng A' },
      { action: 'purge', targetIds: expect.arrayContaining([s.b.id, s.c.id]) as number[] },
    ])
    s.raw.removeAccountType(s.other.id)
    s.as(() => s.repo.purgeAccountType(s.other.id))
    expect(s.entries).toHaveLength(3)
  })

  it('records a password or 2FA key without the value', () => {
    s.as(() => s.recorder.secretsChanged(s.a.id, { password: 'hunter2' }))
    s.as(() => s.recorder.secretsChanged(s.a.id, { password: null, totpSecret: 'ABC' }))
    s.as(() => s.recorder.secretsChanged(s.a.id, {}))
    expect(s.entries.map((e) => e.fields)).toEqual([['password'], ['password', 'totp']])
    expect(JSON.stringify(s.entries)).not.toMatch(/hunter2|ABC/)
  })

  it('records cookie edits by count and moves "last edited"', async () => {
    const key: CookieKey = { name: 'sid', domain: '.a.example', path: '/', secure: true }
    const cookie = { ...key, value: 'v4lue' } as CookieRecord
    const plain: CookieEdits & { list: () => string } = {
      save: () => Promise.resolve(),
      remove: () => Promise.resolve(3),
      undoRemove: () => Promise.resolve({ imported: 3, failed: 0 }),
      importRecords: () => Promise.resolve({ imported: 24, failed: 1 }),
      importFile: () => Promise.resolve(null),
      list: () => 'untouched',
    }
    const edits = s.recorder.cookies(plain)
    s.db.exec("UPDATE accounts SET edited_at = '2020-01-01T00:00:00.000Z'")
    await s.as(async () => {
      await edits.save(s.a.id, cookie, null)
      await edits.save(s.a.id, cookie, key)
      expect(await edits.remove(s.a.id, [key])).toBe(3)
      await edits.undoRemove(s.a.id)
      expect(await edits.importRecords(s.a.id, [cookie])).toEqual({ imported: 24, failed: 1 })
      await edits.importFile(s.a.id)
      await edits.remove(-1, [key])
    })
    expect(edits.list()).toBe('untouched')
    expect(s.entries.map((e) => [e.kind, e.action, e.amount, e.targetIds[0], e.name])).toEqual([
      ['cookie', 'create', 1, s.a.id, 'Shop giày'],
      ['cookie', 'update', 1, s.a.id, 'Shop giày'],
      ['cookie', 'delete', 3, s.a.id, 'Shop giày'],
      ['cookie', 'restore', 3, s.a.id, 'Shop giày'],
      ['cookie', 'create', 24, s.a.id, 'Shop giày'],
    ])
    expect(JSON.stringify(s.entries)).not.toMatch(/v4lue|sid/)
    const edited = (id: number) => s.raw.listAccounts().find((x) => x.id === id)!.updatedAt
    expect(edited(s.a.id) > '2026').toBe(true)
    expect(edited(s.b.id)).toBe('2020-01-01T00:00:00.000Z')
  })

  it('records proxies: added, changed fields, removed with the name, imported', async () => {
    let rows: ProxyServer[] = []
    const row = (id: number, input: Partial<ProxyInput>): ProxyServer => ({
      id,
      name: `P${id}`,
      protocol: 'http',
      host: 'h.example',
      port: 80,
      username: '',
      hasPassword: false,
      notes: '',
      status: 'unknown',
      exitIp: null,
      latencyMs: null,
      checkedAt: null,
      accountCount: 0,
      updatedAt: '2026-01-01',
      expiresOn: null,
      ...input,
    })
    const input = (patch: Partial<ProxyInput>): ProxyInput => ({
      name: 'HN-02',
      protocol: 'http',
      host: 'h.example',
      port: 80,
      username: '',
      notes: '',
      ...patch,
    })
    const check = vi.fn(() => Promise.resolve([]))
    const inner = {
      list: () => rows,
      create: (i: ProxyInput) => {
        const created = row(1, i)
        rows = [...rows, created]
        return created
      },
      update: (id: number, i: ProxyInput) => {
        rows = rows.map((r) => (r.id === id ? row(id, i) : r))
        return Promise.resolve(rows.find((r) => r.id === id)!)
      },
      remove: (ids: number[]) => {
        rows = rows.filter((r) => !ids.includes(r.id))
        return Promise.resolve(ids.length)
      },
      commit: () => {
        rows = [
          ...rows.map((r) => ({ ...r, updatedAt: '2026-02-02' })),
          row(7, { name: 'A' }),
          row(8, { name: 'B' }),
        ]
        return { added: 2, overwritten: 1, skipped: 0, invalid: 0 }
      },
      check,
    } as unknown as ProxiesController
    const proxies = s.recorder.proxies(inner)
    await s.recorder.runAs('ai', async () => {
      proxies.create(input({}))
      await proxies.update(1, input({ port: 81, username: 'u5er', password: 'p4ss' }))
      await proxies.update(1, input({ port: 81, username: 'u5er' }))
      proxies.commit('t', {})
      expect(await proxies.remove([1, 99])).toBe(2)
    })
    const proxy = { ...base, actor: 'ai', kind: 'proxy', typeName: null }
    expect(s.entries).toEqual([
      { ...proxy, action: 'create', targetIds: [1], name: 'HN-02' },
      {
        ...proxy,
        action: 'update',
        targetIds: [1],
        name: 'HN-02',
        fields: ['port', 'username', 'password'],
      },
      { ...proxy, action: 'create', targetIds: [7, 8], name: '' },
      { ...proxy, action: 'update', targetIds: [1], name: 'HN-02', fields: ['password'] },
      { ...proxy, action: 'delete', targetIds: [1], name: 'HN-02' },
    ])
    expect(JSON.stringify(s.entries)).not.toMatch(/u5er|p4ss/)
    void proxies.check([1])
    expect(check).toHaveBeenCalledWith([1])
  })
})
