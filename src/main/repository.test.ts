import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { DatabaseSync } from 'node:sqlite'
import { openDatabase } from './db'
import { createRepository } from './repository'
import { NotFoundError } from '../shared/ipc-contract'
import type { Repository } from '../shared/repository-contract'

describe('createRepository', () => {
  let db: DatabaseSync
  let repo: Repository

  beforeEach(() => {
    db = openDatabase(':memory:')
    repo = createRepository(db)
  })

  afterEach(() => {
    db.close()
  })

  it('starts with the built-in types', () => {
    expect(repo.listAccountTypes().map((t) => [t.name, t.homeUrl, t.sortOrder])).toEqual([
      ['Facebook', 'https://www.facebook.com/', 1],
      ['Muse', 'https://muse.ai/', 2],
      ['Gmail', 'https://mail.google.com/', 3],
      ['ChatGPT', 'https://chatgpt.com/', 4],
      ['Claude', 'https://claude.ai/', 5],
      ['Gemini', 'https://gemini.google.com/', 6],
      ['YouTube', 'https://www.youtube.com/', 7],
    ])
  })

  it('creates an account type with mapped fields, next sort_order, mcp_enabled true', () => {
    const created = repo.createAccountType({ name: 'Zalo', homeUrl: 'https://chat.zalo.me' })

    expect(created.id).toBeGreaterThan(0)
    expect(created.name).toBe('Zalo')
    expect(created.homeUrl).toBe('https://chat.zalo.me')
    expect(created.color).toBeNull()
    expect(created.icon).toBeNull()
    expect(created.autoIcon).toBeNull()
    expect(created.sortOrder).toBe(8)
    expect(created.mcpEnabled).toBe(true)
    expect(created.updatedAt).toBe(new Date(created.updatedAt).toISOString())
  })

  it('sets a custom icon and the automatic favicon separately', () => {
    const t = repo.createAccountType({ name: 'Zalo', homeUrl: 'https://chat.zalo.me' })
    expect(repo.setAccountTypeIcon(t.id, 'lucide:mail').icon).toBe('lucide:mail')
    repo.setAccountTypeAutoIcon(t.id, 'data:image/png;base64,AA==')
    const listed = repo.listAccountTypes().find((x) => x.id === t.id)!
    expect(listed.icon).toBe('lucide:mail')
    expect(listed.autoIcon).toBe('data:image/png;base64,AA==')
    expect(repo.setAccountTypeIcon(t.id, null).icon).toBeNull()
    expect(() => repo.setAccountTypeIcon(9999, null)).toThrow(NotFoundError)
  })

  it('keeps the icon background color apart from the icon', () => {
    const t = repo.createAccountType({ name: 'Zalo', homeUrl: 'https://chat.zalo.me' })
    expect(t.iconBg).toBeNull()
    repo.setAccountTypeIcon(t.id, 'lucide:mail')
    expect(repo.setAccountTypeIconBg(t.id, '#8250df').iconBg).toBe('#8250df')
    const listed = repo.listAccountTypes().find((x) => x.id === t.id)!
    expect(listed).toMatchObject({ icon: 'lucide:mail', iconBg: '#8250df' })
    expect(repo.setAccountTypeIconBg(t.id, null).iconBg).toBeNull()
    expect(() => repo.setAccountTypeIconBg(9999, null)).toThrow(NotFoundError)
  })

  it('assigns increasing sort_order and lists only non-deleted rows ordered by sort_order, id', () => {
    repo.createAccountType({ name: 'First', homeUrl: 'https://first.example' })
    repo.createAccountType({ name: 'Second', homeUrl: 'https://second.example', color: '#abcdef' })

    const list = repo.listAccountTypes()
    expect(list.map((t) => t.name)).toEqual([
      'Facebook',
      'Muse',
      'Gmail',
      'ChatGPT',
      'Claude',
      'Gemini',
      'YouTube',
      'First',
      'Second',
    ])
    expect(list.map((t) => t.sortOrder)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9])
  })

  it('maps mcp_enabled 0/1 to boolean', () => {
    const created = repo.createAccountType({ name: 'A', homeUrl: 'https://a.example' })
    expect(created.mcpEnabled).toBe(true)

    db.prepare(
      `INSERT INTO account_types (name, home_url, color, sort_order, mcp_enabled, updated_at)
       VALUES (?, ?, ?, ?, 1, ?)`,
    ).run('B', 'https://b.example', null, 99, new Date().toISOString())

    const withMcp = repo.listAccountTypes().find((t) => t.name === 'B')
    expect(withMcp?.mcpEnabled).toBe(true)
  })

  it('updates only provided fields and bumps updated_at', () => {
    const created = repo.createAccountType({
      name: 'Old',
      homeUrl: 'https://old.example',
      color: '#111111',
    })

    // Force an old timestamp so the bump is observable deterministically.
    db.prepare('UPDATE account_types SET updated_at = ? WHERE id = ?').run(
      '2020-01-01T00:00:00.000Z',
      created.id,
    )

    const updated = repo.updateAccountType(created.id, { name: 'New' })
    expect(updated.name).toBe('New')
    expect(updated.homeUrl).toBe('https://old.example')
    expect(updated.color).toBe('#111111')
    expect(updated.updatedAt).not.toBe('2020-01-01T00:00:00.000Z')
  })

  it('creates and updates the identity cookie of a type', () => {
    const created = repo.createAccountType({ name: 'Z', homeUrl: 'https://z.example' })
    expect(created.identityCookie).toBe('')
    const withCookie = repo.createAccountType({
      name: 'Y',
      homeUrl: 'https://y.example',
      identityCookie: 'uid',
    })
    expect(withCookie.identityCookie).toBe('uid')
    expect(repo.updateAccountType(created.id, { identityCookie: 'c_user' }).identityCookie).toBe(
      'c_user',
    )
    expect(repo.updateAccountType(created.id, { name: 'Z2' }).identityCookie).toBe('c_user')
  })

  it('throws NotFoundError when updating a missing or soft-deleted type', () => {
    expect(() => repo.updateAccountType(999, { name: 'X' })).toThrow(NotFoundError)

    const created = repo.createAccountType({ name: 'ToDelete', homeUrl: 'https://d.example' })
    repo.removeAccountType(created.id)
    expect(() => repo.updateAccountType(created.id, { name: 'X' })).toThrow(NotFoundError)
  })

  it('soft-deletes the type and its accounts; missing id throws NotFoundError', () => {
    const type = repo.createAccountType({ name: 'Type', homeUrl: 'https://t.example' })
    db.prepare(
      'INSERT INTO accounts (type_id, uid, label, username, updated_at) VALUES (?, ?, ?, ?, ?)',
    ).run(type.id, 'acc-1', 'Account 1', null, new Date().toISOString())

    repo.removeAccountType(type.id)

    const typeRow = db.prepare('SELECT deleted_at FROM account_types WHERE id = ?').get(type.id)
    expect(typeRow?.deleted_at).not.toBeNull()

    const accountRow = db.prepare('SELECT deleted_at FROM accounts WHERE uid = ?').get('acc-1')
    expect(accountRow?.deleted_at).not.toBeNull()

    expect(() => repo.removeAccountType(999)).toThrow(NotFoundError)
  })

  it('does not return soft-deleted types from listAccountTypes', () => {
    const kept = repo.createAccountType({ name: 'Kept', homeUrl: 'https://k.example' })
    const removed = repo.createAccountType({ name: 'Removed', homeUrl: 'https://r.example' })

    repo.removeAccountType(removed.id)

    expect(repo.listAccountTypes().map((t) => t.id)).not.toContain(removed.id)
    expect(repo.listAccountTypes().map((t) => t.id)).toContain(kept.id)
  })

  describe('accounts', () => {
    const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

    it('creates an account with a UUID uid, sort_order 1, and mapped fields', () => {
      const type = repo.createAccountType({ name: 'Facebook', homeUrl: 'https://facebook.com' })

      const created = repo.createAccount({
        typeId: type.id,
        nickname: 'Tài Khoản 1',
        username: 'user@example.com',
      })

      expect(created.id).toBeGreaterThan(0)
      expect(created.typeId).toBe(type.id)
      expect(created.uid).toMatch(UUID_RE)
      expect(created.nickname).toBe('Tài Khoản 1')
      expect(created.username).toBe('user@example.com')
      expect(created.sortOrder).toBe(1)
      expect(created.mcpEnabled).toBe(true)
      expect(created.updatedAt).toBe(new Date(created.updatedAt).toISOString())
    })

    it('assigns increasing sort_order and distinct uids within a type', () => {
      const type = repo.createAccountType({ name: 'Type', homeUrl: 'https://t.example' })

      const first = repo.createAccount({ typeId: type.id, nickname: 'First' })
      const second = repo.createAccount({ typeId: type.id, nickname: 'Second' })

      expect(first.sortOrder).toBe(1)
      expect(second.sortOrder).toBe(2)
      expect(first.uid).not.toBe(second.uid)
      expect(first.uid).toMatch(UUID_RE)
      expect(second.uid).toMatch(UUID_RE)
    })

    it('throws NotFoundError when creating for a missing or soft-deleted type', () => {
      expect(() => repo.createAccount({ typeId: 999, nickname: 'X' })).toThrow(NotFoundError)

      const type = repo.createAccountType({ name: 'ToDelete', homeUrl: 'https://d.example' })
      repo.removeAccountType(type.id)
      expect(() => repo.createAccount({ typeId: type.id, nickname: 'X' })).toThrow(NotFoundError)
    })

    it('lists all non-deleted accounts and filters by typeId', () => {
      const typeA = repo.createAccountType({ name: 'A', homeUrl: 'https://a.example' })
      const typeB = repo.createAccountType({ name: 'B', homeUrl: 'https://b.example' })

      const accA = repo.createAccount({ typeId: typeA.id, nickname: 'A1' })
      const accB = repo.createAccount({ typeId: typeB.id, nickname: 'B1' })

      const allIds = repo.listAccounts().map((a) => a.id)
      expect(allIds).toEqual([accA.id, accB.id])

      expect(repo.listAccounts(typeA.id).map((a) => a.id)).toEqual([accA.id])
      expect(repo.listAccounts(typeB.id).map((a) => a.id)).toEqual([accB.id])
    })

    it('excludes soft-deleted accounts from listAccounts', () => {
      const type = repo.createAccountType({ name: 'Type', homeUrl: 'https://t.example' })
      const kept = repo.createAccount({ typeId: type.id, nickname: 'Kept' })
      const removed = repo.createAccount({ typeId: type.id, nickname: 'Removed' })

      repo.removeAccount(removed.id)

      expect(repo.listAccounts().map((a) => a.id)).toEqual([kept.id])
    })

    it('updates only provided fields and bumps updated_at', () => {
      const type = repo.createAccountType({ name: 'Type', homeUrl: 'https://t.example' })
      const created = repo.createAccount({
        typeId: type.id,
        nickname: 'Old',
        username: 'old@example.com',
      })

      db.prepare('UPDATE accounts SET updated_at = ? WHERE id = ?').run(
        '2020-01-01T00:00:00.000Z',
        created.id,
      )

      const updated = repo.updateAccount(created.id, { nickname: 'New' })
      expect(updated.nickname).toBe('New')
      expect(updated.username).toBe('old@example.com')
      expect(updated.updatedAt).not.toBe('2020-01-01T00:00:00.000Z')

      const cleared = repo.updateAccount(created.id, { username: null })
      expect(cleared.username).toBeNull()
      expect(cleared.nickname).toBe('New')

      expect(() => repo.updateAccount(999, { nickname: 'X' })).toThrow(NotFoundError)
    })

    it('soft-deletes an account; missing id throws NotFoundError', () => {
      const type = repo.createAccountType({ name: 'Type', homeUrl: 'https://t.example' })
      const created = repo.createAccount({ typeId: type.id, nickname: 'ToDelete' })

      repo.removeAccount(created.id)

      const row = db.prepare('SELECT deleted_at FROM accounts WHERE id = ?').get(created.id)
      expect(row?.deleted_at).not.toBeNull()
      expect(repo.listAccounts().map((a) => a.id)).not.toContain(created.id)

      expect(() => repo.removeAccount(999)).toThrow(NotFoundError)
    })

    it('returns [] for an empty search query', () => {
      const type = repo.createAccountType({ name: 'Type', homeUrl: 'https://t.example' })
      repo.createAccount({ typeId: type.id, nickname: 'Tài Khoản 1' })

      expect(repo.searchAccounts('')).toEqual([])
    })

    it('searches labels ignoring case and Vietnamese diacritics', () => {
      const type = repo.createAccountType({ name: 'Type', homeUrl: 'https://t.example' })
      const taiKhoan = repo.createAccount({ typeId: type.id, nickname: 'Tài Khoản 1' })
      const dung = repo.createAccount({ typeId: type.id, nickname: 'Dũng' })

      expect(repo.searchAccounts('tai khoan').map((a) => a.id)).toEqual([taiKhoan.id])
      expect(repo.searchAccounts('dung').map((a) => a.id)).toEqual([dung.id])
      expect(repo.searchAccounts('DŨNG').map((a) => a.id)).toEqual([dung.id])
    })

    it('creates accounts without a nickname and finds them by ID', () => {
      const type = repo.createAccountType({ name: 'Type', homeUrl: 'https://t.example' })
      const a = repo.createAccount({ typeId: type.id, username: 'x@y.vn' })
      repo.createAccount({ typeId: type.id, nickname: 'Khác' })
      expect(a.nickname).toBe('')
      expect(repo.searchAccounts(String(a.id)).map((r) => r.id)).toEqual([a.id])
    })

    it('searches by username and excludes soft-deleted accounts', () => {
      const type = repo.createAccountType({ name: 'Type', homeUrl: 'https://t.example' })
      const byUsername = repo.createAccount({
        typeId: type.id,
        nickname: 'Some Label',
        username: 'user@example.com',
      })
      const removed = repo.createAccount({
        typeId: type.id,
        nickname: 'Removed',
        username: 'gone@example.com',
      })
      repo.removeAccount(removed.id)

      expect(repo.searchAccounts('user@example').map((a) => a.id)).toEqual([byUsername.id])
      expect(repo.searchAccounts('gone@example')).toEqual([])
    })

    it('excludes accounts whose type is soft-deleted', () => {
      const type = repo.createAccountType({ name: 'Type', homeUrl: 'https://t.example' })
      repo.createAccount({ typeId: type.id, nickname: 'In Deleted Type' })
      repo.removeAccountType(type.id)

      expect(repo.searchAccounts('deleted type')).toEqual([])
    })
  })
})

describe('MCP switches', () => {
  it('are on by default for types and accounts, and off per type or account', () => {
    const repo = createRepository(openDatabase(':memory:'))
    const type = repo.createAccountType({ name: 'T', homeUrl: 'https://x/', color: null })
    expect(type.mcpEnabled).toBe(true)
    const acc = repo.createAccount({ typeId: type.id, nickname: 'A', username: null })
    expect(acc.mcpEnabled).toBe(true)
    expect(repo.setAccountTypeMcp(type.id, false).mcpEnabled).toBe(false)
    expect(repo.setAccountTypeMcp(type.id, true).mcpEnabled).toBe(true)
    expect(repo.setAccountMcp(acc.id, false).mcpEnabled).toBe(false)
    expect(() => repo.setAccountMcp(999, true)).toThrow(NotFoundError)
    repo.removeAccount(acc.id)
    expect(() => repo.setAccountMcp(acc.id, true)).toThrow(NotFoundError)
  })

  it('keeps AI notes per type, empty by default', () => {
    const repo = createRepository(openDatabase(':memory:'))
    const type = repo.createAccountType({ name: 'T', homeUrl: 'https://x/', color: null })
    expect(type.aiNotes).toBe('')
    expect(repo.setAccountTypeAiNotes(type.id, 'Chờ thẻ video').aiNotes).toBe('Chờ thẻ video')
    expect(repo.listAccountTypes().find((t) => t.id === type.id)?.aiNotes).toBe('Chờ thẻ video')
    expect(() => repo.setAccountTypeAiNotes(999, 'x')).toThrow(NotFoundError)
  })

  it('turn page control on and off per type, on by default', () => {
    const repo = createRepository(openDatabase(':memory:'))
    const type = repo.createAccountType({ name: 'T', homeUrl: 'https://x/', color: null })
    expect(type.mcpPageControl).toBe(true)
    expect(repo.setAccountTypePageControl(type.id, false).mcpPageControl).toBe(false)
    const on = repo.setAccountTypePageControl(type.id, true)
    expect(on.mcpPageControl).toBe(true)
    expect(on.mcpEnabled).toBe(true)
    expect(repo.listAccountTypes().find((t) => t.id === type.id)?.mcpPageControl).toBe(true)
    expect(repo.setAccountTypePageControl(type.id, false).mcpPageControl).toBe(false)
    expect(() => repo.setAccountTypePageControl(999, true)).toThrow(NotFoundError)
    repo.removeAccountType(type.id)
    expect(() => repo.setAccountTypePageControl(type.id, true)).toThrow(NotFoundError)
  })
})

describe('account notes and tags (GĐ 2)', () => {
  it('stores notes and tags, defaults to empty, and patches them', () => {
    const repo = createRepository(openDatabase(':memory:'))
    const type = repo.createAccountType({
      name: 'FB',
      homeUrl: 'https://facebook.com/',
      color: null,
    })
    const a = repo.createAccount({ typeId: type.id, nickname: 'A', username: null })
    expect(a).toMatchObject({ notes: '', tags: [], hasPassword: false, hasTotp: false })
    const b = repo.createAccount({
      typeId: type.id,
      nickname: 'B',
      username: null,
      notes: 'mua 2024',
      tags: ['vip', 'shop'],
    })
    expect(b).toMatchObject({ notes: 'mua 2024', tags: ['vip', 'shop'] })
    expect(repo.updateAccount(a.id, { tags: ['x'] })).toMatchObject({ notes: '', tags: ['x'] })
    expect(repo.updateAccount(a.id, { notes: 'n' })).toMatchObject({ notes: 'n', tags: ['x'] })
    expect(repo.searchAccounts('B')[0]).toMatchObject({ tags: ['vip', 'shop'] })
  })
})

describe('trash, bulk actions and ordering (GĐ 2 đợt 3)', () => {
  function seed() {
    const db = openDatabase(':memory:')
    const repo = createRepository(db)
    const fb = repo.createAccountType({ name: 'FB', homeUrl: 'https://facebook.com/' })
    const muse = repo.createAccountType({ name: 'Muse2', homeUrl: 'https://muse.ai/' })
    const a = repo.createAccount({
      typeId: fb.id,
      nickname: 'An',
      notes: 'Khách sỉ',
      tags: ['VIP'],
    })
    const b = repo.createAccount({ typeId: fb.id, nickname: 'Bình' })
    const c = repo.createAccount({ typeId: muse.id, username: 'c@x.vn' })
    return { db, repo, fb, muse, a, b, c }
  }

  it('finds accounts by notes and tags, ignoring case and diacritics', () => {
    const { repo, a } = seed()
    expect(repo.searchAccounts('khach si').map((x) => x.id)).toEqual([a.id])
    expect(repo.searchAccounts('vip').map((x) => x.id)).toEqual([a.id])
    expect(repo.searchAccounts('   ')).toEqual([])
  })

  it('moves many accounts to the trash, skipping missing ids', () => {
    const { repo, a, b, c } = seed()
    expect(repo.removeAccounts([a.id, b.id, 999])).toBe(2)
    expect(repo.listAccounts().map((x) => x.id)).toEqual([c.id])
    const trash = repo.listTrash()
    expect(trash.types).toEqual([])
    expect(trash.accounts.map((x) => x.id).sort()).toEqual([a.id, b.id].sort())
    expect(trash.accounts[0]).toMatchObject({ typeName: 'FB', typeDeleted: false })
    expect(trash.accounts[0]!.deletedAt).toMatch(/^\d{4}-/)
  })

  it('restores accounts, bringing back a deleted type too', () => {
    const { repo, fb, a, b } = seed()
    repo.removeAccountType(fb.id)
    const trash = repo.listTrash()
    expect(trash.types).toMatchObject([{ id: fb.id, accountCount: 2 }])
    expect(trash.accounts.every((x) => x.typeDeleted)).toBe(true)
    expect(repo.restoreAccounts([a.id])).toBe(1)
    expect(repo.listAccountTypes().some((t) => t.id === fb.id)).toBe(true)
    expect(repo.listAccounts(fb.id).map((x) => x.id)).toEqual([a.id])
    expect(repo.listTrash().accounts.map((x) => x.id)).toEqual([b.id])
  })

  it('restores a type with the accounts deleted together with it only', () => {
    const { db, repo, fb, a, b } = seed()
    repo.removeAccount(a.id)
    repo.removeAccountType(fb.id)
    // a bị xóa trước loại: lùi deleted_at để chắc khác thời điểm xóa loại.
    db.prepare("UPDATE accounts SET deleted_at = '2000-01-01T00:00:00.000Z' WHERE id = ?").run(a.id)
    repo.restoreAccountType(fb.id)
    expect(repo.listAccounts(fb.id).map((x) => x.id)).toEqual([b.id])
    expect(repo.listTrash().accounts.map((x) => x.id)).toEqual([a.id])
    expect(() => repo.restoreAccountType(fb.id)).toThrow(NotFoundError)
  })

  it('purges only trashed accounts and returns their uids', () => {
    const { repo, a, b, c } = seed()
    repo.removeAccounts([a.id])
    expect(repo.purgeAccounts([a.id, c.id])).toEqual([a.uid])
    expect(repo.listTrash().accounts).toEqual([])
    expect(
      repo
        .listAccounts()
        .map((x) => x.id)
        .sort(),
    ).toEqual([b.id, c.id].sort())
  })

  it('purges a trashed type with all its accounts, and empties the trash', () => {
    const { repo, fb, muse, a, b, c } = seed()
    repo.removeAccountType(fb.id)
    expect(() => repo.purgeAccountType(muse.id)).toThrow(NotFoundError)
    expect(repo.purgeAccountType(fb.id).sort()).toEqual([a.uid, b.uid].sort())
    expect(repo.listTrash()).toEqual({ types: [], accounts: [] })
    repo.removeAccountType(muse.id)
    expect(repo.emptyTrash()).toEqual([c.uid])
    expect(repo.listTrash()).toEqual({ types: [], accounts: [] })
  })

  it('reorders accounts within a type and the types themselves', () => {
    const { repo, fb, a, b } = seed()
    repo.reorderAccounts(fb.id, [b.id, a.id])
    expect(repo.listAccounts(fb.id).map((x) => x.id)).toEqual([b.id, a.id])
    expect(() => repo.reorderAccounts(fb.id, [b.id])).toThrow(NotFoundError)
    const ids = repo.listAccountTypes().map((t) => t.id)
    const reversed = [...ids].reverse()
    repo.reorderAccountTypes(reversed)
    expect(repo.listAccountTypes().map((t) => t.id)).toEqual(reversed)
    expect(() => repo.reorderAccountTypes(ids.slice(1))).toThrow(NotFoundError)
  })
})

describe('account tab lifecycle (GĐ 2 đợt 4)', () => {
  it('defaults to not pinned with global limits, patches only given fields', () => {
    const repo = createRepository(openDatabase(':memory:'))
    const type = repo.createAccountType({
      name: 'FB',
      homeUrl: 'https://facebook.com/',
      color: null,
    })
    const a = repo.createAccount({ typeId: type.id, nickname: 'A', username: null })
    expect(a).toMatchObject({ alwaysOn: false, sleepAfterMinutes: null, closeAfterMinutes: null })
    expect(repo.setAccountLifecycle(a.id, { alwaysOn: true })).toMatchObject({
      alwaysOn: true,
      sleepAfterMinutes: null,
    })
    expect(
      repo.setAccountLifecycle(a.id, { sleepAfterMinutes: 5, closeAfterMinutes: 30 }),
    ).toMatchObject({ alwaysOn: true, sleepAfterMinutes: 5, closeAfterMinutes: 30 })
    expect(repo.setAccountLifecycle(a.id, { sleepAfterMinutes: null })).toMatchObject({
      sleepAfterMinutes: null,
      closeAfterMinutes: 30,
    })
    expect(repo.listAccounts()[0]).toMatchObject({ alwaysOn: true, closeAfterMinutes: 30 })
    expect(() => repo.setAccountLifecycle(999, { alwaysOn: true })).toThrow(NotFoundError)
    repo.removeAccount(a.id)
    expect(() => repo.setAccountLifecycle(a.id, { alwaysOn: false })).toThrow(NotFoundError)
    expect(repo.listTrash().accounts[0]).toMatchObject({ alwaysOn: true })
  })
})

describe('updateAccounts (ql-tai-khoan phần 1)', () => {
  let db: DatabaseSync
  let repo: Repository
  beforeEach(() => {
    db = openDatabase(':memory:')
    repo = createRepository(db)
  })
  afterEach(() => db.close())

  const setup = () => {
    const [fb, muse] = repo.listAccountTypes()
    const a = repo.createAccount({ typeId: fb!.id, nickname: 'a', tags: ['vip'] })
    const b = repo.createAccount({ typeId: fb!.id, nickname: 'b', tags: ['x'] })
    const c = repo.createAccount({ typeId: fb!.id, nickname: 'c' })
    const m = repo.createAccount({ typeId: muse!.id, nickname: 'm' })
    return { fb: fb!, muse: muse!, a, b, c, m }
  }

  it('adds tags without duplicates and removes only the named tag', () => {
    const { a, b } = setup()
    expect(repo.updateAccounts([a.id, b.id], { addTags: ['VIP', 'new'] }).length).toBe(2)
    const byId = new Map(repo.listAccounts().map((x) => [x.id, x]))
    expect(byId.get(a.id)!.tags).toEqual(['vip', 'new'])
    expect(byId.get(b.id)!.tags).toEqual(['x', 'VIP', 'new'])
    repo.updateAccounts([a.id, b.id], { removeTags: ['vip'] })
    const after = new Map(repo.listAccounts().map((x) => [x.id, x]))
    expect(after.get(a.id)!.tags).toEqual(['new'])
    expect(after.get(b.id)!.tags).toEqual(['x', 'new'])
  })

  it('replaces notes only on chosen accounts and bumps updatedAt', () => {
    const { a, c } = setup()
    const before = repo.listAccounts().find((x) => x.id === a.id)!.updatedAt
    repo.updateAccounts([a.id], { notes: 'hello' })
    const list = repo.listAccounts()
    const na = list.find((x) => x.id === a.id)!
    expect(na.notes).toBe('hello')
    expect(na.updatedAt >= before).toBe(true)
    expect(list.find((x) => x.id === c.id)!.notes).toBe('')
  })

  it('dates new accounts, and updatedAt only moves when the account itself changes', () => {
    const { a, c } = setup()
    const old = '2020-01-01T00:00:00.000Z'
    const get = (id: number) => repo.listAccounts().find((x) => x.id === id)!
    expect(get(a.id).createdAt).toBe(new Date(get(a.id).createdAt!).toISOString())
    const reset = (): void => void db.prepare('UPDATE accounts SET edited_at = ?').run(old)

    reset()
    repo.updateAccount(a.id, { notes: get(a.id).notes })
    repo.setAccountMcp(a.id, false)
    repo.updateAccounts([a.id], { alwaysOn: true })
    repo.reorderAccounts(
      get(c.id).typeId,
      repo
        .listAccounts()
        .filter((x) => x.typeId === get(c.id).typeId)
        .map((x) => x.id)
        .reverse(),
    )
    expect(get(a.id).updatedAt).toBe(old)
    expect(get(c.id).updatedAt).toBe(old)

    repo.updateAccount(a.id, { notes: 'changed' })
    expect(get(a.id).updatedAt).not.toBe(old)
    expect(get(c.id).updatedAt).toBe(old)
    repo.touchAccounts([c.id])
    expect(get(c.id).updatedAt).not.toBe(old)
  })

  it('says nothing about when accounts from before 0.60.0 were added', () => {
    const { a } = setup()
    db.prepare('UPDATE accounts SET created_at = NULL, edited_at = NULL WHERE id = ?').run(a.id)
    const old = repo.listAccounts().find((x) => x.id === a.id)!
    expect(old.createdAt).toBeNull()
    expect(old.updatedAt).toBe(new Date(old.updatedAt).toISOString())
  })

  it('sets alwaysOn and idle minutes, idle null clears both', () => {
    const { a } = setup()
    repo.updateAccounts([a.id], {
      alwaysOn: true,
      idle: { sleepAfterMinutes: 30, closeAfterMinutes: 90 },
    })
    expect(repo.listAccounts().find((x) => x.id === a.id)).toMatchObject({
      alwaysOn: true,
      sleepAfterMinutes: 30,
      closeAfterMinutes: 90,
    })
    repo.updateAccounts([a.id], { idle: null })
    expect(repo.listAccounts().find((x) => x.id === a.id)).toMatchObject({
      sleepAfterMinutes: null,
      closeAfterMinutes: null,
    })
  })

  it('moves accounts to the end of another type in the given order', () => {
    const { muse, a, b, m } = setup()
    repo.updateAccounts([b.id, a.id], { typeId: muse.id })
    expect(repo.listAccounts(muse.id).map((x) => x.id)).toEqual([m.id, b.id, a.id])
  })

  it('changes nothing when the target type does not exist', () => {
    const { a, b } = setup()
    expect(() => repo.updateAccounts([a.id, b.id], { notes: 'z', typeId: 999 })).toThrow(
      NotFoundError,
    )
    expect(repo.listAccounts().every((x) => x.notes === '')).toBe(true)
  })

  it('skips deleted accounts and returns the accounts it changed', () => {
    const { a, b } = setup()
    repo.removeAccount(b.id)
    const changed = repo.updateAccounts([a.id, b.id, 9999], { notes: 'n' })
    expect(changed.map((x) => x.id)).toEqual([a.id])
  })
})
