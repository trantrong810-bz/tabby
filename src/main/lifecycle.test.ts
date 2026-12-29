import { describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_LIFECYCLE,
  idleLimits,
  planLifecycle,
  readLifecycleSettings,
  TabLifecycle,
  writeLifecycleSettings,
  type PlanInput,
  type PlanTab,
} from './lifecycle'
import type { Account } from '../shared/types'

const MIN = 60_000
const NOW = 1_000 * MIN

function tab(accountId: number, patch: Partial<PlanTab> = {}): PlanTab {
  return {
    accountId,
    status: 'running',
    lastUsedAt: NOW,
    loadedAt: NOW - 60 * MIN,
    memoryKB: 100_000,
    alwaysOn: false,
    sleepAfterMs: 20 * MIN,
    closeAfterMs: 60 * MIN,
    ...patch,
  }
}

function plan(tabs: PlanTab[], patch: Partial<PlanInput> = {}) {
  return planLifecycle({
    now: NOW,
    tabs,
    appMemoryKB: 500_000,
    capKB: 1_000_000,
    rotationMs: 5 * MIN,
    queue: new Map(),
    lastRotationAt: 0,
    ...patch,
  })
}

describe('idleLimits', () => {
  it('uses the account override, else the default, and keeps close after sleep', () => {
    expect(idleLimits(undefined, DEFAULT_LIFECYCLE)).toEqual({
      sleepAfterMs: 20 * MIN,
      closeAfterMs: 60 * MIN,
    })
    expect(
      idleLimits({ sleepAfterMinutes: 5, closeAfterMinutes: null }, DEFAULT_LIFECYCLE),
    ).toEqual({ sleepAfterMs: 5 * MIN, closeAfterMs: 60 * MIN })
    expect(
      idleLimits({ sleepAfterMinutes: 90, closeAfterMinutes: null }, DEFAULT_LIFECYCLE),
    ).toEqual({ sleepAfterMs: 90 * MIN, closeAfterMs: 91 * MIN })
  })
})

describe('planLifecycle', () => {
  it('sleeps tabs idle past X and unloads tabs idle past Y', () => {
    const p = plan([
      tab(1, { lastUsedAt: NOW - 10 * MIN }),
      tab(2, { lastUsedAt: NOW - 20 * MIN }),
      tab(3, { lastUsedAt: NOW - 60 * MIN, status: 'sleeping' }),
      tab(4, { lastUsedAt: NOW - 30 * MIN, status: 'sleeping' }),
    ])
    expect(p.sleep).toEqual([2])
    expect(p.unload).toEqual([3])
  })

  it('leaves the viewed tab, always-on tabs and unloaded tabs alone', () => {
    const old = NOW - 1000 * MIN
    const p = plan([
      tab(1, { status: 'active', lastUsedAt: old }),
      tab(2, { alwaysOn: true, lastUsedAt: old }),
      tab(3, { status: 'unloaded', lastUsedAt: old }),
    ])
    expect(p).toMatchObject({ sleep: [], unload: [], reload: [] })
  })

  it('over the RAM cap unloads least recently used plain tabs first', () => {
    const p = plan(
      [
        tab(1, { status: 'active' }),
        tab(2, { lastUsedAt: NOW - 3 * MIN, memoryKB: 300_000 }),
        tab(3, { lastUsedAt: NOW - 5 * MIN, memoryKB: 300_000 }),
        tab(4, { alwaysOn: true, memoryKB: 300_000 }),
        tab(5, { lastUsedAt: NOW - 1 * MIN, memoryKB: 300_000 }),
      ],
      { appMemoryKB: 1_400_000 },
    )
    // 1 400 000 → dưới 900 000 (90% trần): đóng 3 rồi 2.
    expect(p.unload).toEqual([3, 2])
    expect(p.queue.size).toBe(0)
  })

  it('counts idle unloads before applying the cap', () => {
    const p = plan(
      [tab(1, { status: 'active' }), tab(2, { lastUsedAt: NOW - 61 * MIN, memoryKB: 400_000 })],
      { appMemoryKB: 1_200_000 },
    )
    expect(p.unload).toEqual([2])
  })

  it('unloads the longest-running always-on tab into the rotation queue when only those remain', () => {
    const p = plan(
      [
        tab(1, { status: 'active' }),
        tab(2, { alwaysOn: true, loadedAt: NOW - 3 * MIN, memoryKB: 300_000 }),
        tab(3, { alwaysOn: true, loadedAt: NOW - 9 * MIN, memoryKB: 300_000 }),
      ],
      { appMemoryKB: 1_100_000 },
    )
    expect(p.unload).toEqual([3])
    expect([...p.queue]).toEqual([[3, NOW]])
    expect(p.reload).toEqual([])
  })

  it('rotates: reloads the account that waited longest once the interval passed', () => {
    const tabs = [
      tab(1, { status: 'active' }),
      tab(2, { alwaysOn: true, status: 'unloaded' }),
      tab(3, { alwaysOn: true, status: 'unloaded' }),
      tab(4, { alwaysOn: true }),
    ]
    const queue = new Map([
      [2, NOW - 4 * MIN],
      [3, NOW - 8 * MIN],
    ])
    const early = plan(tabs, { appMemoryKB: 950_000, queue, lastRotationAt: NOW - 2 * MIN })
    expect(early.reload).toEqual([])
    const due = plan(tabs, { appMemoryKB: 950_000, queue, lastRotationAt: NOW - 5 * MIN })
    expect(due.reload).toEqual([3])
    expect([...due.queue.keys()]).toEqual([2])
    expect(due.lastRotationAt).toBe(NOW)
  })

  it('reloads waiting accounts right away when RAM is back under 80% of the cap', () => {
    const p = plan([tab(1, { status: 'active' }), tab(2, { alwaysOn: true, status: 'unloaded' })], {
      appMemoryKB: 500_000,
      queue: new Map([[2, NOW - MIN]]),
      lastRotationAt: NOW,
    })
    expect(p.reload).toEqual([2])
    expect(p.queue.size).toBe(0)
  })

  it('drops accounts from the queue once they are closed, reloaded or unpinned', () => {
    const p = plan([tab(1, { status: 'active' }), tab(2), tab(3, { status: 'unloaded' })], {
      appMemoryKB: 950_000,
      queue: new Map([
        [2, NOW],
        [3, NOW],
        [9, NOW],
      ]),
    })
    expect(p.queue.size).toBe(0)
    expect(p.reload).toEqual([])
  })
})

describe('lifecycle settings', () => {
  it('reads defaults, stored values, and repairs bad ones', () => {
    expect(readLifecycleSettings(() => null)).toEqual(DEFAULT_LIFECYCLE)
    const store = new Map<string, string>()
    writeLifecycleSettings((k, v) => store.set(k, v), {
      sleepAfterMinutes: 5,
      closeAfterMinutes: 15,
      ramCapPercent: 40,
      rotationMinutes: 3,
    })
    expect(readLifecycleSettings((k) => store.get(k) ?? null)).toEqual({
      sleepAfterMinutes: 5,
      closeAfterMinutes: 15,
      ramCapPercent: 40,
      rotationMinutes: 3,
    })
    store.set('tabs.closeAfterMinutes', '2')
    store.set('tabs.ramCapPercent', 'abc')
    expect(readLifecycleSettings((k) => store.get(k) ?? null)).toMatchObject({
      closeAfterMinutes: 6,
      ramCapPercent: 50,
    })
  })
})

describe('TabLifecycle', () => {
  const account = (id: number, patch: Partial<Account> = {}) =>
    ({ id, alwaysOn: false, sleepAfterMinutes: null, closeAfterMinutes: null, ...patch }) as Account

  function setup(accounts: Account[], appMemoryKB = 300_000) {
    const tabsApi = {
      usage: vi.fn(() => [
        { accountId: 1, status: 'active' as const, lastUsedAt: NOW, loadedAt: NOW, pid: 10 },
        {
          accountId: 2,
          status: 'running' as const,
          lastUsedAt: NOW - 30 * MIN,
          loadedAt: NOW,
          pid: 20,
        },
      ]),
      touchActive: vi.fn(),
      sleep: vi.fn(),
      unload: vi.fn(),
      reloadInBackground: vi.fn(),
      openInBackground: vi.fn(),
      has: vi.fn((id: number) => id === 1 || id === 2),
    }
    const lifecycle = new TabLifecycle({
      tabs: tabsApi,
      accounts: () => accounts,
      settings: () => DEFAULT_LIFECYCLE,
      memory: () => ({ appMemoryKB, byPid: new Map([[20, 100_000]]) }),
      totalSystemKB: () => 8_000_000,
      now: () => NOW,
      openStaggerMs: 0,
    })
    return { lifecycle, tabsApi }
  }

  it('applies the plan to the tab manager', () => {
    const { lifecycle, tabsApi } = setup([account(1), account(2)])
    lifecycle.tick()
    expect(tabsApi.touchActive).toHaveBeenCalled()
    expect(tabsApi.sleep).toHaveBeenCalledWith(2)
    expect(lifecycle.capKB()).toBe(4_000_000)
    expect(lifecycle.rotating()).toBe(false)
  })

  it('uses per-account idle limits', () => {
    const { lifecycle, tabsApi } = setup([account(1), account(2, { closeAfterMinutes: 25 })])
    lifecycle.tick()
    expect(tabsApi.unload).toHaveBeenCalledWith(2)
  })

  it('opens always-on accounts that have no tab, one after another', async () => {
    vi.useFakeTimers()
    try {
      const { lifecycle, tabsApi } = setup([
        account(1, { alwaysOn: true }),
        account(3, { alwaysOn: true }),
        account(4, { alwaysOn: true }),
        account(5),
      ])
      lifecycle.openAlwaysOn()
      expect(tabsApi.openInBackground.mock.calls).toEqual([[3]])
      await vi.runAllTimersAsync()
      expect(tabsApi.openInBackground.mock.calls).toEqual([[3], [4]])
    } finally {
      vi.useRealTimers()
    }
  })

  it('loads restored tabs after the always-on ones, until the RAM cap', async () => {
    vi.useFakeTimers()
    try {
      const { lifecycle, tabsApi } = setup([account(1), account(2, { alwaysOn: true }), account(3)])
      lifecycle.openAlwaysOn([1, 2])
      await vi.runAllTimersAsync()
      expect(tabsApi.reloadInBackground.mock.calls).toEqual([[2], [1]])
      expect(tabsApi.openInBackground).not.toHaveBeenCalled()

      const full = setup([account(1), account(2, { alwaysOn: true })], 4_000_000)
      full.lifecycle.openAlwaysOn([1, 2])
      await vi.runAllTimersAsync()
      expect(full.tabsApi.reloadInBackground.mock.calls).toEqual([[2]])
    } finally {
      vi.useRealTimers()
    }
  })
})
