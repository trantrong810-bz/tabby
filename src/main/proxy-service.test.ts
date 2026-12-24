import { describe, expect, it, vi } from 'vitest'
import { openDatabase } from './db'
import { Settings } from './mcp/controller'
import { createRepository } from './repository'
import { ProxyStore } from './proxy-store'
import { createProxyService } from './proxy-service'
import { Vault } from './vault'

async function setup(pinOk = true) {
  const db = openDatabase(':memory:')
  const repo = createRepository(db)
  const vault = new Vault(new Settings(db), { kdf: { memory: 1024, passes: 1, parallelism: 1 } })
  await vault.setup('246813')
  const store = new ProxyStore(db, vault)
  const manager = {
    accountsChanged: vi.fn(() => Promise.resolve()),
    proxyChanged: vi.fn(() => Promise.resolve()),
  }
  const check = vi.fn((p: { password: string }) =>
    Promise.resolve({
      ok: p.password === 'pw',
      exitIp: p.password === 'pw' ? '9.9.9.9' : null,
      latencyMs: 10,
      error: p.password === 'pw' ? null : 'HTTP 407',
    }),
  )
  const writeExportFile = vi.fn((text: string) => Promise.resolve(text.length > 0))
  const publish = vi.fn()
  const dropFromBlanks = vi.fn<(ids: number[]) => number[]>(() => [])
  const service = createProxyService({
    store,
    manager,
    dropFromBlanks,
    check,
    readImportFile: () => Promise.resolve('h.example:1:u:pw'),
    writeExportFile,
    verifyPin: () => Promise.resolve(pinOk),
    retryAfterMs: () => 30_000,
    publish,
  })
  const type = repo.createAccountType({ name: 'FB', homeUrl: 'https://facebook.com/', color: null })
  const account = repo.createAccount({ typeId: type.id, nickname: 'A' })
  return { service, store, repo, manager, check, writeExportFile, publish, account, dropFromBlanks }
}

const input = {
  name: 'P',
  protocol: 'http' as const,
  host: 'h.example',
  port: 1,
  username: 'u',
  notes: '',
}

describe('proxy service', () => {
  it('checks saved proxies and stores the result', async () => {
    const { service } = await setup()
    const p = service.create({ ...input, password: 'pw' })
    const [after] = await service.check([p.id, p.id])
    expect(after).toMatchObject({ status: 'ok', exitIp: '9.9.9.9', latencyMs: 10 })
  })

  it('tests an unsaved form with the stored password when the field is left empty', async () => {
    const { service, check } = await setup()
    const p = service.create({ ...input, password: 'pw' })
    expect((await service.test(input, p.id)).ok).toBe(true)
    expect((await service.test({ ...input, password: 'other' }, p.id)).ok).toBe(false)
    expect(check).toHaveBeenCalledTimes(2)
  })

  it('re-applies tabs when a proxy changes or is removed', async () => {
    const { service, manager, repo, account } = await setup()
    const p = service.create(input)
    repo.updateAccounts([account.id], { proxyId: p.id })
    await service.update(p.id, { ...input, port: 2 })
    expect(manager.proxyChanged).toHaveBeenCalledWith(p.id)
    expect(await service.remove([p.id, 999])).toBe(1)
    expect(manager.accountsChanged).toHaveBeenCalledWith([account.id])
  })

  it('lets empty browsers go when their proxy is removed', async () => {
    const { service, manager, repo, account, dropFromBlanks } = await setup()
    const p = service.create(input)
    repo.updateAccounts([account.id], { proxyId: p.id })
    dropFromBlanks.mockReturnValue([-2])
    await service.remove([p.id, 999])
    expect(dropFromBlanks).toHaveBeenCalledWith([p.id])
    expect(manager.accountsChanged).toHaveBeenCalledWith([account.id, -2])
  })

  it('tells the UI when accounts switch proxy, so account counts refresh', async () => {
    const { service, manager, publish, account } = await setup()
    publish.mockClear()
    await service.accountsChanged([account.id])
    expect(manager.accountsChanged).toHaveBeenCalledWith([account.id])
    expect(publish).toHaveBeenCalledTimes(1)
  })

  it('needs the PIN to export, and writes passwords in the import format', async () => {
    const wrong = await setup(false)
    wrong.service.create({ ...input, password: 'pw' })
    expect(await wrong.service.exportFile('000000')).toEqual({
      status: 'wrongPin',
      retryAfterMs: 30_000,
    })
    expect(wrong.writeExportFile).not.toHaveBeenCalled()
    const { service, writeExportFile } = await setup()
    service.create({ ...input, password: 'p w' })
    expect(await service.exportFile('246813')).toEqual({ status: 'saved', count: 1 })
    expect(writeExportFile.mock.calls[0]![0]).toContain('http://u:p%20w@h.example:1\tP')
  })

  it('passes a missing PIN (no-PIN mode) to the PIN check and refuses when it fails', async () => {
    const wrong = await setup(false)
    expect(await wrong.service.exportFile(null)).toMatchObject({ status: 'wrongPin' })
    const { service } = await setup()
    service.create({ ...input, password: 'pw' })
    expect(await service.exportFile(null)).toEqual({ status: 'saved', count: 1 })
  })

  it('imports from a file and re-applies overwritten proxies', async () => {
    const { service, manager } = await setup()
    const p = service.create({ ...input, password: 'old' })
    const preview = (await service.previewFile())!
    expect(preview.rows[0]!.status).toBe('duplicate')
    expect(service.commit(preview.token, { 1: 'overwrite' }).overwritten).toBe(1)
    expect(manager.proxyChanged).toHaveBeenCalledWith(p.id)
  })
})
