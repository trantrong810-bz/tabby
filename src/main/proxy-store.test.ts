import { describe, expect, it } from 'vitest'
import { openDatabase } from './db'
import { Settings } from './mcp/controller'
import { createRepository } from './repository'
import { ProxyStore, IMPORT_TTL_MS } from './proxy-store'
import { Vault } from './vault'
import { NotFoundError } from '../shared/ipc-contract'
import { ValidationError } from '../shared/validation'

async function setup() {
  const db = openDatabase(':memory:')
  const repo = createRepository(db)
  const vault = new Vault(new Settings(db), { kdf: { memory: 1024, passes: 1, parallelism: 1 } })
  await vault.setup('246813')
  let now = 1_000_000
  const store = new ProxyStore(db, vault, () => now)
  const type = repo.createAccountType({ name: 'FB', homeUrl: 'https://facebook.com/', color: null })
  const a = repo.createAccount({ typeId: type.id, nickname: 'A', username: 'a@x.vn' })
  const b = repo.createAccount({ typeId: type.id, nickname: 'B', username: null })
  return { db, repo, store, a, b, tick: (ms: number) => (now += ms) }
}

const input = {
  name: 'US-03',
  protocol: 'http' as const,
  host: 'gate.example.com',
  port: 7000,
  username: 'user-03',
  password: 'S3cret!',
  notes: '',
}

describe('ProxyStore', () => {
  it('keeps the expiry date when an update leaves it out', async () => {
    const { store } = await setup()
    expect(store.create(input).expiresOn).toBeNull()
    const p = store.create({ ...input, host: 'b.example.com', expiresOn: '2027-01-31' })
    expect(p.expiresOn).toBe('2027-01-31')
    const next = { ...input, host: 'b.example.com', notes: 'x' }
    expect(store.update(p.id, next).expiresOn).toBe('2027-01-31')
    expect(store.update(p.id, { ...next, expiresOn: null }).expiresOn).toBeNull()
  })

  it('encrypts the password and only exposes a flag', async () => {
    const { db, store } = await setup()
    const p = store.create(input)
    expect(p).toMatchObject({
      name: 'US-03',
      hasPassword: true,
      status: 'unknown',
      accountCount: 0,
    })
    expect(JSON.stringify(p)).not.toContain('S3cret')
    const row = db.prepare('SELECT password_enc FROM proxies').get()!
    expect(String(row.password_enc)).toMatch(/^v1\./)
    expect(store.withSecret(p.id)?.password).toBe('S3cret!')
  })

  it('rejects a second proxy with the same protocol, host, port and username', async () => {
    const { store } = await setup()
    store.create(input)
    expect(() => store.create({ ...input, name: 'x' })).toThrow(ValidationError)
    expect(store.create({ ...input, username: 'user-04' }).id).toBeGreaterThan(0)
  })

  it('keeps the password when the edit leaves it out, and resets checks when the address moves', async () => {
    const { store } = await setup()
    const p = store.create(input)
    store.recordCheck(p.id, { ok: true, exitIp: '1.2.3.4', latencyMs: 20, error: null })
    const { password: _omit, ...rest } = input
    void _omit
    const renamed = store.update(p.id, { ...rest, name: 'renamed' })
    expect(renamed).toMatchObject({ name: 'renamed', status: 'ok', exitIp: '1.2.3.4' })
    expect(store.withSecret(p.id)?.password).toBe('S3cret!')
    const moved = store.update(p.id, { ...rest, port: 7001, password: null })
    expect(moved).toMatchObject({ status: 'unknown', exitIp: null, hasPassword: false })
  })

  it('counts accounts, and removing a proxy sets its accounts to no proxy', async () => {
    const { repo, store, a, b } = await setup()
    const p = store.create(input)
    repo.updateAccounts([a.id, b.id], { proxyId: p.id })
    repo.removeAccount(b.id)
    expect(store.get(p.id).accountCount).toBe(1)
    expect(store.forAccount(a.id)?.id).toBe(p.id)
    expect(store.remove([p.id])).toEqual([a.id])
    expect(repo.listAccounts().find((x) => x.id === a.id)?.proxyId).toBeNull()
    expect(repo.listTrash().accounts.find((x) => x.id === b.id)).toBeDefined()
    expect(() => store.get(p.id)).toThrow(NotFoundError)
  })

  it('refuses to assign a proxy that does not exist', async () => {
    const { repo, a } = await setup()
    expect(() => repo.updateAccounts([a.id], { proxyId: 99 })).toThrow(NotFoundError)
  })

  it('previews an import without passwords and reports duplicates and bad lines', async () => {
    const { store } = await setup()
    const existing = store.create(input)
    const preview = store.previewImport(
      [
        'http://user-03:new@gate.example.com:7000\tUS-03 new',
        'gate.example.com:7000:user-04:p4',
        'nonsense',
        'gate.example.com:7000:user-04:other',
      ].join('\n'),
    )
    expect(JSON.stringify(preview)).not.toMatch(/new@|p4|other/)
    expect(preview.rows.map((r) => r.status)).toEqual(['duplicate', 'new', 'invalid', 'duplicate'])
    expect(preview.rows[0]!.existing).toEqual({ id: existing.id, name: 'US-03' })
    expect(preview.rows[3]!.existing).toEqual({ id: null, name: 'gate.example.com:7000 (user-04)' })
  })

  it('commits with overwrite/skip decisions', async () => {
    const { store } = await setup()
    const existing = store.create(input)
    const preview = store.previewImport(
      'http://user-03:new@gate.example.com:7000\tUS-03 new\nhttp://a:b@h.example:1\nh.example:1:a:c',
    )
    const result = store.commitImport(preview.token, { 1: 'overwrite', 3: 'skip' })
    expect(result).toEqual({ added: 1, overwritten: 1, skipped: 1, invalid: 0 })
    expect(store.get(existing.id).name).toBe('US-03 new')
    expect(store.withSecret(existing.id)?.password).toBe('new')
    const added = store.list().find((p) => p.host === 'h.example')!
    expect(store.withSecret(added.id)?.password).toBe('b')
    expect(() => store.commitImport(preview.token, {})).toThrow(NotFoundError)
  })

  it('forgets an import after the time limit', async () => {
    const { store, tick } = await setup()
    const preview = store.previewImport('h.example:1')
    tick(IMPORT_TTL_MS + 1)
    expect(() => store.commitImport(preview.token, {})).toThrow(NotFoundError)
  })

  it('exports every proxy with its password', async () => {
    const { store } = await setup()
    store.create(input)
    expect(store.exportAll()).toEqual([
      {
        name: 'US-03',
        protocol: 'http',
        host: 'gate.example.com',
        port: 7000,
        username: 'user-03',
        password: 'S3cret!',
      },
    ])
  })
})
