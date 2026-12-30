import { describe, expect, it, vi } from 'vitest'
import { setupBlanks } from './blank-setup'
import { openDatabase } from './db'
import { Settings } from './mcp/controller'
import { partitionFor } from './partitions'
import { createRepository } from './repository'

function create() {
  const db = openDatabase(':memory:')
  const repo = createRepository(db)
  const type = repo.createAccountType({ name: 'T', homeUrl: 'https://t.test/', color: '#1677e0' })
  const account = repo.createAccount({ typeId: type.id })
  const clear = vi.fn(() => Promise.resolve())
  const setup = setupBlanks({
    settings: new Settings(db),
    repo,
    cookies: () => Promise.resolve([]),
    mirror: () => Promise.resolve(),
    cleaner: { clear },
    onChanged: vi.fn(),
  })
  return { setup, blanks: setup.blanks, account, type, clear }
}

/** `promise` đã xong chưa, sau khi mọi việc đang chờ chạy hết. */
async function done(promise: Promise<unknown>): Promise<boolean> {
  let finished = false
  void promise.then(() => (finished = true))
  await new Promise((r) => setTimeout(r, 5))
  return finished
}

describe('setupBlanks', () => {
  it('holds every page back until the last run is settled', async () => {
    const { setup, account } = create()
    const ready = setup.ready(partitionFor(account.uid))
    expect(await done(ready)).toBe(false)
    setup.settle()
    setup.settle()
    expect(await done(ready)).toBe(true)
  })

  it('makes an account wait for the last cookie copy from the browser it was saved in', async () => {
    const { setup, blanks, account } = create()
    setup.settle()
    let copied: () => void = () => undefined
    vi.spyOn(blanks, 'locate').mockReturnValue({ browserId: -1, pageId: 1 })
    const detach = vi
      .spyOn(blanks, 'detach')
      .mockReturnValue(new Promise<void>((resolve) => (copied = resolve)))
    setup.opened(account.id, false)
    expect(detach).toHaveBeenCalledWith(account.id)
    const ready = setup.ready(partitionFor(account.uid))
    const copy = setup.copied(partitionFor(account.uid))
    expect(await done(Promise.race([ready, copy]))).toBe(false)
    copied()
    expect(await done(Promise.all([ready, copy]))).toBe(true)
  })

  it('forgets a closed "Trống" browser and wipes its data', async () => {
    const { setup, blanks, clear, type } = create()
    const { id, uid } = blanks.create(type.id)
    setup.closed(id)
    await vi.waitFor(() => expect(clear).toHaveBeenCalledWith([uid]))
    expect(blanks.get(id)).toBeNull()
  })

  it('drops unused browsers at startup, keeping new tabs only when resuming', () => {
    const { setup, blanks, type } = create()
    const page = (url: string) => [{ id: 1, url, title: '', favicon: null }] as never
    const empty = blanks.create(type.id).id
    const newTab = blanks.create(null).id
    blanks.remember(newTab, page('https://www.google.com/'), 1)
    const used = blanks.create(null).id
    blanks.remember(used, page('https://t.test/a'), 1)
    const left = (): number[] => blanks.list().map((b) => b.id)
    const remove = vi.spyOn(blanks, 'remove')
    setup.dropUnused(true)
    expect(remove.mock.calls.map(([id]) => id)).toEqual([empty])
    setup.dropUnused(false)
    expect(remove.mock.calls.map(([id]) => id)).toContain(newTab)
    expect(left()).toContain(used)
  })
})
