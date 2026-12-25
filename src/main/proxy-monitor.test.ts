import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProxyCheckResult } from '../shared/types'
import { PROXY_CHECK_MS, PROXY_CONFIRM_MS, ProxyMonitor } from './proxy-monitor'

const ok: ProxyCheckResult = { ok: true, exitIp: '1.2.3.4', latencyMs: 20, error: null }
const bad: ProxyCheckResult = { ok: false, exitIp: null, latencyMs: null, error: 'timeout' }

function setup(watched: number[] = [1]) {
  const state = {
    watched,
    locked: false,
    online: true,
    results: new Map<number, ProxyCheckResult | null>(),
  }
  const deps = {
    watched: () => state.watched,
    probe: vi.fn((id: number): Promise<ProxyCheckResult | null> =>
      Promise.resolve(state.results.get(id) ?? ok),
    ),
    record: vi.fn(),
    online: vi.fn(() => Promise.resolve(state.online)),
    locked: () => state.locked,
    down: vi.fn(),
  }
  return { state, deps, monitor: new ProxyMonitor(deps) }
}
const flush = () => vi.advanceTimersByTimeAsync(0)

describe('ProxyMonitor', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  it('checks each watched proxy at once, then every 15 minutes', async () => {
    const { deps, monitor } = setup([1, 2, 1])
    monitor.tick()
    await flush()
    expect(deps.probe.mock.calls.map(([id]) => id)).toEqual([1, 2])
    expect(deps.record).toHaveBeenCalledWith(1, ok)
    await vi.advanceTimersByTimeAsync(PROXY_CHECK_MS - 1000)
    monitor.tick()
    await flush()
    expect(deps.probe).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(1000)
    monitor.tick()
    await flush()
    expect(deps.probe).toHaveBeenCalledTimes(4)
    expect(deps.online).not.toHaveBeenCalled()
  })

  it('reports only after a second failure one minute later', async () => {
    const { state, deps, monitor } = setup()
    state.results.set(1, bad)
    monitor.tick()
    await flush()
    expect(deps.record).toHaveBeenCalledWith(1, bad)
    expect(deps.down).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(PROXY_CONFIRM_MS)
    expect(deps.probe).toHaveBeenCalledTimes(2)
    expect(deps.down).toHaveBeenCalledExactlyOnceWith(1)
  })

  it('does not report when the second check works, and starts counting again', async () => {
    const { state, deps, monitor } = setup()
    state.results.set(1, bad)
    monitor.tick()
    await flush()
    state.results.set(1, ok)
    await vi.advanceTimersByTimeAsync(PROXY_CONFIRM_MS)
    expect(deps.record).toHaveBeenLastCalledWith(1, ok)
    state.results.set(1, bad)
    await vi.advanceTimersByTimeAsync(PROXY_CHECK_MS)
    monitor.tick()
    await flush()
    expect(deps.down).not.toHaveBeenCalled()
  })

  it('says nothing and records nothing without a network, then tries again on the next tick', async () => {
    const { state, deps, monitor } = setup()
    state.results.set(1, bad)
    state.online = false
    monitor.tick()
    await vi.advanceTimersByTimeAsync(PROXY_CONFIRM_MS * 2)
    expect(deps.record).not.toHaveBeenCalled()
    expect(deps.probe).toHaveBeenCalledTimes(1)
    deps.online.mockRejectedValueOnce(new Error('no route'))
    monitor.tick()
    await flush()
    expect(deps.probe).toHaveBeenCalledTimes(2)
    expect(deps.record).not.toHaveBeenCalled()
    expect(deps.down).not.toHaveBeenCalled()
  })

  it('losing the network before the second check cancels the pending report', async () => {
    const { state, deps, monitor } = setup()
    state.results.set(1, bad)
    monitor.tick()
    await flush()
    state.online = false
    await vi.advanceTimersByTimeAsync(PROXY_CONFIRM_MS)
    state.online = true
    monitor.tick()
    await flush()
    expect(deps.down).not.toHaveBeenCalled()
  })

  it('does nothing while the app is locked, also for a pending second check', async () => {
    const { state, deps, monitor } = setup()
    state.results.set(1, bad)
    monitor.tick()
    await flush()
    state.locked = true
    await vi.advanceTimersByTimeAsync(PROXY_CONFIRM_MS)
    monitor.tick()
    await flush()
    expect(deps.probe).toHaveBeenCalledTimes(1)
    expect(deps.down).not.toHaveBeenCalled()
    state.locked = false
    monitor.tick()
    await flush()
    expect(deps.probe).toHaveBeenCalledTimes(2)
  })

  it('failed() counts as the first failure, once', async () => {
    const { state, deps, monitor } = setup()
    state.results.set(1, bad)
    monitor.failed(1)
    monitor.failed(1)
    await vi.advanceTimersByTimeAsync(PROXY_CONFIRM_MS)
    expect(deps.probe).toHaveBeenCalledTimes(1)
    expect(deps.down).toHaveBeenCalledExactlyOnceWith(1)
  })

  it('survives a removed proxy, a probe that throws, and never probes one proxy twice at once', async () => {
    const { deps, monitor } = setup([1, 2])
    let finish: (value: ProxyCheckResult | null) => void = () => undefined
    deps.probe.mockImplementation((id) =>
      id === 2
        ? Promise.reject(new Error('locked'))
        : new Promise((resolve) => {
            finish = resolve
          }),
    )
    monitor.tick()
    await flush()
    monitor.tick()
    monitor.failed(1)
    await flush()
    expect(deps.probe.mock.calls.filter(([id]) => id === 1)).toHaveLength(1)
    finish(null)
    await flush()
    expect(deps.record).not.toHaveBeenCalled()
    expect(deps.down).not.toHaveBeenCalled()
  })

  it('stop() cancels the pending second check', async () => {
    const { state, deps, monitor } = setup()
    state.results.set(1, bad)
    monitor.tick()
    await flush()
    monitor.stop()
    await vi.advanceTimersByTimeAsync(PROXY_CONFIRM_MS)
    expect(deps.probe).toHaveBeenCalledTimes(1)
  })
})
