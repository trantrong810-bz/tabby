import { beforeEach, describe, expect, it, vi } from 'vitest'

type Listener = (...args: unknown[]) => void
const fake = vi.hoisted(() => ({
  on: new Map<string, Listener>(),
  setProxy: vi.fn(() => Promise.resolve()),
}))
vi.mock('electron', () => ({
  app: { on: (name: string, fn: Listener) => fake.on.set(name, fn) },
  net: {},
  session: { fromPartition: () => ({ setProxy: fake.setProxy }) },
}))
const { setupProxies } = await import('./proxy-setup')
const { openDatabase } = await import('./db')
const { partitionFor } = await import('./partitions')
const { createRepository } = await import('./repository')

function create() {
  const db = openDatabase(':memory:')
  const repo = createRepository(db)
  const type = repo.createAccountType({ name: 'T', homeUrl: 'https://t.test/', color: '#1677e0' })
  const vault = {
    encrypt: (text: string) => text,
    decrypt: (blob: string) => blob,
    retryAfterMs: () => 0,
  }
  const own = repo.createAccount({ typeId: type.id })
  const other = repo.createAccount({ typeId: type.id })
  const partitions = new Map<object, string>()
  const blank = { proxyId: null as number | null }
  const refresh = vi.fn()
  const proxies = setupProxies({
    db,
    vault: vault as never,
    browsers: {
      ofPartition: (p: string) => [own, other].find((a) => partitionFor(a.uid) === p) ?? null,
      uid: () => null,
    } as never,
    blanks: { get: () => blank, usingProxy: () => [], dropProxies: () => [-1] } as never,
    tabs: () => ({ refresh, reloadAll: vi.fn(), allWebContents: () => [] }),
    partitionOf: (ses) => partitions.get(ses),
    files: {} as never,
    security: () => ({ verifyPin: () => Promise.resolve(true) }),
    onFailed: vi.fn(),
    publish: vi.fn(),
  })
  const proxy = proxies.store.create({
    name: 'P',
    protocol: 'http',
    host: '10.0.0.1',
    port: 8080,
    username: 'u',
    password: 'secret',
    notes: '',
  })
  repo.updateAccounts([own.id], { proxyId: proxy.id })
  const page = (uid: string) => {
    const wc = { session: {}, setWebRTCIPHandlingPolicy: vi.fn() }
    partitions.set(wc.session, partitionFor(uid))
    return wc
  }
  const login = (wc: object | null, authInfo: object) => {
    const callback = vi.fn()
    const event = { preventDefault: vi.fn() }
    fake.on.get('login')!(event, wc, {}, authInfo, callback)
    return { callback, event }
  }
  return { proxies, proxy, own, other, page, login, blank, refresh }
}
const asking = { isProxy: true, host: '10.0.0.1', port: 8080 }

describe('setupProxies', () => {
  beforeEach(() => fake.setProxy.mockClear())

  it('gives the proxy password only to pages of the account that owns the proxy', async () => {
    const { proxies, own, other, page, login } = create()
    await proxies.manager.prepare(partitionFor(own.uid))
    await proxies.manager.prepare(partitionFor(other.uid))
    expect(login(page(own.uid), asking).callback).toHaveBeenCalledWith('u', 'secret')
    expect(login(page(other.uid), asking).callback).toHaveBeenCalledWith()
  })

  it('leaves website logins and unknown sessions to Electron', () => {
    const { own, page, login } = create()
    for (const { callback, event } of [
      login(page(own.uid), { ...asking, isProxy: false }),
      login(null, asking),
      login({ session: {} }, asking),
    ]) {
      expect(callback).not.toHaveBeenCalled()
      expect(event.preventDefault).not.toHaveBeenCalled()
    }
  })

  it('keeps WebRTC of popups behind the proxy', async () => {
    const { proxies, own, other, page } = create()
    await proxies.manager.prepare(partitionFor(own.uid))
    await proxies.manager.prepare(partitionFor(other.uid))
    const popups = [page(own.uid), page(other.uid)]
    for (const popup of popups) fake.on.get('web-contents-created')!({}, popup)
    expect(popups[0]!.setWebRTCIPHandlingPolicy).toHaveBeenCalledWith('disable_non_proxied_udp')
    expect(popups[1]!.setWebRTCIPHandlingPolicy).not.toHaveBeenCalled()
  })

  it('finds the proxy of accounts and "Trống" browsers', () => {
    const { proxies, proxy, own, other, blank } = create()
    expect(proxies.of(own.id)?.id).toBe(proxy.id)
    expect(proxies.of(other.id)).toBeNull()
    expect(proxies.of(-1)).toBeNull()
    blank.proxyId = proxy.id
    expect(proxies.of(-1)?.id).toBe(proxy.id)
  })
})
