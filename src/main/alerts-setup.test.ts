import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ProxyCheckResult, ProxyServer } from '../shared/types'

vi.mock('electron', () => ({ net: { isOnline: () => true } }))
const { setupAlerts } = await import('./alerts-setup')
const { openDatabase } = await import('./db')
const { createRepository } = await import('./repository')

function setup() {
  const db = openDatabase(':memory:')
  const settings = new Map<string, string>()
  const proxy = {
    id: 7,
    name: 'P',
    expiresOn: null,
    status: 'bad',
    accountCount: 0,
  } as unknown as ProxyServer
  const checkProxy = Object.assign(
    vi.fn(() => Promise.resolve({ ok: false } as unknown as ProxyCheckResult)),
    { direct: vi.fn(() => Promise.resolve(true)) },
  )
  const recordCheck = vi.fn()
  const state = { locked: false, open: [3] }
  const show = vi.fn()
  const onOpen = vi.fn()
  const onProxyChecked = vi.fn()
  const alerts = setupAlerts({
    db,
    repo: createRepository(db),
    settings: { get: (k) => settings.get(k) ?? null, set: (k, v) => void settings.set(k, v) },
    proxies: { list: () => [proxy], withSecret: () => proxy as never, recordCheck },
    blankUses: () => 1,
    openBrowsers: () => state.open,
    proxyOf: (id) => (id === 3 ? proxy : null),
    checkProxy: checkProxy,
    cookies: () => Promise.resolve([]),
    locked: () => state.locked,
    language: () => 'vi',
    toasts: { show },
    onChanged: vi.fn(),
    onProxyChecked,
    onOpen,
  })
  return { alerts, state, checkProxy, recordCheck, show, onOpen, onProxyChecked }
}

describe('setupAlerts', () => {
  afterEach(() => vi.useRealTimers())

  it('checks the proxies of open browsers and stores the result', async () => {
    const { alerts, recordCheck, onProxyChecked } = setup()
    alerts.check()
    await vi.waitFor(() => expect(recordCheck).toHaveBeenCalledWith(7, { ok: false }))
    expect(onProxyChecked).toHaveBeenCalled()
    alerts.stop()
  })

  it('checks nothing while locked, or when no open browser uses a proxy', () => {
    const { alerts, state, checkProxy } = setup()
    state.locked = true
    alerts.check()
    state.locked = false
    state.open = [4]
    alerts.check()
    expect(checkProxy).not.toHaveBeenCalled()
    alerts.stop()
  })

  it('shows a Windows notification for a new alert, and a click opens that alert', () => {
    vi.useFakeTimers()
    const { alerts, show, onOpen } = setup()
    alerts.center.proxyDown(7)
    vi.advanceTimersByTime(60_000)
    expect(show).toHaveBeenCalledTimes(1)
    ;(show.mock.calls[0] as unknown as [unknown, () => void])[1]()
    expect(onOpen).toHaveBeenCalledWith({ kind: 'proxyDown', targetId: 7 })
    alerts.stop()
  })

  it('stays silent when notifications are off, and the alert is still listed', () => {
    vi.useFakeTimers()
    const { alerts, show } = setup()
    expect(alerts.controller.toasts()).toBe(true)
    expect(alerts.controller.setToasts(false)).toBe(false)
    alerts.center.proxyDown(7)
    vi.advanceTimersByTime(60_000)
    expect(show).not.toHaveBeenCalled()
    expect(alerts.controller.page().items).toHaveLength(1)
    alerts.stop()
  })

  it('runs every minute until stopped', () => {
    vi.useFakeTimers()
    const { alerts } = setup()
    const sync = vi.spyOn(alerts.center, 'sync')
    alerts.start()
    vi.advanceTimersByTime(120_000)
    const runs = sync.mock.calls.length
    expect(runs).toBeGreaterThanOrEqual(2)
    alerts.stop()
    vi.advanceTimersByTime(120_000)
    expect(sync.mock.calls.length).toBe(runs)
  })
})
