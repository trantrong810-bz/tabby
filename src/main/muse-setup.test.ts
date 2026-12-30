import { beforeEach, describe, expect, it, vi } from 'vitest'

const fake = vi.hoisted(() => ({
  windows: [] as { destroyed: boolean; destroy(): void }[],
  reader: null as null | {
    open(id: number): Promise<{ page: unknown; close(): void }>
  },
  watcher: null as null | { accounts(): unknown },
  tick: vi.fn(),
}))
vi.mock('electron', () => ({
  BrowserWindow: class {
    destroyed = false
    webContents = { setWindowOpenHandler: vi.fn(), setAudioMuted: vi.fn(), setFrameRate: vi.fn() }
    constructor() {
      fake.windows.push(this)
    }
    isDestroyed() {
      return this.destroyed
    }
    destroy() {
      this.destroyed = true
    }
  },
}))
vi.mock('./tab-security', () => ({ secureWebContents: vi.fn() }))
vi.mock('./muse-store', () => ({ MuseStore: class {} }))
vi.mock('./muse-reader', () => ({
  MuseReader: class {
    constructor(deps: never) {
      fake.reader = deps
    }
  },
}))
vi.mock('./muse-watcher', () => ({
  MuseWatcher: class {
    tick = fake.tick
    constructor(deps: never) {
      fake.watcher = deps
    }
  },
}))
const { setupMuse } = await import('./muse-setup')

const UID = '11111111-1111-4111-8111-111111111111'
const PARTITION = `persist:acc-${UID}`

function setup() {
  const steps: string[] = []
  const prepare = vi.fn((partition: string) => {
    steps.push(`prepare ${partition}`)
    return Promise.resolve()
  })
  const muse = setupMuse({
    db: {} as never,
    repo: {
      listAccountTypes: () =>
        [
          { id: 1, homeUrl: 'https://muse.ai/' },
          { id: 2, homeUrl: 'https://t.test/' },
        ] as never,
      listAccounts: () =>
        [1, 2, 3, 4].map((id) => ({ id, typeId: id === 4 ? 2 : 1, uid: UID })) as never,
    },
    tabs: () => [
      { id: -5, status: 'active' },
      { id: 2, status: 'unloaded' },
      { id: 3, status: 'sleeping' },
    ],
    browserOf: (id) => (id === 1 ? -5 : id),
    uidOf: () => UID,
    setupPartition: (partition) => steps.push(`setup ${partition}`),
    prepare,
    locked: () => false,
    publish: () => undefined,
  })
  return { muse, prepare, steps }
}

describe('setupMuse', () => {
  beforeEach(() => {
    fake.windows.length = 0
    fake.tick.mockClear()
  })

  it('watches Muse accounts only, by the state of the browser that holds them', () => {
    setup()
    expect(fake.watcher!.accounts()).toEqual([
      { id: 1, state: 'viewing' },
      { id: 2, state: 'closed' },
      { id: 3, state: 'sleeping' },
    ])
  })

  it('sets the session up and applies the proxy before giving the page', async () => {
    const { muse, steps } = setup()
    const opened = await fake.reader!.open(3)
    expect(steps).toEqual([`setup ${PARTITION}`, `prepare ${PARTITION}`])
    expect(fake.windows[0]!.destroyed).toBe(false)
    opened.close()
    expect(fake.windows[0]!.destroyed).toBe(true)
    await fake.reader!.open(3)
    muse.closePages()
    expect(fake.windows[1]!.destroyed).toBe(true)
  })

  it('opens no page when the proxy cannot be applied', async () => {
    const { prepare } = setup()
    prepare.mockRejectedValueOnce(new Error('proxy'))
    await expect(fake.reader!.open(3)).rejects.toThrow('proxy')
    expect(fake.windows[0]!.destroyed).toBe(true)
  })

  it('reads first after 5 seconds, then every 30, until stopped', () => {
    vi.useFakeTimers()
    const { muse } = setup()
    muse.start()
    vi.advanceTimersByTime(5_000)
    expect(fake.tick).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(25_000)
    expect(fake.tick).toHaveBeenCalledTimes(2)
    muse.stop()
    vi.advanceTimersByTime(60_000)
    expect(fake.tick).toHaveBeenCalledTimes(2)
    vi.useRealTimers()
  })
})
