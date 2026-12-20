import { describe, expect, it, vi } from 'vitest'
import { openDatabase } from './db'
import { Settings } from './mcp/controller'
import { createRepository } from './repository'
import { MuseService, MUSE_VIDEOS_URL, isMuseHome, watchMuseSession } from './muse'
import { Vault } from './vault'

const KEY = 'abcDEF123_key-xyz'

type Fetch = ConstructorParameters<typeof MuseService>[0]['fetch']

async function setup(fetchImpl?: Fetch) {
  const db = openDatabase(':memory:')
  const repo = createRepository(db)
  const vault = new Vault(new Settings(db), { kdf: { memory: 1024, passes: 1, parallelism: 1 } })
  await vault.setup('123456')
  const type = repo.createAccountType({ name: 'Muse', homeUrl: 'https://muse.ai/' })
  const a = repo.createAccount({ typeId: type.id, username: 'a' })
  const b = repo.createAccount({ typeId: type.id, username: 'b' })
  const fetch: Fetch = fetchImpl ?? vi.fn<Fetch>()
  const now = new Date(2026, 11, 20, 16)
  const muse = new MuseService({ db, vault, fetch, now: () => now })
  return { db, repo, vault, muse, fetch, a, b, now }
}

const json = (status: number, body: unknown = []) =>
  Promise.resolve({ status, ok: status >= 200 && status < 300, json: () => Promise.resolve(body) })

describe('isMuseHome', () => {
  it('nhận muse.ai và tên miền con, không nhận trang khác', () => {
    expect(isMuseHome('https://muse.ai/')).toBe(true)
    expect(isMuseHome('https://app.muse.ai/x')).toBe(true)
    expect(isMuseHome('https://www.facebook.com/')).toBe(false)
    expect(isMuseHome('https://notmuse.ai/')).toBe(false)
  })
})

describe('MuseService', () => {
  it('lưu khóa mã hóa theo tài khoản, không lưu chữ thường, bỏ khóa trông bất thường', async () => {
    const { muse, db, a } = await setup()
    muse.captureKey(a.id, a.uid, KEY)
    const row = db.prepare('SELECT api_key_enc FROM muse_usage WHERE account_id = ?').get(a.id)
    expect(typeof row?.api_key_enc).toBe('string')
    expect(String(row?.api_key_enc)).not.toContain(KEY)
    expect(muse.hasKey(a.id)).toBe(true)
    muse.captureKey(a.id, a.uid, 'x y <script>')
    muse.captureKey(a.id, a.uid, '')
    expect(muse.revealKey(a.id, a.uid)).toBe(KEY)
  })

  it('đọc danh sách video bằng khóa và lưu số đã tính', async () => {
    const created = Math.floor(new Date(2026, 11, 20, 9).getTime() / 1000)
    const fetch = vi.fn(() => json(200, [{ tcreated: created, duration: 210, own: true }]))
    const { muse, a } = await setup(fetch)
    muse.captureKey(a.id, a.uid, KEY)
    const row = await muse.refresh(a.id, a.uid)
    expect(fetch).toHaveBeenCalledWith(MUSE_VIDEOS_URL, { headers: { Key: KEY } }, a.uid)
    expect(row.status).toBe('ok')
    expect(row.usage?.day).toEqual({ videos: 1, seconds: 210 })
    expect(muse.get([a.id])[a.id]?.usage?.all.videos).toBe(1)
  })

  it('chưa có khóa thì không gọi mạng; khóa bị từ chối thì báo badKey và giữ số cũ', async () => {
    const fetch = vi.fn(() => json(200, []))
    const { muse, a } = await setup(fetch)
    expect((await muse.refresh(a.id, a.uid)).status).toBe('noKey')
    expect(fetch).not.toHaveBeenCalled()
    muse.captureKey(a.id, a.uid, KEY)
    await muse.refresh(a.id, a.uid)
    fetch.mockImplementationOnce(() => json(401))
    const row = await muse.refresh(a.id, a.uid)
    expect(row.status).toBe('badKey')
    expect(row.usage).not.toBeNull()
  })

  it('402 khi đọc thì gắn cờ hết credit; lỗi mạng giữ số cũ', async () => {
    const fetch = vi.fn(() => json(402))
    const { muse, a } = await setup(fetch)
    muse.captureKey(a.id, a.uid, KEY)
    expect((await muse.refresh(a.id, a.uid)).outOfCreditAt).not.toBeNull()
    fetch.mockImplementationOnce(() => Promise.reject(new Error('offline')))
    expect((await muse.refresh(a.id, a.uid)).status).toBe('network')
  })

  it('cờ hết credit gắn đúng tài khoản và xóa được', async () => {
    const { muse, a, b } = await setup()
    muse.markOutOfCredit(a.id)
    expect(muse.get([a.id, b.id])[a.id]?.outOfCreditAt).not.toBeNull()
    expect(muse.get([a.id, b.id])[b.id]?.outOfCreditAt ?? null).toBeNull()
    muse.clearOutOfCredit(a.id)
    expect(muse.get([a.id])[a.id]?.outOfCreditAt).toBeNull()
  })

  it('xóa hẳn tài khoản thì xóa khóa và số liệu theo', async () => {
    const { muse, repo, db, a } = await setup()
    muse.captureKey(a.id, a.uid, KEY)
    repo.removeAccount(a.id)
    repo.purgeAccounts([a.id])
    expect(db.prepare('SELECT COUNT(*) AS n FROM muse_usage').get()?.n).toBe(0)
  })
})

describe('MuseService.refreshMany', () => {
  it('đọc mọi tài khoản, không quá 3 yêu cầu cùng lúc', async () => {
    let running = 0
    let peak = 0
    const fetch = vi.fn(async () => {
      running++
      peak = Math.max(peak, running)
      await new Promise((r) => setTimeout(r, 5))
      running--
      return { status: 200, ok: true, json: () => Promise.resolve([]) }
    })
    const { muse, repo, a, b } = await setup(fetch)
    const more = [2, 3, 4].map((n) => repo.createAccount({ typeId: a.typeId, username: `u${n}` }))
    const all = [a, b, ...more]
    for (const x of all) muse.captureKey(x.id, x.uid, KEY)
    const rows = await muse.refreshMany(all)
    expect(Object.keys(rows)).toHaveLength(5)
    expect(rows[a.id]!.status).toBe('ok')
    expect(peak).toBeLessThanOrEqual(3)
    expect(fetch).toHaveBeenCalledTimes(5)
  })
})

describe('watchMuseSession', () => {
  function fakeSession() {
    const handlers: {
      before?: (d: never, cb: (r: object) => void) => void
      completed?: (d: never) => void
    } = {}
    return {
      handlers,
      webRequest: {
        onBeforeSendHeaders: vi.fn(
          (_f: unknown, fn: (d: never, cb: (r: object) => void) => void) => {
            handlers.before = fn
          },
        ),
        onCompleted: vi.fn((_f: unknown, fn: (d: never) => void) => {
          handlers.completed = fn
        }),
      },
    }
  }

  it('bắt khóa từ yêu cầu API của chính trang, không sửa yêu cầu', () => {
    const ses = fakeSession()
    const onKey = vi.fn()
    watchMuseSession(ses, { onKey, onOutOfCredit: vi.fn(), onCredit: vi.fn() })
    const cb = vi.fn()
    ses.handlers.before!({ requestHeaders: { Key: KEY } } as never, cb)
    expect(onKey).toHaveBeenCalledWith(KEY)
    expect(cb).toHaveBeenCalledWith({})
    ses.handlers.before!({ requestHeaders: { key: KEY } } as never, cb)
    expect(onKey).toHaveBeenCalledTimes(2)
    ses.handlers.before!({ requestHeaders: {} } as never, cb)
    expect(onKey).toHaveBeenCalledTimes(2)
  })

  it('402 gắn cờ hết credit, POST thành công xóa cờ, GET thành công không đổi', () => {
    const ses = fakeSession()
    const deps = { onKey: vi.fn(), onOutOfCredit: vi.fn(), onCredit: vi.fn() }
    watchMuseSession(ses, deps)
    ses.handlers.completed!({ statusCode: 402, method: 'POST' } as never)
    expect(deps.onOutOfCredit).toHaveBeenCalledOnce()
    ses.handlers.completed!({ statusCode: 200, method: 'GET' } as never)
    expect(deps.onCredit).not.toHaveBeenCalled()
    ses.handlers.completed!({ statusCode: 201, method: 'POST' } as never)
    expect(deps.onCredit).toHaveBeenCalledOnce()
  })
})
