import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProxyServer } from '../shared/types'
import { expiryStage } from '../shared/alerts'
import { AlertStore } from './alert-store'
import { Alerts, TOAST_DELAY_MS } from './alerts'
import { openDatabase } from './db'

const proxy = (id: number, patch: Partial<ProxyServer> = {}): ProxyServer => ({
  id,
  name: `P${id}`,
  protocol: 'http',
  host: 'h',
  port: 1,
  username: 'secret-user',
  hasPassword: false,
  notes: '',
  status: 'bad',
  exitIp: null,
  latencyMs: null,
  checkedAt: null,
  expiresOn: null,
  accountCount: 2,
  updatedAt: '',
  ...patch,
})

function setup(proxies: ProxyServer[] = []) {
  const state = {
    proxies,
    accounts: [{ id: 12, nickname: 'Shop', typeId: 1 }],
    known: new Set([12]),
    blanks: 0,
    locked: false,
  }
  const toast = vi.fn()
  const alerts = new Alerts({
    store: new AlertStore(openDatabase(':memory:')),
    proxies: () => state.proxies,
    blankUses: () => state.blanks,
    accounts: () => state.accounts,
    types: () => [{ id: 1, name: 'Facebook' }],
    signInsKnown: () => state.known,
    locked: () => state.locked,
    toast,
  })
  const kinds = () => alerts.page().items.map((x) => `${x.kind}:${x.targetId}`)
  return { state, toast, alerts, kinds }
}

describe('expiryStage', () => {
  it('3 days, 1 day, expired, by the local calendar day', () => {
    const at = (h: number) => new Date(2026, 11, 25, h)
    const stages = [
      '2026-12-29',
      '2026-12-28',
      '2026-12-27',
      '2026-12-26',
      '2026-12-25',
      '2026-12-24',
    ]
    for (const h of [0, 23])
      expect(stages.map((d) => expiryStage(d, at(h)))).toEqual([0, 1, 1, 2, 2, 3])
    expect(expiryStage(null, at(0))).toBe(0)
  })
})

describe('Alerts', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: new Date(2026, 11, 25, 9) })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('a proxy alert ends when the proxy works, is removed, or nobody uses it', () => {
    const { state, alerts, kinds } = setup([proxy(1), proxy(2), proxy(3)])
    for (const id of [1, 2, 3]) alerts.proxyDown(id)
    expect(alerts.page()).toMatchObject({ unseen: 3 })
    expect(alerts.page().items[0]).toMatchObject({ name: 'P1', accounts: 2 })
    state.proxies = [proxy(1, { status: 'ok' }), proxy(3, { accountCount: 0 })]
    alerts.sync()
    expect(kinds()).toEqual([])
  })

  it('counts blank browsers as users of the proxy', () => {
    const { state, alerts } = setup([proxy(1, { accountCount: 0 })])
    state.blanks = 1
    alerts.proxyDown(1)
    expect(alerts.page().items[0]!.accounts).toBe(1)
  })

  it('follows the expiry date: warns, then goes away when it is extended', () => {
    const { state, alerts, kinds } = setup([proxy(1, { status: 'ok', expiresOn: '2026-12-28' })])
    alerts.sync()
    expect(alerts.page().items[0]).toMatchObject({ kind: 'proxyExpiry', expiresOn: '2026-12-28' })
    state.proxies = [proxy(1, { status: 'ok', expiresOn: '2027-12-28' })]
    alerts.sync()
    expect(kinds()).toEqual([])
  })

  it('puts alerts that come together into one notification, only those still true', async () => {
    const { state, toast, alerts } = setup([
      proxy(1),
      proxy(2, { status: 'ok', expiresOn: '2026-12-01' }),
    ])
    alerts.proxyDown(1)
    alerts.signedOut(12)
    alerts.sync()
    alerts.signedIn(12)
    await vi.advanceTimersByTimeAsync(TOAST_DELAY_MS)
    expect(toast).toHaveBeenCalledTimes(1)
    expect((toast.mock.calls[0]![0] as unknown[]).length).toBe(2)
    alerts.sync()
    await vi.advanceTimersByTimeAsync(TOAST_DELAY_MS)
    expect(toast).toHaveBeenCalledTimes(1)
    state.locked = true
    alerts.signedOut(12)
    await vi.advanceTimersByTimeAsync(TOAST_DELAY_MS)
    expect(toast).toHaveBeenCalledTimes(1)
  })

  it('raises nothing new about expiry while locked', () => {
    const { state, alerts, kinds } = setup([proxy(1, { expiresOn: '2026-12-01' })])
    state.locked = true
    alerts.sync()
    expect(kinds()).toEqual([])
  })

  it('names the account and drops it once deleted', () => {
    const { state, alerts, kinds } = setup()
    alerts.signedOut(12)
    expect(alerts.page().items[0]).toMatchObject({ name: 'Shop', typeName: 'Facebook' })
    state.accounts = []
    expect(alerts.page()).toEqual({ items: [], unseen: 0 })
    state.known = new Set()
    alerts.sync()
    expect(kinds()).toEqual([])
  })
})
