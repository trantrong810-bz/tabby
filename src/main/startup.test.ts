import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PageState, TabsSnapshot, TabState } from '../shared/types'
import { SAVE_DELAY_MS, Startup, type StartupTabs } from './startup'

type Page = Omit<PageState, 'loading'>
const page = (id: number, url = `https://a.test/${id}`, home = true): Page => ({
  id,
  home,
  url,
  title: `t${id}`,
})
const tab = (id: number, slot: number, pages: Page[], activePageId = pages[0]!.id): TabState =>
  ({ id, slot, pages, activePageId, status: 'unloaded' }) as unknown as TabState

/** TabManager giả: chỉ nhớ những gì được dựng lại. */
function fakeTabs() {
  const tabs: TabState[] = []
  let activeId: number | null = null
  const api = {
    restore: vi.fn((id: number, pages: Page[], activePageId: number, slot?: number) => {
      if (pages.length > 0) tabs.push(tab(id, slot ?? tabs.length + 1, pages, activePageId))
    }),
    prepare: vi.fn<(id: number, slot?: number) => void>(
      (id) => void tabs.push(tab(id, tabs.length + 1, [page(100 + id)])),
    ),
    activate: vi.fn((id: number) => {
      activeId = id
      tabs.find((t) => t.id === id)!.status = 'active'
    }),
    has: (id: number) => tabs.some((t) => t.id === id),
    snapshot: (): TabsSnapshot => ({ tabs: [...tabs], activeId, pageOrder: [] }),
    arrange: vi.fn(),
    renameBrowser: vi.fn(),
  } satisfies StartupTabs
  return api
}

function setup(saved: Record<string, unknown> = {}, gone: number[] = []) {
  const store = new Map(
    Object.entries(saved).map(([k, v]) => [k, typeof v === 'string' ? v : JSON.stringify(v)]),
  )
  const deps = {
    read: (key: string) => store.get(key) ?? null,
    write: vi.fn((key: string, value: string) => void store.set(key, value)),
    accountExists: (id: number) => !gone.includes(id),
  }
  return { startup: new Startup(deps), tabs: fakeTabs(), deps, store }
}

const session = {
  browsers: [
    { id: 7, slot: 2, pages: [page(3), page(4, 'https://a.test/4', false)], activePageId: 4 },
    { id: -1, slot: 3, pages: [page(5)], activePageId: 5 },
    { id: 9, slot: 1, pages: [page(6)], activePageId: 6 },
  ],
  activeId: 7,
  pageOrder: [6, 4, 3, 5],
}
const blanks = [
  { id: -1, pages: [page(5, 'https://blank.test/')], activePageId: 5 },
  { id: -2, pages: [page(8)], activePageId: 8 },
]

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

describe('Startup choice', () => {
  it('continues where the user left off unless told otherwise', () => {
    const { startup } = setup()
    expect(startup.choice()).toEqual({ startupMode: 'continue', startupAccounts: [] })
    startup.setChoice({ startupMode: 'accounts' })
    startup.setChoice({ startupAccounts: [4, 2] })
    expect(startup.choice()).toEqual({ startupMode: 'accounts', startupAccounts: [4, 2] })
  })

  it('ignores broken values and deleted accounts', () => {
    const bad = setup({ 'startup.mode': 'x', 'startup.accounts': '{' })
    expect(bad.startup.choice()).toEqual({ startupMode: 'continue', startupAccounts: [] })
    const { startup } = setup({ 'startup.accounts': [1, 'a', 2] }, [1])
    expect(startup.choice().startupAccounts).toEqual([2])
  })
})

describe('Startup.start', () => {
  it('continue: brings back every browser with its number, tabs and the one being viewed', () => {
    const { startup, tabs } = setup({ 'startup.session': session })
    // 7 đang xem nên đã tải; 9 còn phải tải ở nền.
    expect(startup.start(tabs, blanks)).toEqual([9])
    expect(tabs.restore.mock.calls).toEqual([
      [7, session.browsers[0]!.pages, 4, 2],
      [-1, blanks[0]!.pages, 5, 3],
      [9, session.browsers[2]!.pages, 6, 1],
      [-2, blanks[1]!.pages, 8],
    ])
    expect(tabs.arrange).toHaveBeenCalledWith([6, 4, 3, 5])
    expect(tabs.activate.mock.calls).toEqual([[7]])
  })

  it('welcome: only the blank browsers, nothing being viewed', () => {
    const { startup, tabs } = setup({ 'startup.mode': 'welcome', 'startup.session': session })
    expect(startup.start(tabs, blanks)).toEqual([])
    expect(tabs.snapshot().tabs.map((t) => t.id)).toEqual([-1, -2])
    expect(tabs.activate).not.toHaveBeenCalled()
  })

  it('accounts: the chosen ones in order, viewing the first', () => {
    const choice = { 'startup.mode': 'accounts', 'startup.accounts': [4, 2, 6] }
    const { startup, tabs } = setup({ ...choice, 'startup.session': session }, [4])
    expect(startup.start(tabs, [])).toEqual([6])
    expect(tabs.prepare.mock.calls).toEqual([[2], [6]])
    expect(tabs.activate.mock.calls).toEqual([[2]])
  })

  it('runs once: unlocking again must not bring closed browsers back', () => {
    const { startup, tabs } = setup({ 'startup.session': session })
    startup.start(tabs, [])
    const again = fakeTabs()
    expect(startup.start(again, blanks)).toEqual([])
    expect(again.restore).not.toHaveBeenCalled()
  })

  it('brings names back with their browsers', () => {
    const [a, b, c] = session.browsers
    const named = {
      ...session,
      browsers: [
        { ...a, name: 'Bán hàng' },
        { ...b, name: 'Nháp' },
        { ...c, name: 5 },
      ],
    }
    const first = setup({ 'startup.session': named })
    first.startup.start(first.tabs, blanks)
    expect(first.tabs.renameBrowser.mock.calls).toEqual([
      [7, 'Bán hàng'],
      [-1, 'Nháp'],
    ])
    // Tài khoản chọn sẵn mở ở trình duyệt mới; "Trống" vẫn là trình duyệt cũ.
    const other = setup({
      'startup.session': named,
      'startup.mode': 'accounts',
      'startup.accounts': [7],
    })
    other.startup.start(other.tabs, blanks)
    expect(other.tabs.renameBrowser.mock.calls).toEqual([[-1, 'Nháp']])
  })

  it('survives a broken session and a page that cannot be shown', () => {
    for (const bad of ['{', '[]', '{"browsers":[null,{"id":1}]}', 'null'])
      expect(setup({ 'startup.session': bad }).startup.start(fakeTabs(), [])).toEqual([])
    const odd = { id: 7, slot: 1, pages: [page(3, 'file:///c:/x')], activePageId: 3 }
    const { startup, tabs } = setup({ 'startup.session': { browsers: [odd], activeId: 7 } })
    tabs.activate.mockImplementation(() => {
      throw new Error('x')
    })
    expect(startup.start(tabs, [])).toEqual([7])
    expect(tabs.prepare.mock.calls).toEqual([[7, 1]])
  })
})

describe('Startup.remember', () => {
  const snapshot: TabsSnapshot = {
    tabs: [tab(7, 2, [page(3)])],
    activeId: 7,
    pageOrder: [3],
  }

  it('keeps the last session until the app is unlocked', () => {
    const { startup, store } = setup({ 'startup.session': session })
    startup.remember({ tabs: [], activeId: null, pageOrder: [] })
    startup.flush()
    expect(JSON.parse(store.get('startup.session')!)).toEqual(session)
  })

  it('writes once for many changes, at once when quitting, and not when nothing changed', () => {
    const { startup, tabs, deps, store } = setup()
    startup.start(tabs, [])
    startup.flush()
    deps.write.mockClear()
    startup.remember({ tabs: [], activeId: null, pageOrder: [] })
    startup.remember(snapshot)
    expect(deps.write).not.toHaveBeenCalled()
    vi.advanceTimersByTime(SAVE_DELAY_MS)
    expect(deps.write).toHaveBeenCalledTimes(1)
    expect(JSON.parse(store.get('startup.session')!)).toEqual({
      browsers: [{ id: 7, slot: 2, pages: [page(3)], activePageId: 3 }],
      activeId: 7,
      pageOrder: [3],
    })
    startup.remember(snapshot)
    startup.flush()
    expect(deps.write).toHaveBeenCalledTimes(1)
    startup.remember({ ...snapshot, browserNames: { 2: 'Bán hàng', 3: 'x' } })
    startup.flush()
    expect(deps.write).toHaveBeenCalledTimes(2)
    expect(store.get('startup.session')).toContain('"slot":2,"name":"Bán hàng"')
  })
})
