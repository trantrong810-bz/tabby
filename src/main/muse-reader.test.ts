import { describe, expect, it, vi } from 'vitest'
import type { PageElement } from './page-control'
import {
  BARS_SCRIPT,
  isSignInUrl,
  MUSE_LIBRARY,
  MuseReader,
  READ_TIMEOUT_MS,
  VIDEOS_SCRIPT,
  type MusePageTarget,
} from './muse-reader'

const WEEK = { name: 'Free plan', text: '40% used Weekly limit resets on Dec 31', percent: 40 }
const EXTRA = { name: 'Additional tokens', text: '2% used (1.9B tokens left)', percent: 2 }

const el = (ref: number, role: string, name: string): PageElement => ({
  ref,
  role,
  name,
  in_view: true,
})

/** Trang giả: `clicks` lần bấm thì ra màn kế trong `screens`. */
function setup(opts: {
  screens: { elements: PageElement[]; bars?: unknown[] }[]
  /** Ô video đã có trong lưới Library. */
  tiles?: boolean
  videos?: { videos: string[]; empty: boolean }[]
  url?: string
  load?: (url: string) => Promise<void>
}) {
  const clock = { t: 0 }
  const clicked: string[] = []
  let at = 0
  let videoReads = 0
  const screen = () => opts.screens[Math.min(at, opts.screens.length - 1)]!
  const loadURL = vi.fn(opts.load ?? (() => Promise.resolve()))
  const page = {
    loadURL,
    isDestroyed: () => false,
    isLoading: () => false,
    getURL: () => opts.url ?? 'https://muse.ai/',
    getTitle: () => 'Muse',
    executeJavaScriptInIsolatedWorld: (_world: number, [script]: { code: string }[]) => {
      const code = script!.code
      if (code === BARS_SCRIPT) return Promise.resolve(screen().bars ?? [])
      if (code === VIDEOS_SCRIPT) {
        const list = opts.videos ?? [{ videos: [], empty: false }]
        return Promise.resolve(list[Math.min(videoReads++, list.length - 1)])
      }
      if (code.includes('__tabbyRefs = ')) {
        const inLibrary = code.includes('data-testid')
        const elements = inLibrary ? (opts.tiles ? [TILE] : []) : screen().elements
        return Promise.resolve({ url: '', title: '', total: elements.length, elements })
      }
      const ref = Number(
        /__tabbyRefs[^;]*?\[(\d+)\]/.exec(code)?.[1] ?? /\b(\d+)\b/.exec(code)?.[1],
      )
      clicked.push(
        ref === TILE.ref ? 'tile' : (screen().elements.find((e) => e.ref === ref)?.name ?? '?'),
      )
      return Promise.resolve({ x: 5, y: 5, covered: false, coveredBy: '' })
    },
    debugger: {
      isAttached: () => false,
      attach: () => undefined,
      detach: () => undefined,
      sendCommand: (_method: string, params?: { type?: string }) => {
        if (params?.type === 'mouseReleased') at += 1
        return Promise.resolve({})
      },
      on: () => undefined,
      off: () => undefined,
      removeListener: () => undefined,
    },
  } as unknown as MusePageTarget
  const close = vi.fn()
  const reader = new MuseReader({
    open: () => Promise.resolve({ page, close }),
    now: () => clock.t,
    sleep: (ms) => {
      clock.t += ms
      return Promise.resolve()
    },
  })
  return { reader, close, clicked, loadURL }
}

const HOME = { elements: [el(0, 'button', 'Create'), el(1, 'button', 'Settings')] }
const MENU = {
  elements: [...HOME.elements, el(2, 'menuitem', 'Settings Ctrl+,'), el(3, 'menuitem', 'Log out')],
}
const TILE = el(7, 'button', '')
const DIALOG = { elements: [el(4, 'button', 'Buy tokens')], bars: [WEEK, EXTRA] }

describe('MuseReader', () => {
  it('reads the bars in Settings, then the file names once they stop changing', async () => {
    const s = setup({
      screens: [HOME, MENU, DIALOG],
      tiles: true,
      videos: [
        { videos: [], empty: false },
        { videos: ['b.mp4'], empty: false },
        { videos: ['c.mp4', 'b.mp4'], empty: false },
      ],
    })
    expect(await s.reader.read(3)).toEqual({ bars: [WEEK, EXTRA], videos: ['c.mp4', 'b.mp4'] })
    expect(s.clicked).toEqual(['Settings', 'Settings Ctrl+,', 'tile'])
    expect(s.loadURL.mock.calls.map((c) => c[0])).toEqual(['https://muse.ai/', MUSE_LIBRARY])
    expect(s.close).toHaveBeenCalledTimes(1)
  })

  it('accepts a Settings button that opens the dialog directly', async () => {
    const s = setup({ screens: [HOME, DIALOG], videos: [{ videos: [], empty: true }] })
    expect(await s.reader.read(3)).toEqual({ bars: [WEEK, EXTRA], videos: [] })
    expect(s.clicked).toEqual(['Settings'])
  })

  it('keeps the quota when the library is not recognised', async () => {
    const s = setup({ screens: [HOME, DIALOG] })
    expect(await s.reader.read(3)).toEqual({ bars: [WEEK, EXTRA], videos: null })
  })

  it('reports a signed-out account and clicks nothing', async () => {
    const s = setup({ screens: [{ elements: [el(0, 'button', 'Log in')] }] })
    expect(await s.reader.read(3)).toEqual({ error: 'signedOut' })
    const moved = setup({ screens: [{ elements: [] }], url: 'https://auth.example.com/x' })
    expect(await moved.reader.read(3)).toEqual({ error: 'signedOut' })
    expect([...s.clicked, ...moved.clicked]).toEqual([])
  })

  it('says unreadable for an unknown page, and always closes it', async () => {
    const s = setup({ screens: [{ elements: [el(0, 'button', 'Create')] }] })
    expect(await s.reader.read(3)).toEqual({ error: 'unreadable' })
    const noBars = setup({ screens: [HOME, MENU, { elements: [] }] })
    expect(await noBars.reader.read(3)).toEqual({ error: 'unreadable' })
    expect(s.close).toHaveBeenCalled()
    expect(noBars.close).toHaveBeenCalled()
  })

  it('says offline when the page or the proxy cannot be reached, but follows redirects', async () => {
    const fail = (code: string) => () => Promise.reject(Object.assign(new Error(code), { code }))
    const s = setup({ screens: [HOME], load: fail('ERR_PROXY_CONNECTION_FAILED') })
    expect(await s.reader.read(3)).toEqual({ error: 'offline' })
    const redirect = setup({ screens: [HOME, DIALOG], load: fail('ERR_ABORTED') })
    expect(await redirect.reader.read(3)).toMatchObject({ bars: [WEEK, EXTRA] })
    const noProxy = new MuseReader({ open: () => Promise.reject(new Error('proxy')) })
    expect(await noProxy.read(3)).toEqual({ error: 'offline' })
  })

  it('gives up on a page that never finishes loading', async () => {
    vi.useFakeTimers()
    try {
      const s = setup({ screens: [HOME], load: () => new Promise(() => undefined) })
      const result = s.reader.read(3)
      await vi.advanceTimersByTimeAsync(READ_TIMEOUT_MS)
      expect(await result).toEqual({ error: 'unreadable' })
      expect(s.close).toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('knows sign-in pages', () => {
    expect(isSignInUrl('https://muse.ai/login?next=/')).toBe(true)
    expect(isSignInUrl('https://muse.ai/library')).toBe(false)
  })
})
