import { beforeEach, describe, expect, it, vi } from 'vitest'

const fake = vi.hoisted(() => ({
  sessions: new Map<string, { changed: () => void; flush: ReturnType<typeof vi.fn> }>(),
  setupSession: vi.fn(),
}))
vi.mock('electron', () => {
  const made = new Map<string, unknown>()
  return {
    session: {
      fromPartition: (partition: string) => {
        if (!made.has(partition)) {
          const flush = vi.fn(() => Promise.resolve())
          made.set(partition, {
            cookies: {
              on: (_: string, changed: () => void) => {
                if (fake.sessions.has(partition)) throw new Error('watched twice')
                fake.sessions.set(partition, { changed, flush })
              },
              flushStore: flush,
              get: () => Promise.resolve([]),
            },
          })
        }
        return made.get(partition)
      },
    },
  }
})
vi.mock('./partitions', async (original) => ({
  ...(await original<object>()),
  setupAccountSession: fake.setupSession,
}))
const { createBrowserSessions } = await import('./browser-sessions')

let n = 0
function create(browser: { id: number } | null) {
  const partition = `persist:acc-00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`
  const deps = {
    appName: 'Tabby',
    browsers: () => ({
      ofPartition: () => browser,
      resolve: () => ({
        uid: partition.slice('persist:acc-'.length),
        homeUrl: 'https://t.test/',
      }),
    }),
    canGoFullScreen: () => true,
    attachDownloads: vi.fn(),
    syncBlanks: vi.fn(),
    signInsChanged: vi.fn(),
    publishCount: vi.fn(),
  }
  return { partition, deps, sessions: createBrowserSessions(deps) }
}

describe('createBrowserSessions', () => {
  beforeEach(() => void vi.useFakeTimers())

  it('sets a session up once per page but watches its cookies only once', () => {
    const { sessions, partition, deps } = create({ id: 3 })
    sessions.setup(partition)
    sessions.setup(partition)
    expect(fake.setupSession).toHaveBeenCalledTimes(2)
    expect(deps.attachDownloads).toHaveBeenCalledTimes(2)
    const [ses] = deps.attachDownloads.mock.calls[0] as [never]
    expect(sessions.partitionOf(ses)).toBe(partition)
    expect(sessions.partitionOf({} as never)).toBeUndefined()
    sessions.stop()
  })

  it('writes changed cookies to disk, then reports the account', async () => {
    const { sessions, partition, deps } = create({ id: 3 })
    sessions.setup(partition)
    fake.sessions.get(partition)!.changed()
    await vi.advanceTimersByTimeAsync(10_000)
    expect(fake.sessions.get(partition)!.flush).toHaveBeenCalled()
    expect(deps.syncBlanks).toHaveBeenCalledWith(3)
    expect(deps.signInsChanged).toHaveBeenCalledWith(3)
    expect(deps.publishCount).toHaveBeenCalledWith(3, 0)
    sessions.stop()
  })

  it('only syncs a "Trống" browser, and nothing for an unknown session', async () => {
    for (const browser of [{ id: -2 }, null]) {
      const { sessions, partition, deps } = create(browser)
      sessions.setup(partition)
      fake.sessions.get(partition)!.changed()
      await vi.advanceTimersByTimeAsync(10_000)
      expect(deps.syncBlanks.mock.calls).toEqual(browser ? [[-2]] : [])
      expect(deps.signInsChanged).not.toHaveBeenCalled()
      expect(deps.publishCount).not.toHaveBeenCalled()
      sessions.stop()
    }
  })
})
