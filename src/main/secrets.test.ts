import { describe, expect, it } from 'vitest'
import { openDatabase } from './db'
import { Settings } from './mcp/controller'
import { createRepository } from './repository'
import { AccountSecrets, clearAllSecrets, secretAad } from './secrets'
import { Vault } from './vault'

async function setup() {
  const db = openDatabase(':memory:')
  const repo = createRepository(db)
  const vault = new Vault(new Settings(db), { kdf: { memory: 1024, passes: 1, parallelism: 1 } })
  await vault.setup('mat-khau-chinh')
  const type = repo.createAccountType({ name: 'FB', homeUrl: 'https://facebook.com/', color: null })
  const a = repo.createAccount({ typeId: type.id, nickname: 'A', username: 'a@x.vn' })
  const b = repo.createAccount({ typeId: type.id, nickname: 'B', username: null })
  return { db, repo, vault, secrets: new AccountSecrets(db, vault), a, b }
}

describe('AccountSecrets', () => {
  it('stores secrets encrypted and only exposes flags in the account list', async () => {
    const { db, repo, secrets, a } = await setup()
    secrets.set(a.id, { password: 'Mk-bi-mat-123', totpSecret: 'JBSWY3DPEHPK3PXP' })
    const row = db.prepare('SELECT password_enc, totp_enc FROM accounts WHERE id = ?').get(a.id)!
    expect(String(row.password_enc)).toMatch(/^v1\./)
    expect(JSON.stringify(row)).not.toMatch(/Mk-bi-mat|JBSWY3DP/)
    const listed = repo.listAccounts().find((x) => x.id === a.id)!
    expect(listed).toMatchObject({ hasPassword: true, hasTotp: true })
    expect(JSON.stringify(listed)).not.toMatch(/Mk-bi-mat|JBSWY3DP|_enc/)
    expect(secrets.reveal(a.id, 'password')).toBe('Mk-bi-mat-123')
    expect(secrets.totpCode(a.id, 0).code).toMatch(/^\d{6}$/)
  })

  it('keeps fields not in the patch, and clears with null', async () => {
    const { repo, secrets, a } = await setup()
    secrets.set(a.id, { password: 'one', totpSecret: 'JBSWY3DPEHPK3PXP' })
    secrets.set(a.id, { password: 'two' })
    expect(secrets.reveal(a.id, 'password')).toBe('two')
    expect(secrets.reveal(a.id, 'totp')).toBe('JBSWY3DPEHPK3PXP')
    secrets.set(a.id, { totpSecret: null })
    expect(secrets.reveal(a.id, 'totp')).toBeNull()
    expect(() => secrets.totpCode(a.id, 0)).toThrow(/2FA/)
    expect(repo.listAccounts().find((x) => x.id === a.id)!.hasTotp).toBe(false)
  })

  it('cannot move a ciphertext to another account', async () => {
    const { db, secrets, a, b } = await setup()
    secrets.set(a.id, { password: 'cua-a' })
    db.prepare(
      'UPDATE accounts SET password_enc = (SELECT password_enc FROM accounts WHERE id = ?) WHERE id = ?',
    ).run(a.id, b.id)
    expect(() => secrets.reveal(b.id, 'password')).toThrow()
    expect(secretAad('u', 'password')).toBe('account:u:password')
  })

  it('refuses while locked and for missing or deleted accounts', async () => {
    const { repo, vault, secrets, a, b } = await setup()
    repo.removeAccount(b.id)
    expect(() => secrets.set(b.id, { password: 'x' })).toThrow(/not found/)
    expect(() => secrets.set(999, { password: 'x' })).toThrow(/not found/)
    vault.lock()
    expect(() => secrets.set(a.id, { password: 'x' })).toThrow(/locked/)
  })
})

describe('clearAllSecrets', () => {
  it('drops every encrypted secret but keeps accounts and proxies', async () => {
    const { db, repo, secrets, a } = await setup()
    secrets.set(a.id, { password: 'pw', totpSecret: 'JBSWY3DPEHPK3PXP' })
    db.prepare(
      "INSERT INTO proxies (name, protocol, host, port, username, password_enc, updated_at) VALUES ('P', 'http', 'h', 1, 'u', 'v1.x', '')",
    ).run()
    const deleted: string[] = []
    clearAllSecrets(db, (key) => deleted.push(key))
    expect(repo.listAccounts().find((x) => x.id === a.id)).toMatchObject({
      hasPassword: false,
      hasTotp: false,
    })
    expect(db.prepare('SELECT password_enc FROM proxies').get()).toEqual({ password_enc: null })
    expect(deleted).toEqual(['mcp.tokenEnc'])
  })

  it('drops the saved video cookies', async () => {
    const { db } = await setup()
    db.exec("INSERT INTO video_cookies VALUES ('x.com', 'v1.x', 1, '', 1)")
    clearAllSecrets(db, () => undefined)
    expect(db.prepare('SELECT * FROM video_cookies').all()).toEqual([])
  })
})
