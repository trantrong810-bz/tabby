import { describe, expect, it } from 'vitest'
import { LockSnapshotStore, type LockSnapshotSource } from './lock-snapshot'

const shell = 'data:image/jpeg;base64,U0hFTEw='
const page = 'data:image/jpeg;base64,UEFHRQ=='
const bounds = { x: 264, y: 44, width: 1016, height: 816 }

function source(patch: Partial<LockSnapshotSource> = {}): LockSnapshotSource {
  return {
    captureShell: () => Promise.resolve(shell),
    capturePage: () => Promise.resolve({ dataUrl: page, bounds }),
    ...patch,
  }
}

describe('LockSnapshotStore', () => {
  it('keeps the shell and the visible page with its bounds', async () => {
    const store = new LockSnapshotStore(source())
    expect(store.get()).toBeNull()
    await store.capture()
    expect(store.get()).toEqual({ shell, page, pageBounds: bounds })
  })

  it('keeps the shell alone when no page is showing', async () => {
    const store = new LockSnapshotStore(source({ capturePage: () => Promise.resolve(null) }))
    await store.capture()
    expect(store.get()).toEqual({ shell, page: null, pageBounds: null })
  })

  it('keeps nothing when the shell cannot be captured (window hidden or minimized)', async () => {
    const store = new LockSnapshotStore(source({ captureShell: () => Promise.resolve(null) }))
    await store.capture()
    expect(store.get()).toBeNull()
  })

  it('never throws and keeps nothing when capturing fails', async () => {
    const store = new LockSnapshotStore(
      source({ capturePage: () => Promise.reject(new Error('gone')) }),
    )
    await expect(store.capture()).resolves.toBeUndefined()
    expect(store.get()).toBeNull()
  })

  it('gives up after the timeout so locking is never held up', async () => {
    const store = new LockSnapshotStore(
      source({ captureShell: () => new Promise<string | null>(() => undefined) }),
      20,
    )
    const started = Date.now()
    await store.capture()
    expect(Date.now() - started).toBeLessThan(1000)
    expect(store.get()).toBeNull()
  })

  it('clear() drops the image, also when a capture is still running (unlocked meanwhile)', async () => {
    let release: (v: string | null) => void = () => undefined
    const store = new LockSnapshotStore(
      source({ captureShell: () => new Promise<string | null>((r) => (release = r)) }),
      1000,
    )
    const running = store.capture()
    store.clear()
    release(shell)
    await running
    expect(store.get()).toBeNull()
  })

  it('a new capture replaces the old image', async () => {
    let n = 0
    const store = new LockSnapshotStore(
      source({ captureShell: () => Promise.resolve(`data:image/jpeg;base64,${++n}`) }),
    )
    await store.capture()
    await store.capture()
    expect(store.get()?.shell).toBe('data:image/jpeg;base64,2')
  })
})
