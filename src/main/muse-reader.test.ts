import { describe, expect, it, vi } from 'vitest'
import type { MuseMessage } from './muse-chats'
import type { PageElement } from './page-control'
import {
  BARS_SCRIPT,
  chatIdOf,
  isSignInUrl,
  LOG_SCRIPT,
  MuseReader,
  READ_TIMEOUT_MS,
  todayItems,
  totalSeconds,
  type LogItem,
  type MusePageTarget,
} from './muse-reader'
import type { MuseAsk } from './muse-watcher'

const WEEK = { name: 'Free plan', text: '40% used Weekly limit resets on Dec 31', percent: 40 }
const el = (ref: number, role: string, name: string): PageElement => ({
  ref,
  role,
  name,
  in_view: true,
})
const QUOTA: MuseAsk = { quota: true, chats: null }
const ask = (known: Record<string, MuseMessage[]> = {}, full = false): MuseAsk => ({
  quota: false,
  chats: { known, full },
})

interface Said {
  id: string
  user?: boolean
  text?: string
  videos?: number
  /** Độ dài các video trang ghi; hiện sau `slow` lần đọc kể từ lúc dựng đủ tin. */
  lengths?: string[]
  slow?: number
  /** Trang chỉ ghi chữ cho tới khi cuộn tới. */
  folded?: boolean
}
type Line = string | Said

/**
 * muse.ai giả. `chats[0]` là Main chat. `loaded`: lúc đầu chỉ có ngần này dòng cuối, cuộn lên đầu mới
 * tải thêm. Nút: 1 Settings, 2 mục menu, 3 mở danh sách chat, 100+ các chat.
 */
function setup(opts: {
  chats?: Line[][]
  loaded?: number
  elements?: PageElement[]
  menu?: boolean
  noList?: boolean
  /** Danh sách ghim sẵn, không có nút mở; hiện các chat sau ngần này lần hỏi. */
  docked?: number
  /** Danh sách mở ra chỉ có nút New side chat. */
  noSideChats?: boolean
  brokenRow?: number
  url?: string
  load?: (url: string) => Promise<void>
}) {
  const clock = { t: 0 }
  const chats = opts.chats ?? [[]]
  const clicked: string[] = []
  let at = 0
  let list = opts.docked !== undefined
  let asked = 0
  let settings: 'closed' | 'menu' | 'open' = 'closed'
  const size = chats.map(() => opts.loaded ?? 1000)
  const open = new Set<string>()
  const looks = new Map<string, number>()
  const lines = (): Line[] => chats[at]!.slice(-size[at]!)
  const page = {
    loadURL: vi.fn(opts.load ?? (() => Promise.resolve())),
    isDestroyed: () => false,
    isLoading: () => false,
    getURL: () => opts.url ?? (at === 0 ? 'https://muse.ai/' : `https://muse.ai/thread/c${at}`),
    getTitle: () => 'Muse',
    executeJavaScriptInIsolatedWorld: (_world: number, [script]: { code: string }[]) => {
      const code = script!.code
      if (code === BARS_SCRIPT) return Promise.resolve(settings === 'open' ? [WEEK] : [])
      if (code === LOG_SCRIPT)
        return Promise.resolve(
          lines().map((line): LogItem => {
            if (typeof line === 'string') return { mark: line }
            const folded = line.folded === true && !open.has(line.id)
            const looked = looks.get(line.id) ?? 0
            if (!folded) looks.set(line.id, looked + 1)
            return {
              id: line.id,
              user: line.user === true,
              text: line.text ?? '',
              videos: folded ? 0 : (line.videos ?? 0),
              lengths: folded || looked < (line.slow ?? 0) ? [] : (line.lengths ?? []),
              folded,
            }
          }),
        )
      const scroll = /log\.children\[(\d+)\]/.exec(code)
      if (scroll) {
        const line = lines()[Number(scroll[1])]
        if (scroll[1] === '0') size[at]! += 3
        if (line && typeof line !== 'string') open.add(line.id)
        return Promise.resolve(true)
      }
      if (code.includes('__tabbyRefs = ')) {
        const elements = code.includes('data-testid')
          ? list && !opts.noSideChats && asked++ >= (opts.docked ?? 0)
            ? chats.map((_c, i) => el(100 + i, 'button', i === 0 ? 'Main chat' : `Chat ${i}`))
            : []
          : (opts.elements ?? [
              el(1, 'button', 'Settings'),
              ...(settings === 'menu' ? [el(2, 'menuitem', 'Settings Ctrl+,')] : []),
              ...(list && opts.noSideChats ? [el(4, 'button', 'New side chat')] : []),
              ...(opts.noList || opts.docked !== undefined
                ? []
                : [el(3, 'button', 'Chats Open chat and side chats')]),
            ])
        return Promise.resolve({ url: '', title: '', total: elements.length, elements })
      }
      const ref = Number(
        /__tabbyRefs[^;]*?\[(\d+)\]/.exec(code)?.[1] ?? /\b(\d+)\b/.exec(code)?.[1],
      )
      clicked.push(String(ref))
      return Promise.resolve({ x: 5, y: 5, covered: false, coveredBy: '' })
    },
    debugger: {
      isAttached: () => false,
      attach: () => undefined,
      detach: () => undefined,
      sendCommand: (_method: string, params?: { type?: string }) => {
        if (params?.type !== 'mouseReleased') return Promise.resolve({})
        const ref = Number(clicked.at(-1))
        if (ref === 1) settings = opts.menu ? 'menu' : 'open'
        if (ref === 2) settings = 'open'
        if (ref === 3) list = true
        if (ref >= 100 && ref - 100 !== opts.brokenRow) {
          at = ref - 100
          list = opts.docked !== undefined
        }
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
  return { reader, close, clicked, page }
}

const you = (id: string, text: string): Said => ({ id, user: true, text })
const clip = (id: string, folded = false): Said => ({ id, videos: 1, folded, text: 'Video mèo' })
const got = (id: string, kind: MuseMessage['kind'], videos = 0): MuseMessage => ({
  id,
  kind,
  videos,
})

describe('MuseReader: page and limits', () => {
  it('reads only the limits when only they are asked for', async () => {
    const s = setup({ menu: true })
    expect(await s.reader.read(3, QUOTA)).toEqual({ bars: [WEEK], chats: null })
    expect(s.clicked).toEqual(['1', '2'])
    expect(s.close).toHaveBeenCalledTimes(1)
  })

  it('accepts a Settings button that opens the dialog directly', async () => {
    expect(await setup({}).reader.read(3, QUOTA)).toMatchObject({ bars: [WEEK] })
  })

  it('reads both parts in one visit', async () => {
    const s = setup({ chats: [['5:18 PM', clip('a')]] })
    expect(await s.reader.read(3, { ...ask(), quota: true })).toEqual({
      bars: [WEEK],
      chats: { chats: [{ id: 'main', messages: [got('a', 'video', 1)] }], incomplete: false },
    })
  })

  it('reports a signed-out account and clicks nothing', async () => {
    const s = setup({ elements: [el(0, 'button', 'Log in')] })
    expect(await s.reader.read(3, QUOTA)).toEqual({ error: 'signedOut' })
    const moved = setup({ elements: [], url: 'https://auth.example.com/x' })
    expect(await moved.reader.read(3, ask())).toEqual({ error: 'signedOut' })
    expect([...s.clicked, ...moved.clicked]).toEqual([])
  })

  it('says unreadable for an unknown page, and always closes it', async () => {
    const s = setup({ elements: [el(0, 'button', 'Create')] })
    expect(await s.reader.read(3, QUOTA)).toEqual({ error: 'unreadable' })
    expect(s.close).toHaveBeenCalled()
  })

  it('says offline when the page or the proxy cannot be reached, but follows redirects', async () => {
    const fail = (code: string) => () => Promise.reject(Object.assign(new Error(code), { code }))
    const s = setup({ load: fail('ERR_PROXY_CONNECTION_FAILED') })
    expect(await s.reader.read(3, QUOTA)).toEqual({ error: 'offline' })
    expect(await setup({ load: fail('ERR_ABORTED') }).reader.read(3, QUOTA)).toMatchObject({
      bars: [WEEK],
    })
    const noProxy = new MuseReader({ open: () => Promise.reject(new Error('proxy')) })
    expect(await noProxy.read(3, QUOTA)).toEqual({ error: 'offline' })
  })

  it('gives up on a page that never finishes loading', async () => {
    vi.useFakeTimers()
    try {
      const s = setup({ load: () => new Promise(() => undefined) })
      const result = s.reader.read(3, QUOTA)
      await vi.advanceTimersByTimeAsync(READ_TIMEOUT_MS)
      expect(await result).toEqual({ error: 'unreadable' })
      expect(s.close).toHaveBeenCalled()
    } finally {
      vi.useRealTimers()
    }
  })

  it('knows sign-in pages and side chats', () => {
    expect(isSignInUrl('https://muse.ai/login?next=/')).toBe(true)
    expect(isSignInUrl('https://muse.ai/library')).toBe(false)
    expect(chatIdOf('https://muse.ai/thread/fc7c-40')).toBe('fc7c-40')
    expect(chatIdOf('https://muse.ai/')).toBeNull()
    expect(chatIdOf('https://evil.example/thread/x')).toBeNull()
  })
})

describe('MuseReader: chats', () => {
  const read = async (s: ReturnType<typeof setup>, a = ask()) => {
    const r = await s.reader.read(3, a)
    if ('error' in r) throw new Error(r.error)
    return r.chats
  }
  const OLD: Line[] = ['Dec 24, 8:12 PM', you('o1', 'tạo video cũ'), clip('o2')]

  it('takes the messages of today only, without their text', async () => {
    const s = setup({
      chats: [
        [
          ...OLD,
          '1:12 PM',
          { id: 'a', text: 'Mẹo 4' },
          '5:18 PM',
          you('b', 'tạo video 1 giây'),
          clip('c'),
        ],
      ],
    })
    const r = await read(s)
    expect(r).toEqual({
      chats: [{ id: 'main', messages: [got('a', 'reply'), got('b', 'ask'), got('c', 'video', 1)] }],
      incomplete: false,
    })
    expect(JSON.stringify(r)).not.toContain('tạo')
  })

  it('scrolls to folded messages it does not know yet, to see whether they hold a video', async () => {
    const s = setup({ chats: [[...OLD, '9:00 AM', clip('a', true), clip('b', true)]] })
    expect((await read(s))?.chats[0]!.messages).toEqual([
      got('a', 'video', 1),
      got('b', 'video', 1),
    ])
    const known = setup({ chats: [[...OLD, '9:00 AM', clip('a', true), clip('b')]] })
    const stored = { main: [got('a', 'video', 1)] }
    expect((await read(known, ask(stored)))?.chats[0]!.messages).toHaveLength(2)
  })

  const long = (id: string, lengths: string[], more: Partial<Said> = {}): Said => ({
    ...clip(id),
    videos: lengths.length,
    lengths,
    ...more,
  })
  const lengthsOf = async (lines: Line[], stored: MuseMessage[] = []) => {
    const s = setup({ chats: [[...OLD, '9:00 AM', ...lines]], noSideChats: true })
    const r = await read(s, ask({ main: stored }))
    return r?.chats[0]!.messages.map((m) => m.seconds)
  }

  it('reads how long the videos are, waiting for a page that writes it late', async () => {
    expect(
      await lengthsOf([
        you('q', 'tạo video'),
        long('a', ['0:03', '1:02']),
        long('b', ['0:05'], { folded: true, slow: 4 }),
      ]),
    ).toEqual([undefined, 65, 5])
  })

  it('does not wait forever for a length, and never guesses half of it', async () => {
    expect(await lengthsOf([clip('a'), long('b', ['0:03'], { videos: 2 })])).toEqual([
      undefined,
      undefined,
    ])
  })

  it('goes back to a known video for a missing length, and keeps a known one', async () => {
    const a = long('a', ['0:03'], { folded: true })
    expect(await lengthsOf([a], [got('a', 'video', 1)])).toEqual([3])
    expect(await lengthsOf([clip('a')], [{ ...got('a', 'video', 1), seconds: 3 }])).toEqual([3])
    // Tin vừa có thêm video: đợi độ dài mới, không giữ số cũ.
    expect(
      await lengthsOf(
        [long('a', ['0:03', '0:04'], { slow: 3 })],
        [{ ...got('a', 'video', 1), seconds: 3 }],
      ),
    ).toEqual([7])
  })

  it('climbs until it meets another day, or a message it already knows', async () => {
    const many = Array.from({ length: 12 }, (_, i) => clip(`v${i}`))
    const s = setup({ chats: [[...OLD, '9:00 AM', ...many]], loaded: 4 })
    expect((await read(s))?.chats[0]!.messages).toHaveLength(12)
    const again = setup({ chats: [[...OLD, '9:00 AM', ...many]], loaded: 4 })
    const stored = { main: many.slice(0, 10).map((m) => got(m.id, 'video', 1)) }
    expect((await read(again, ask(stored)))?.chats[0]!.messages.map((m) => m.id)).toEqual([
      'v8',
      'v9',
      'v10',
      'v11',
    ])
  })

  it('a chat that began today is read to its start; an empty chat has no messages', async () => {
    const s = setup({ chats: [['9:00 AM', you('a', 'chào')]] })
    expect((await read(s))?.chats[0]!.messages).toEqual([got('a', 'say')])
    expect(await read(setup({ chats: [[]] }))).toEqual({
      chats: [{ id: 'main', messages: [] }],
      incomplete: false,
    })
  })

  const today = (id: string): Line[] => ['9:00 AM', clip(id)]
  const old = (id: string): Line[] => ['Dec 23, 9:00 AM', clip(id)]

  it('reads side chats from the top and stops after two without news', async () => {
    const s = setup({ chats: [today('m'), today('a'), old('b'), old('c'), today('d')] })
    const r = await read(s)
    expect(r?.chats.map((c) => [c.id, c.messages.length])).toEqual([
      ['main', 1],
      ['c1', 1],
      ['c2', 0],
      ['c3', 0],
    ])
    expect(r?.incomplete).toBe(false)
  })

  it('waits for a docked list that is still loading, without any button to open it', async () => {
    const s = setup({ chats: [today('m'), today('a')], docked: 15 })
    expect(await read(s)).toMatchObject({
      incomplete: false,
      chats: [{ id: 'main' }, { id: 'c1' }],
    })
    expect(s.clicked).toEqual(['101'])
  })

  it('an account without side chats is read completely', async () => {
    for (const docked of [undefined, 0]) {
      const s = setup({ chats: [today('m')], noSideChats: true, docked })
      expect(await read(s)).toMatchObject({ incomplete: false, chats: [{ id: 'main' }] })
      expect(s.clicked).toEqual(docked === undefined ? ['3'] : [])
    }
    const lone = setup({ chats: [today('m')], docked: 2 })
    expect(await read(lone)).toMatchObject({ incomplete: false, chats: [{ id: 'main' }] })
  })

  it('messages it already knows are no news, except when reading thoroughly', async () => {
    const list = () => [today('m'), today('a'), today('b'), today('c')]
    const known = { c1: [got('a', 'video', 1)], c2: [got('b', 'video', 1)] }
    expect((await read(setup({ chats: list() }), ask(known)))?.chats).toHaveLength(3)
    expect((await read(setup({ chats: list() }), ask(known, true)))?.chats).toHaveLength(4)
    const quiet = setup({ chats: [today('m'), old('a'), old('b'), old('c'), today('d')] })
    expect((await read(quiet, ask({}, true)))?.chats).toHaveLength(4)
  })

  it('keeps what it read when the list or a chat cannot be opened, and clicks no further', async () => {
    const noList = await read(setup({ chats: [today('m'), today('a')], noList: true }))
    expect(noList).toMatchObject({ incomplete: true, chats: [{ id: 'main' }] })
    const s = setup({ chats: [today('m'), today('a'), today('b')], brokenRow: 1 })
    expect(await read(s)).toMatchObject({ incomplete: true, chats: [{ id: 'main' }] })
    expect(s.clicked).toEqual(['3', '101'])
  })
})

describe('totalSeconds', () => {
  it.each<[string[], number, number | null]>([
    [['0:03'], 1, 3],
    [['0:03', '12:05'], 2, 728],
    [['1:02:05'], 1, 3725],
    [['0:03'], 2, null],
    [[], 1, null],
    [['3 s'], 1, null],
  ])('%j for %i videos: %s', (lengths, videos, seconds) =>
    expect(totalSeconds(lengths, videos)).toBe(seconds),
  )
})

describe('todayItems', () => {
  const m = (id: string): LogItem => ({ id, user: false, text: '', videos: 0, folded: false })
  const none = new Set<string>()
  it('starts after the last mark of another day', () => {
    expect(
      todayItems([{ mark: 'Dec 24, 8:12 PM' }, m('a'), { mark: '1:12 PM' }, m('b')], none),
    ).toEqual({ from: 2, complete: true })
    expect(todayItems([{ mark: 'Dec 24, 8:12 PM' }, m('a')], none)).toEqual({
      from: 2,
      complete: true,
    })
  })
  it('knows the marks of a page in Vietnamese, with the time first', () => {
    const items = [{ mark: '17:31 25 thg 12' }, m('a'), { mark: '08:02' }, m('b')]
    expect(todayItems(items, none)).toEqual({ from: 2, complete: true })
  })
  it('ignores lines that are neither a time nor a message', () => {
    const items = [
      { mark: 'Dec 24, 8:12 PM' },
      { mark: '1:12 PM' },
      m('b'),
      { mark: 'Muse is typing' },
    ]
    expect(todayItems(items, none).from).toBe(1)
  })
  it('does not trust messages above the first mark unless they are known', () => {
    expect(todayItems([m('a'), { mark: '1:12 PM' }, m('b')], none)).toEqual({
      from: 1,
      complete: false,
    })
    expect(todayItems([m('a'), { mark: '1:12 PM' }, m('b')], new Set(['a']))).toEqual({
      from: 0,
      complete: true,
    })
  })
})
