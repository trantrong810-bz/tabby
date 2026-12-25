import { describe, expect, it, vi } from 'vitest'
import {
  ProxyManager,
  proxyConfig,
  MAX_PROXY_LOGINS_PER_MINUTE,
  type ProxySession,
} from './proxies'
import type { ProxyServer } from '../shared/types'

const proxy = (id: number, port = 7000): ProxyServer => ({
  id,
  name: `p${id}`,
  protocol: 'http',
  host: 'gate.example.com',
  port,
  username: 'u',
  hasPassword: true,
  notes: '',
  status: 'unknown',
  exitIp: null,
  latencyMs: null,
  checkedAt: null,
  expiresOn: null,
  accountCount: 1,
  updatedAt: '',
})

function setup() {
  const assigned = new Map<number, ProxyServer | null>([
    [1, proxy(10)],
    [2, null],
  ])
  const make = () => ({
    setProxy: vi.fn<ProxySession['setProxy']>(() => Promise.resolve()),
    closeAllConnections: vi.fn<ProxySession['closeAllConnections']>(() => Promise.resolve()),
    clearAuthCache: vi.fn<ProxySession['clearAuthCache']>(() => Promise.resolve()),
  })
  const sessions = new Map<string, ReturnType<typeof make>>()
  const session = (partition: string) => {
    if (!sessions.has(partition)) sessions.set(partition, make())
    return sessions.get(partition)!
  }
  const wc = { setWebRTCIPHandlingPolicy: vi.fn() }
  const reloadAccount = vi.fn()
  const markBad = vi.fn()
  let now = 0
  const manager = new ProxyManager({
    store: {
      forAccount: (id) => assigned.get(id) ?? null,
      withSecret: (id) => ({ ...proxy(id, assigned.get(1)?.port ?? 7000), password: 'pw' }),
      accountIds: (id) => [...assigned].filter(([, p]) => p?.id === id).map(([a]) => a),
      markBad,
    },
    accountOf: (partition) => ({ id: Number(partition.slice(-1)) }),
    partitionOf: (id) => `persist:acc-${id}`,
    session,
    reloadAccount,
    webContentsOf: () => [wc],
    now: () => now,
  })
  return {
    manager,
    assigned,
    session,
    wc,
    reloadAccount,
    markBad,
    tick: (ms: number) => (now += ms),
  }
}

describe('proxyConfig', () => {
  it('never falls back to a direct connection and proxies localhost too', () => {
    expect(proxyConfig({ protocol: 'socks5', host: 'h', port: 1 })).toEqual({
      mode: 'fixed_servers',
      proxyRules: 'socks5://h:1',
      proxyBypassRules: '<-loopback>',
    })
    expect(proxyConfig(null)).toEqual({ mode: 'direct' })
  })
})

describe('ProxyManager', () => {
  it('applies the account proxy and blocks non-proxied WebRTC before loading', async () => {
    const { manager, session, wc } = setup()
    await manager.prepare('persist:acc-1', wc)
    expect(session('persist:acc-1').setProxy).toHaveBeenCalledWith(
      expect.objectContaining({ proxyRules: 'http://gate.example.com:7000' }),
    )
    expect(wc.setWebRTCIPHandlingPolicy).toHaveBeenLastCalledWith('disable_non_proxied_udp')
    expect(manager.isProxied('persist:acc-1')).toBe(true)
    await manager.prepare('persist:acc-2', wc)
    expect(session('persist:acc-2').setProxy).toHaveBeenCalledWith({ mode: 'direct' })
    expect(wc.setWebRTCIPHandlingPolicy).toHaveBeenLastCalledWith('default')
  })

  it('does not call setProxy again when nothing changed', async () => {
    const { manager, session } = setup()
    await manager.prepare('persist:acc-1')
    await manager.prepare('persist:acc-1')
    expect(session('persist:acc-1').setProxy).toHaveBeenCalledTimes(1)
  })

  it('gives credentials only to the matching proxy, a few times per minute', async () => {
    const { manager, tick } = setup()
    expect(
      manager.credentials('persist:acc-1', { isProxy: true, host: 'gate.example.com', port: 7000 }),
    ).toBeNull()
    await manager.prepare('persist:acc-1')
    expect(
      manager.credentials('persist:acc-1', {
        isProxy: false,
        host: 'gate.example.com',
        port: 7000,
      }),
    ).toBeNull()
    expect(
      manager.credentials('persist:acc-1', { isProxy: true, host: 'evil.example', port: 7000 }),
    ).toBeNull()
    for (let i = 0; i < MAX_PROXY_LOGINS_PER_MINUTE; i++)
      expect(
        manager.credentials('persist:acc-1', {
          isProxy: true,
          host: 'GATE.example.com',
          port: 7000,
        }),
      ).toEqual({ username: 'u', password: 'pw' })
    expect(
      manager.credentials('persist:acc-1', { isProxy: true, host: 'gate.example.com', port: 7000 }),
    ).toBeNull()
    tick(60_001)
    expect(
      manager.credentials('persist:acc-1', { isProxy: true, host: 'gate.example.com', port: 7000 }),
    ).not.toBeNull()
  })

  it('re-applies and reloads open accounts when their proxy changes', async () => {
    const { manager, assigned, session, reloadAccount, wc } = setup()
    await manager.prepare('persist:acc-1')
    await manager.prepare('persist:acc-2')
    assigned.set(1, null)
    assigned.set(2, proxy(10))
    await manager.accountsChanged([1, 2, 3])
    expect(session('persist:acc-1').setProxy).toHaveBeenLastCalledWith({ mode: 'direct' })
    expect(session('persist:acc-1').closeAllConnections).toHaveBeenCalled()
    expect(reloadAccount.mock.calls.map((c: unknown[]) => c[0] as number)).toEqual([1, 2])
    expect(wc.setWebRTCIPHandlingPolicy).toHaveBeenLastCalledWith('disable_non_proxied_udp')
  })

  it('re-applies when the proxy address changes', async () => {
    const { manager, assigned, session, reloadAccount } = setup()
    await manager.prepare('persist:acc-1')
    assigned.set(1, proxy(10, 7001))
    await manager.proxyChanged(10)
    expect(session('persist:acc-1').setProxy).toHaveBeenLastCalledWith(
      expect.objectContaining({ proxyRules: 'http://gate.example.com:7001' }),
    )
    expect(reloadAccount).toHaveBeenCalledWith(1)
  })

  it('marks the proxy as failing', async () => {
    const { manager, markBad } = setup()
    manager.failed('persist:acc-1')
    expect(markBad).not.toHaveBeenCalled()
    await manager.prepare('persist:acc-1')
    manager.failed('persist:acc-1')
    expect(markBad).toHaveBeenCalledWith(10)
  })
})
