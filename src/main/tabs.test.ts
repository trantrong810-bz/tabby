import { EventEmitter } from 'node:events'
import { describe, expect, it, vi } from 'vitest'
import { NotFoundError } from '../shared/ipc-contract'
import { PAGE_RADIUS } from '../shared/theme'
import { NEW_TAB_URL, secureWebContents, TabManager, TabUnloadedError, type TabView } from './tabs'

const UID1 = '11111111-1111-4111-8111-111111111111'
const UID2 = '22222222-2222-4222-8222-222222222222'
const UID4 = '44444444-4444-4444-8444-444444444444'
const UID3 = '33333333-3333-4333-8333-333333333333'

class FakeWebContents extends EventEmitter {
  url = ''
  openHandler: ((d: { url: string; disposition?: string }) => unknown) | null = null
  executeJavaScriptInIsolatedWorld = vi.fn<
    (world: number, scripts: { code: string }[]) => Promise<void>
  >(() => Promise.resolve())
  loadURL = vi.fn((url: string) => {
    this.url = url
    return Promise.resolve()
  })
  close = vi.fn()
  reload = vi.fn()
  reloadIgnoringCache = vi.fn()
  session = { cookies: { flushStore: vi.fn(() => Promise.resolve()) } }
  navigationHistory = {
    canGoBack: vi.fn(() => true),
    canGoForward: vi.fn(() => false),
    goBack: vi.fn(),
    goForward: vi.fn(),
  }
  getOSProcessId = vi.fn(() => 4242)
  getURL = () => this.url
  getTitle = () => 'Title'
  isLoading = () => false
  zoomFactor = 1
  getZoomFactor = () => this.zoomFactor
  setZoomFactor = vi.fn((f: number) => {
    this.zoomFactor = f
  })
  setWindowOpenHandler(fn: (d: { url: string; disposition?: string }) => unknown) {
    this.openHandler = fn
  }
}

function fakeView(partition: string) {
  return {
    partition,
    webContents: new FakeWebContents(),
    setBounds: vi.fn(),
    setVisible: vi.fn(),
    setBorderRadius: vi.fn(),
  }
}

function fakeHost() {
  return {
    addView: vi.fn(),
    removeView: vi.fn(),
    publish: vi.fn(),
    fullArea: vi.fn(() => ({ x: 0, y: 0, width: 1920, height: 1080 })),
    exitFullScreen: vi.fn(),
  }
}

function setup() {
  const onFavicon = vi.fn()
  const onVisit = vi.fn()
  const onTitle = vi.fn()
  const onOpened = vi.fn()
  const onClosed = vi.fn()
  const saved: Record<number, { browserId: number; pageId: number }> = {}
  const views: ReturnType<typeof fakeView>[] = []
  const host = fakeHost()
  const accounts: Record<number, { uid: string; homeUrl: string }> = {
    1: { uid: UID1, homeUrl: 'https://www.facebook.com/' },
    2: { uid: UID2, homeUrl: 'https://muse.ai/' },
    3: { uid: UID3, homeUrl: 'https://www.facebook.com/' },
    [-1]: { uid: UID4, homeUrl: 'https://www.facebook.com/' },
  }
  const tabs = new TabManager({
    host,
    createView: (partition) => {
      const v = fakeView(partition)
      views.push(v)
      return v as unknown as TabView
    },
    resolveAccount: (id) => accounts[id] ?? null,
    onFavicon,
    onVisit,
    onTitle,
    newBlank: () => {
      const id = Math.min(-1, ...Object.keys(accounts).map(Number)) - 1
      accounts[id] = { uid: `aaaaaaaa-0000-4000-8000-00000000000${-id}`, homeUrl: NEW_TAB_URL }
      return id
    },
    blankState: () => ({ typeId: 1, proxyId: null }),
    savedIn: (id) => saved[id] ?? null,
    onOpened,
    onClosed,
  })
  return { tabs, views, host, onFavicon, onVisit, onTitle, saved, onOpened, onClosed }
}

describe('TabManager', () => {
  it('opens each account in its own partition and loads its home page', () => {
    const { tabs, views, host } = setup()
    tabs.open(1)
    tabs.open(2)
    expect(views.map((v) => v.partition)).toEqual([`persist:acc-${UID1}`, `persist:acc-${UID2}`])
    expect(views[0]!.webContents.loadURL).toHaveBeenCalledWith('https://www.facebook.com/')
    expect(host.addView).toHaveBeenCalledTimes(2)
    expect(tabs.snapshot().activeId).toBe(2)
  })

  it('reuses the tab when an account is opened twice', () => {
    const { tabs, views } = setup()
    tabs.open(1)
    tabs.open(2)
    tabs.open(1)
    expect(views).toHaveLength(2)
    expect(tabs.snapshot().activeId).toBe(1)
  })

  it('throws NotFoundError for unknown accounts', () => {
    const { tabs } = setup()
    expect(() => tabs.open(99)).toThrow(NotFoundError)
    expect(() => tabs.activate(1)).toThrow(NotFoundError)
  })

  it('shows only the active tab inside the given area and hides all when area is null', () => {
    const { tabs, views } = setup()
    tabs.open(1)
    tabs.open(2)
    const area = { x: 260, y: 80, width: 800, height: 600 }
    tabs.setArea(area)
    expect(views[1]!.setBounds).toHaveBeenLastCalledWith(area)
    expect(views[1]!.setVisible).toHaveBeenLastCalledWith(true)
    expect(views[0]!.setVisible).toHaveBeenLastCalledWith(false)
    tabs.setArea(null)
    expect(views[1]!.setVisible).toHaveBeenLastCalledWith(false)
    // Tab ẩn giữ cỡ vùng gần nhất (để chụp ảnh được khi đang ở màn khác).
    expect(views[1]!.setBounds).toHaveBeenLastCalledWith(area)
  })

  it('passes the favicon URLs a page reports, with its account id', () => {
    const { tabs, views, onFavicon } = setup()
    tabs.open(2)
    views[0]!.webContents.emit('page-favicon-updated', {}, ['https://muse.ai/favicon.ico'])
    expect(onFavicon).toHaveBeenCalledWith(2, ['https://muse.ai/favicon.ico'])
  })

  it('reports main-frame visits and title changes for the address bar history', () => {
    const { tabs, views, onVisit, onTitle } = setup()
    tabs.open(2)
    const wc = views[0]!.webContents
    wc.emit('did-navigate', {}, 'https://muse.ai/library')
    expect(onVisit).toHaveBeenCalledWith(2, 'https://muse.ai/library', 'Title')
    wc.emit('did-navigate-in-page', {}, 'https://muse.ai/library#v1', true)
    expect(onVisit).toHaveBeenLastCalledWith(2, 'https://muse.ai/library#v1', 'Title')
    onVisit.mockClear()
    wc.emit('did-navigate-in-page', {}, 'https://ads.example/frame', false)
    expect(onVisit).not.toHaveBeenCalled()
    wc.emit('page-title-updated', {}, 'Thư viện')
    expect(onTitle).toHaveBeenCalledWith(2, wc.getURL(), 'Thư viện')
  })

  it('reports the page on screen (for the lock snapshot), or null when none is showing', () => {
    const { tabs, views } = setup()
    expect(tabs.visiblePage()).toBeNull()
    tabs.open(1)
    expect(tabs.visiblePage()).toBeNull()
    const area = { x: 264, y: 44, width: 800, height: 600 }
    tabs.setArea(area)
    expect(tabs.visiblePage()).toEqual({ webContents: views[0]!.webContents, area })
    tabs.setArea(null)
    expect(tabs.visiblePage()).toBeNull()
  })

  it('still knows the page being viewed while a dialog covers it', () => {
    const { tabs, views } = setup()
    expect(tabs.activeWebContents()).toBeNull()
    tabs.open(1)
    tabs.setArea({ x: 264, y: 44, width: 800, height: 600 })
    tabs.setArea(null)
    expect(tabs.activeWebContents()).toBe(views[0]!.webContents)
  })

  it('captures hidden tabs too and tells the shooter whether the tab is hidden', async () => {
    const { tabs, views } = setup()
    tabs.open(1)
    tabs.open(2)
    const shoot = vi.fn((_wc: unknown, hidden: boolean) => Promise.resolve(hidden))
    // Chưa có vùng hiện trang: mọi tab đều ẩn.
    expect(await tabs.capture(2, shoot)).toBe(true)
    tabs.setArea({ x: 0, y: 0, width: 500, height: 400 })
    expect(await tabs.capture(1, shoot)).toBe(true)
    expect(shoot).toHaveBeenLastCalledWith(views[0]!.webContents, true)
    expect(await tabs.capture(2, shoot)).toBe(false)
    expect(shoot).toHaveBeenLastCalledWith(views[1]!.webContents, false)
  })

  it('gives tabs opened while hidden a default size', () => {
    const { tabs, views } = setup()
    tabs.open(1)
    expect(views[0]!.setBounds).toHaveBeenLastCalledWith({ x: 0, y: 0, width: 1280, height: 800 })
    expect(views[0]!.setVisible).toHaveBeenLastCalledWith(false)
  })

  it('closes a tab, destroys its page and activates the last remaining tab', () => {
    const { tabs, views, host } = setup()
    tabs.open(1)
    tabs.open(2)
    tabs.close(2)
    expect(host.removeView).toHaveBeenCalledWith(views[1])
    expect(views[1]!.webContents.close).toHaveBeenCalled()
    expect(views[1]!.webContents.session.cookies.flushStore).toHaveBeenCalled()
    expect(tabs.snapshot()).toMatchObject({ activeId: 1, tabs: [{ id: 1 }] })
    tabs.close(1)
    expect(tabs.snapshot()).toEqual({ tabs: [], activeId: null, pageOrder: [] })
  })

  it('publishes a snapshot with page state on page events', () => {
    const { tabs, views, host } = setup()
    tabs.open(1)
    host.publish.mockClear()
    views[0]!.webContents.emit('page-title-updated')
    expect(host.publish).toHaveBeenCalledWith({
      activeId: 1,
      pageOrder: [1],
      tabs: [
        {
          id: 1,
          url: 'https://www.facebook.com/',
          title: 'Title',
          status: 'active' as const,
          loading: false,
          canGoBack: true,
          canGoForward: false,
          pages: [
            {
              id: expect.any(Number) as number,
              home: true,
              url: 'https://www.facebook.com/',
              title: 'Title',
              loading: false,
            },
          ],
          activePageId: expect.any(Number) as number,
          slot: 1,
          blank: null,
          pageSaves: {},
          zoom: 1,
        },
      ],
    })
  })

  it('navigates only to web URLs and uses history for back/forward', () => {
    const { tabs, views } = setup()
    tabs.open(1)
    tabs.navigate(1, 'https://muse.ai/x')
    expect(views[0]!.webContents.loadURL).toHaveBeenLastCalledWith('https://muse.ai/x')
    expect(() => tabs.navigate(1, 'file:///C:/x')).toThrow()
    tabs.goBack(1)
    tabs.goForward(1)
    tabs.reload(1)
    expect(views[0]!.webContents.navigationHistory.goBack).toHaveBeenCalled()
    expect(views[0]!.webContents.navigationHistory.goForward).not.toHaveBeenCalled()
    expect(views[0]!.webContents.reload).toHaveBeenCalled()
  })
})

describe('TabManager.processes', () => {
  it('lists open tabs with their page process ids', () => {
    const { tabs, views } = setup()
    tabs.open(1)
    tabs.open(2)
    views[1]!.webContents.getOSProcessId.mockReturnValue(0)
    expect(tabs.processes()).toEqual([
      { accountId: 1, pid: 4242 },
      { accountId: 2, pid: null },
    ])
  })
})

describe('secureWebContents', () => {
  it('opens web popups in the same partition and denies other schemes', () => {
    const wc = new FakeWebContents()
    secureWebContents(wc as never, `persist:acc-${UID1}`)
    const allow = wc.openHandler!({ url: 'https://accounts.google.com/o/oauth2/auth' }) as {
      action: string
      overrideBrowserWindowOptions: { webPreferences: { partition: string; preload?: string } }
    }
    expect(allow.action).toBe('allow')
    expect(allow.overrideBrowserWindowOptions.webPreferences.partition).toBe(`persist:acc-${UID1}`)
    expect(allow.overrideBrowserWindowOptions.webPreferences.preload).toBeUndefined()
    expect(wc.openHandler!({ url: 'file:///C:/x' })).toEqual({ action: 'deny' })
  })

  it('applies the same rules to popups opened from popups', () => {
    const wc = new FakeWebContents()
    secureWebContents(wc as never, `persist:acc-${UID1}`)
    const child = new FakeWebContents()
    wc.emit('did-create-window', { webContents: child })
    expect(child.openHandler).not.toBeNull()
  })

  it('blocks navigation to non-web schemes', () => {
    const wc = new FakeWebContents()
    secureWebContents(wc as never, `persist:acc-${UID1}`)
    const bad = { preventDefault: vi.fn() }
    const good = { preventDefault: vi.fn() }
    wc.emit('will-navigate', bad, 'file:///C:/Windows')
    wc.emit('will-navigate', good, 'https://m.facebook.com/')
    expect(bad.preventDefault).toHaveBeenCalled()
    expect(good.preventDefault).not.toHaveBeenCalled()
    const frame = { url: 'javascript:alert(1)', preventDefault: vi.fn() }
    wc.emit('will-frame-navigate', frame)
    expect(frame.preventDefault).toHaveBeenCalled()
  })
})

describe('TabManager sleep and unload', () => {
  function setupClock() {
    const clock = { now: 1_000 }
    const setFrozen = vi.fn()
    const views: ReturnType<typeof fakeView>[] = []
    const host = fakeHost()
    const tabs = new TabManager({
      host,
      createView: (partition) => {
        const v = fakeView(partition)
        views.push(v)
        return v as unknown as TabView
      },
      resolveAccount: (id) =>
        id === 1
          ? { uid: UID1, homeUrl: 'https://www.facebook.com/' }
          : id === 2
            ? { uid: UID2, homeUrl: 'https://muse.ai/' }
            : null,
      setFrozen,
      now: () => clock.now,
    })
    return { tabs, views, host, setFrozen, clock }
  }
  const statuses = (tabs: TabManager) =>
    Object.fromEntries(tabs.snapshot().tabs.map((t) => [t.id, t.status]))

  it('reports active, running, sleeping and unloaded tabs', () => {
    const { tabs, setFrozen, views } = setupClock()
    tabs.open(1)
    tabs.open(2)
    expect(statuses(tabs)).toEqual({ 1: 'running', 2: 'active' })
    tabs.sleep(1)
    expect(setFrozen).toHaveBeenCalledWith(views[0]!.webContents, true)
    expect(statuses(tabs)).toEqual({ 1: 'sleeping', 2: 'active' })
    tabs.unload(1)
    expect(statuses(tabs)).toEqual({ 1: 'unloaded', 2: 'active' })
    expect(views[0]!.webContents.close).toHaveBeenCalled()
    expect(views[0]!.webContents.session.cookies.flushStore).toHaveBeenCalled()
    expect(tabs.processes().map((p) => p.accountId)).toEqual([2])
  })

  it('never sleeps or unloads the tab being viewed', () => {
    const { tabs, setFrozen } = setupClock()
    tabs.open(1)
    tabs.sleep(1)
    tabs.unload(1)
    expect(setFrozen).not.toHaveBeenCalled()
    expect(statuses(tabs)).toEqual({ 1: 'active' })
  })

  it('wakes a sleeping tab when it is activated', () => {
    const { tabs, setFrozen, views } = setupClock()
    tabs.open(1)
    tabs.open(2)
    tabs.sleep(1)
    tabs.activate(1)
    expect(setFrozen).toHaveBeenLastCalledWith(views[0]!.webContents, false)
    expect(statuses(tabs)).toEqual({ 1: 'active', 2: 'running' })
  })

  it('reloads the last page of an unloaded tab when it is activated', () => {
    const { tabs, views } = setupClock()
    tabs.open(1)
    tabs.navigate(1, 'https://www.facebook.com/messages')
    tabs.open(2)
    tabs.unload(1)
    const snap = tabs.snapshot().tabs.find((t) => t.id === 1)!
    expect(snap).toMatchObject({ status: 'unloaded', url: 'https://www.facebook.com/messages' })
    tabs.activate(1)
    expect(views).toHaveLength(3)
    expect(views[2]!.partition).toBe(`persist:acc-${UID1}`)
    expect(views[2]!.webContents.loadURL).toHaveBeenCalledWith('https://www.facebook.com/messages')
    expect(statuses(tabs)).toEqual({ 1: 'active', 2: 'running' })
  })

  it('opens in the background and reloads in the background without switching', () => {
    const { tabs, views } = setupClock()
    tabs.open(1)
    tabs.openInBackground(2)
    expect(tabs.snapshot().activeId).toBe(1)
    tabs.unload(2)
    tabs.reloadInBackground(2)
    expect(views).toHaveLength(3)
    expect(statuses(tabs)).toEqual({ 1: 'active', 2: 'running' })
  })

  it('tracks when each tab was last used and loaded', () => {
    const { tabs, clock } = setupClock()
    tabs.open(1)
    clock.now = 5_000
    tabs.open(2)
    clock.now = 9_000
    tabs.touchActive()
    expect(tabs.usage()).toEqual([
      { accountId: 1, status: 'running', lastUsedAt: 1_000, loadedAt: 1_000, pid: 4242 },
      { accountId: 2, status: 'active', lastUsedAt: 9_000, loadedAt: 5_000, pid: 4242 },
    ])
  })

  it('touch keeps a background tab fresh for the sleep manager', () => {
    const { tabs, clock } = setupClock()
    tabs.open(1)
    tabs.open(2)
    clock.now = 7_000
    tabs.touch(1)
    tabs.touch(99)
    expect(tabs.usage().find((u) => u.accountId === 1)?.lastUsedAt).toBe(7_000)
  })

  it('wakes a sleeping tab for MCP and refuses to read an unloaded one', () => {
    const { tabs, setFrozen } = setupClock()
    tabs.open(1)
    tabs.open(2)
    tabs.sleep(1)
    tabs.webContentsOf(1)
    expect(setFrozen).toHaveBeenLastCalledWith(expect.anything(), false)
    tabs.unload(1)
    expect(() => tabs.webContentsOf(1)).toThrow(TabUnloadedError)
  })

  it('wakes the next tab when the viewed tab is closed', () => {
    const { tabs } = setupClock()
    tabs.open(1)
    tabs.open(2)
    tabs.unload(1)
    tabs.close(2)
    expect(statuses(tabs)).toEqual({ 1: 'active' })
  })

  it('reloads an unloaded tab on navigate or reload', () => {
    const { tabs, views } = setupClock()
    tabs.open(1)
    tabs.open(2)
    tabs.unload(1)
    tabs.reload(1)
    expect(views).toHaveLength(3)
    tabs.unload(1)
    tabs.navigate(1, 'https://www.facebook.com/x')
    expect(views[3]!.webContents.loadURL).toHaveBeenCalledWith('https://www.facebook.com/x')
  })
})

describe('secureWebContents: new-tab links', () => {
  it('turns new-tab links into pages of the same account and keeps sized popups as popups', () => {
    const wc = new FakeWebContents()
    const onOpenPage = vi.fn()
    secureWebContents(wc as never, `persist:acc-${UID1}`, onOpenPage)
    expect(wc.openHandler!({ url: 'https://a.example/', disposition: 'foreground-tab' })).toEqual({
      action: 'deny',
    })
    expect(wc.openHandler!({ url: 'https://b.example/', disposition: 'background-tab' })).toEqual({
      action: 'deny',
    })
    expect(onOpenPage).toHaveBeenNthCalledWith(1, 'https://a.example/', false)
    expect(onOpenPage).toHaveBeenNthCalledWith(2, 'https://b.example/', true)
    const popup = wc.openHandler!({
      url: 'https://accounts.google.com/o/oauth2/auth',
      disposition: 'new-window',
    }) as { action: string }
    expect(popup.action).toBe('allow')
    expect(onOpenPage).toHaveBeenCalledTimes(2)
  })

  it('never opens a page for non-web links, and popups of popups also open pages', () => {
    const wc = new FakeWebContents()
    const onOpenPage = vi.fn()
    secureWebContents(wc as never, `persist:acc-${UID1}`, onOpenPage)
    expect(wc.openHandler!({ url: 'file:///C:/x', disposition: 'foreground-tab' })).toEqual({
      action: 'deny',
    })
    expect(onOpenPage).not.toHaveBeenCalled()
    const child = new FakeWebContents()
    wc.emit('did-create-window', { webContents: child })
    child.openHandler!({ url: 'https://c.example/', disposition: 'foreground-tab' })
    expect(onOpenPage).toHaveBeenCalledWith('https://c.example/', false)
  })
})

describe('TabManager pages', () => {
  it('starts each account with one home page that the snapshot marks as home', () => {
    const { tabs } = setup()
    tabs.open(1)
    const tab = tabs.snapshot().tabs[0]!
    expect(tab.pages).toHaveLength(1)
    expect(tab.pages[0]).toMatchObject({ home: true, url: 'https://www.facebook.com/' })
    expect(tab.activePageId).toBe(tab.pages[0]!.id)
  })

  it('opens a new-tab link as a page of the same account and switches to it', () => {
    const { tabs, views } = setup()
    tabs.open(1)
    views[0]!.webContents.openHandler!({
      url: 'https://www.facebook.com/x',
      disposition: 'foreground-tab',
    })
    expect(views).toHaveLength(2)
    expect(views[1]!.partition).toBe(`persist:acc-${UID1}`)
    expect(views[1]!.webContents.loadURL).toHaveBeenCalledWith('https://www.facebook.com/x')
    const tab = tabs.snapshot().tabs[0]!
    expect(tab.pages.map((p) => p.home)).toEqual([true, false])
    expect(tab.activePageId).toBe(tab.pages[1]!.id)
    expect(tab.url).toBe('https://www.facebook.com/x')
  })

  it('opens background-tab links without switching page', () => {
    const { tabs, views } = setup()
    tabs.open(1)
    views[0]!.webContents.openHandler!({
      url: 'https://www.facebook.com/y',
      disposition: 'background-tab',
    })
    const tab = tabs.snapshot().tabs[0]!
    expect(tab.pages).toHaveLength(2)
    expect(tab.activePageId).toBe(tab.pages[0]!.id)
  })

  it('shows only the active page of the active account', () => {
    const { tabs, views } = setup()
    tabs.setArea({ x: 0, y: 40, width: 800, height: 600 })
    tabs.open(1)
    const home = tabs.snapshot().tabs[0]!.pages[0]!.id
    tabs.openPage(1, 'https://www.facebook.com/x')
    expect(views[1]!.setVisible).toHaveBeenLastCalledWith(true)
    expect(views[0]!.setVisible).toHaveBeenLastCalledWith(false)
    tabs.activatePage(1, home)
    expect(views[0]!.setVisible).toHaveBeenLastCalledWith(true)
    expect(views[1]!.setVisible).toHaveBeenLastCalledWith(false)
  })

  it('opens Google in a new tab of no account, in the same browser', () => {
    const { tabs, views } = setup()
    tabs.open(1)
    expect(tabs.openNewTab(1)).toBe(-2)
    expect(views[1]!.webContents.loadURL).toHaveBeenCalledWith('https://www.google.com/')
    // Phiên riêng, không phải phiên của tài khoản đang xem.
    expect(views[1]!.partition).not.toBe(views[0]!.partition)
    const { tabs: open, activeId } = tabs.snapshot()
    expect(activeId).toBe(-2)
    expect(open.map((t) => [t.id, t.slot, t.pages.length])).toEqual([
      [1, 1, 1],
      [-2, 1, 1],
    ])
    // Chọn tài khoản cho tab đó: nó thành của tài khoản, đúng chỗ ấy.
    tabs.switchAccount(-2, 2)
    expect(tabs.snapshot().tabs.map((t) => [t.id, t.slot])).toEqual([
      [1, 1],
      [2, 1],
    ])
  })

  it('closes a page, destroys its view and shows the page before it; the home page cannot be closed', () => {
    const { tabs, views, host } = setup()
    tabs.open(1)
    const id = tabs.openPage(1, 'https://www.facebook.com/x')
    const home = tabs.snapshot().tabs[0]!.pages[0]!.id
    tabs.closePage(1, id)
    expect(host.removeView).toHaveBeenCalledWith(views[1])
    expect(views[1]!.webContents.close).toHaveBeenCalled()
    expect(tabs.snapshot().tabs[0]!.activePageId).toBe(home)
    expect(() => tabs.closePage(1, home)).toThrow()
    expect(tabs.snapshot().tabs[0]!.pages).toHaveLength(1)
  })

  it('throws NotFoundError for an unknown page', () => {
    const { tabs } = setup()
    tabs.open(1)
    expect(() => tabs.activatePage(1, 999)).toThrow(NotFoundError)
    expect(() => tabs.closePage(1, 999)).toThrow(NotFoundError)
  })

  it('loads links in the current page once an account has 10 pages', () => {
    const { tabs, views } = setup()
    tabs.open(1)
    for (let i = 0; i < 9; i++) tabs.openPage(1, `https://www.facebook.com/p${i}`)
    expect(views).toHaveLength(10)
    const active = tabs.snapshot().tabs[0]!.activePageId
    tabs.openPage(1, 'https://www.facebook.com/extra')
    expect(views).toHaveLength(10)
    expect(tabs.snapshot().tabs[0]!.activePageId).toBe(active)
    expect(views[9]!.webContents.loadURL).toHaveBeenLastCalledWith('https://www.facebook.com/extra')
  })

  it('refuses non-web URLs for new pages', () => {
    const { tabs } = setup()
    tabs.open(1)
    expect(() => tabs.openPage(1, 'file:///C:/x')).toThrow()
  })

  it('navigates, goes back and reloads the active page', () => {
    const { tabs, views } = setup()
    tabs.open(1)
    tabs.openPage(1, 'https://www.facebook.com/x')
    tabs.navigate(1, 'https://www.facebook.com/z')
    expect(views[1]!.webContents.loadURL).toHaveBeenLastCalledWith('https://www.facebook.com/z')
    tabs.goBack(1)
    expect(views[1]!.webContents.navigationHistory.goBack).toHaveBeenCalled()
    tabs.reload(1)
    expect(views[1]!.webContents.reload).toHaveBeenCalled()
    expect(views[0]!.webContents.reload).not.toHaveBeenCalled()
  })

  it('closing the account destroys every page', () => {
    const { tabs, views } = setup()
    tabs.open(1)
    tabs.openPage(1, 'https://www.facebook.com/x')
    tabs.close(1)
    expect(views[0]!.webContents.close).toHaveBeenCalled()
    expect(views[1]!.webContents.close).toHaveBeenCalled()
    expect(tabs.snapshot().tabs).toEqual([])
  })
})

describe('TabManager pages: sleep and unload', () => {
  it('freezes every page of a sleeping account', () => {
    const setFrozen = vi.fn()
    const views: ReturnType<typeof fakeView>[] = []
    const tabs = new TabManager({
      host: fakeHost(),
      createView: (p) => {
        const v = fakeView(p)
        views.push(v)
        return v as unknown as TabView
      },
      resolveAccount: (id) =>
        id === 1
          ? { uid: UID1, homeUrl: 'https://a.example/' }
          : { uid: UID2, homeUrl: 'https://b.example/' },
      setFrozen,
    })
    tabs.open(1)
    tabs.openPage(1, 'https://a.example/x')
    tabs.open(2)
    tabs.sleep(1)
    expect(setFrozen).toHaveBeenCalledWith(views[0]!.webContents, true)
    expect(setFrozen).toHaveBeenCalledWith(views[1]!.webContents, true)
  })

  it('unloads every page, keeps their addresses, and reloads only the active page', () => {
    const { tabs, views } = setup()
    tabs.open(1)
    tabs.openPage(1, 'https://www.facebook.com/x')
    tabs.open(2)
    tabs.unload(1)
    expect(views[0]!.webContents.close).toHaveBeenCalled()
    expect(views[1]!.webContents.close).toHaveBeenCalled()
    const tab = tabs.snapshot().tabs[0]!
    expect(tab.status).toBe('unloaded')
    expect(tab.pages.map((p) => p.url)).toEqual([
      'https://www.facebook.com/',
      'https://www.facebook.com/x',
    ])
    tabs.activate(1)
    expect(views).toHaveLength(4)
    expect(views[3]!.webContents.loadURL).toHaveBeenCalledWith('https://www.facebook.com/x')
    tabs.activatePage(1, tab.pages[0]!.id)
    expect(views).toHaveLength(5)
    expect(views[4]!.webContents.loadURL).toHaveBeenCalledWith('https://www.facebook.com/')
  })

  it('reads and captures the active page for MCP', async () => {
    const { tabs, views } = setup()
    tabs.setArea({ x: 0, y: 40, width: 800, height: 600 })
    tabs.open(1)
    tabs.openPage(1, 'https://www.facebook.com/x')
    expect(tabs.webContentsOf(1)).toBe(views[1]!.webContents)
    const shot = await tabs.capture(1, (wc) => Promise.resolve(wc))
    expect(shot).toBe(views[1]!.webContents)
    expect(tabs.visiblePage()?.webContents).toBe(views[1]!.webContents)
  })
})

describe('TabManager zoom', () => {
  function zoomSetup() {
    const saved = new Map<string, number>()
    const zoom = {
      get: (url: string) => saved.get(new URL(url).hostname) ?? 1,
      set: vi.fn((url: string, f: number) => {
        saved.set(new URL(url).hostname, f)
      }),
    }
    const views: ReturnType<typeof fakeView>[] = []
    const host = fakeHost()
    const tabs = new TabManager({
      host,
      createView: (partition) => {
        const v = fakeView(partition)
        views.push(v)
        return v as unknown as TabView
      },
      resolveAccount: (id) =>
        ({
          1: { uid: UID1, homeUrl: 'https://www.facebook.com/' },
          2: { uid: UID2, homeUrl: 'https://www.facebook.com/' },
        })[id] ?? null,
      zoom,
    })
    return { tabs, views, host, zoom, saved }
  }

  it('Ctrl + wheel (zoom-changed) steps the page zoom, remembers it and publishes it', () => {
    const { tabs, views, zoom } = zoomSetup()
    tabs.open(1)
    const wc = views[0]!.webContents
    wc.emit('zoom-changed', {}, 'in')
    expect(wc.setZoomFactor).toHaveBeenLastCalledWith(1.1)
    expect(zoom.set).toHaveBeenLastCalledWith('https://www.facebook.com/', 1.1)
    expect(tabs.snapshot().tabs[0]!.zoom).toBe(1.1)
    wc.emit('zoom-changed', {}, 'out')
    wc.emit('zoom-changed', {}, 'out')
    expect(tabs.snapshot().tabs[0]!.zoom).toBe(0.9)
  })

  it('zoom() and zoomActive() act on the page on screen; reset goes back to 100%', () => {
    const { tabs, views } = zoomSetup()
    tabs.open(1)
    tabs.zoom(1, 'in')
    tabs.zoomActive('in')
    expect(views[0]!.webContents.zoomFactor).toBe(1.25)
    tabs.zoomActive('reset')
    expect(views[0]!.webContents.zoomFactor).toBe(1)
  })

  it('applies the remembered level when a page navigates, and to other open pages of the same site', () => {
    const { tabs, views, saved } = zoomSetup()
    saved.set('muse.ai', 1.5)
    tabs.open(1)
    tabs.open(2)
    const [a, b] = [views[0]!.webContents, views[1]!.webContents]
    a.url = 'https://muse.ai/x'
    a.emit('did-navigate', {}, 'https://muse.ai/x')
    expect(a.setZoomFactor).toHaveBeenLastCalledWith(1.5)
    tabs.activate(2)
    tabs.zoomActive('in')
    expect(b.zoomFactor).toBe(1.1)
    expect(a.zoomFactor).toBe(1.5)
    b.url = 'https://muse.ai/'
    tabs.zoomActive('in')
    expect(a.zoomFactor).toBe(b.zoomFactor)
  })
})

describe('TabManager with a per-account proxy', () => {
  function proxySetup(prepare: () => Promise<void>) {
    const views: ReturnType<typeof fakeView>[] = []
    const failedLoadPage = vi.fn((_p: string, code: number, url: string) =>
      code === -130 ? `data:text/html;charset=utf-8,proxy-error:${url}` : null,
    )
    const tabs = new TabManager({
      host: fakeHost(),
      createView: (partition) => {
        const v = fakeView(partition)
        views.push(v)
        return v as unknown as TabView
      },
      resolveAccount: () => ({ uid: UID1, homeUrl: 'https://www.facebook.com/' }),
      prepareLoad: vi.fn(prepare),
      failedLoadPage,
    })
    return { tabs, views, failedLoadPage }
  }

  it('loads the page only after the proxy is applied', async () => {
    let release!: () => void
    const { tabs, views } = proxySetup(() => new Promise<void>((r) => (release = r)))
    tabs.open(1)
    expect(views[0]!.webContents.loadURL).not.toHaveBeenCalled()
    release()
    await Promise.resolve()
    await Promise.resolve()
    expect(views[0]!.webContents.loadURL).toHaveBeenCalledWith('https://www.facebook.com/')
  })

  it('shows the proxy error page instead of loading when the proxy cannot be applied', async () => {
    const { tabs, views } = proxySetup(() => Promise.reject(new Error('no')))
    tabs.open(1)
    await new Promise((r) => setTimeout(r, 0))
    const wc = views[0]!.webContents
    expect(wc.loadURL).toHaveBeenCalledTimes(1)
    expect(wc.url).toMatch(/^data:text\/html;charset=utf-8,proxy-error:/)
    // Ô địa chỉ vẫn hiện địa chỉ gốc; Tải lại thì thử lại địa chỉ gốc.
    expect(tabs.snapshot().tabs[0]!.url).toBe('https://www.facebook.com/')
    expect(tabs.loadError(1)).toEqual({
      url: 'https://www.facebook.com/',
      reason: 'ERR_PROXY_CONNECTION_FAILED',
    })
    tabs.reload(1)
    expect(wc.loadURL).toHaveBeenLastCalledWith('https://www.facebook.com/')
    expect(tabs.loadError(1)).toBeNull()
    expect(tabs.loadError(99)).toBeNull()
  })

  it('replaces a main-frame proxy failure with the error page', async () => {
    const { tabs, views } = proxySetup(() => Promise.resolve())
    tabs.open(1)
    await new Promise((r) => setTimeout(r, 0))
    const wc = views[0]!.webContents
    wc.emit('did-fail-load', {}, -130, 'ERR_PROXY_CONNECTION_FAILED', 'https://x.vn/', false)
    expect(wc.loadURL).toHaveBeenCalledTimes(1)
    wc.emit('did-fail-load', {}, -105, 'ERR_NAME_NOT_RESOLVED', 'https://x.vn/', true)
    expect(wc.loadURL).toHaveBeenCalledTimes(1)
    wc.emit('did-fail-load', {}, -130, 'ERR_PROXY_CONNECTION_FAILED', 'https://x.vn/', true)
    expect(wc.url).toContain('proxy-error:https://x.vn/')
    expect(tabs.allWebContents(1)).toEqual([wc])
    tabs.reloadAll(1)
    expect(wc.loadURL).toHaveBeenLastCalledWith('https://x.vn/')
  })
})

describe('TabManager private browser numbers', () => {
  const slots = (tabs: TabManager): Record<number, number> =>
    Object.fromEntries(tabs.snapshot().tabs.map((tab) => [tab.id, tab.slot]))

  it('numbers browsers from 1 and gives a new one the smallest free number', () => {
    const { tabs } = setup()
    tabs.open(1)
    tabs.openInBackground(2)
    expect(slots(tabs)).toEqual({ 1: 1, 2: 2 })
    tabs.close(1)
    expect(slots(tabs)).toEqual({ 2: 2 })
    tabs.open(3)
    expect(slots(tabs)).toEqual({ 2: 2, 3: 1 })
  })

  it('keeps the number while the pages are closed to save memory', () => {
    const { tabs } = setup()
    tabs.open(1)
    tabs.open(2)
    tabs.unload(1)
    tabs.open(3)
    tabs.activate(1)
    expect(slots(tabs)).toEqual({ 1: 1, 2: 2, 3: 3 })
  })
})

describe('TabManager.switchAccount', () => {
  it('replaces the only tab with the home page of the other account, in its own partition', () => {
    const { tabs, views, host } = setup()
    tabs.open(2)
    tabs.open(1)
    const area = { x: 0, y: 0, width: 800, height: 600 }
    tabs.setArea(area)
    tabs.switchAccount(1, 3)
    const snapshot = tabs.snapshot()
    expect(snapshot.activeId).toBe(3)
    expect(tabs.has(1)).toBe(false)
    const tab = snapshot.tabs.find((t) => t.id === 3)!
    expect(tab.slot).toBe(2)
    expect(tab.pages).toHaveLength(1)
    expect(tab.pages[0]).toMatchObject({ home: true, url: 'https://www.facebook.com/' })
    const view = views.at(-1)!
    expect(view.partition).toBe(`persist:acc-${UID3}`)
    expect(view.setVisible).toHaveBeenLastCalledWith(true)
    // Trang của tài khoản cũ đóng lại, cookie của nó được ghi xuống đĩa chứ không bị xóa.
    expect(host.removeView).toHaveBeenCalledTimes(1)
    const old = views[1]!.webContents
    expect(old.close).toHaveBeenCalledTimes(1)
    expect(old.session.cookies.flushStore).toHaveBeenCalled()
  })

  it('goes to the other browser when the account is already open there', () => {
    const { tabs, views } = setup()
    tabs.open(2)
    tabs.open(1)
    tabs.switchAccount(1, 2)
    expect(tabs.snapshot().activeId).toBe(2)
    expect(tabs.has(1)).toBe(true)
    expect(views).toHaveLength(2)
  })

  it('leaves the browser alone for the same, an unknown, or a not open account', () => {
    const { tabs, views } = setup()
    tabs.open(1)
    tabs.switchAccount(1, 1)
    expect(() => tabs.switchAccount(1, 99)).toThrow(NotFoundError)
    expect(() => tabs.switchAccount(2, 3)).toThrow(NotFoundError)
    expect(views).toHaveLength(1)
    expect(tabs.snapshot()).toMatchObject({ activeId: 1, tabs: [{ id: 1, slot: 1 }] })
  })

  it('keeps the active browser when a background one is switched', () => {
    const { tabs } = setup()
    tabs.open(1)
    tabs.openInBackground(2)
    tabs.switchAccount(2, 3)
    expect(tabs.snapshot().activeId).toBe(1)
    expect(tabs.has(3)).toBe(true)
  })
})

describe('TabManager with empty browsers', () => {
  const FB = 'https://www.facebook.com/'

  it('marks them and tells when a browser opens and closes for good', () => {
    const { tabs, onOpened, onClosed } = setup()
    tabs.open(1)
    tabs.open(-1)
    expect(tabs.snapshot().tabs.map((t) => t.blank)).toEqual([null, { typeId: 1, proxyId: null }])
    expect(onOpened.mock.calls).toEqual([
      [1, false],
      [-1, false],
    ])
    tabs.activate(1)
    tabs.unload(-1)
    expect(onClosed).not.toHaveBeenCalled()
    tabs.switchAccount(-1, 3)
    tabs.close(1)
    expect(onClosed.mock.calls).toEqual([[-1], [1]])
  })

  it('turns a saved page into a tab of the account, in the same place and at the same address', () => {
    const { tabs, views } = setup()
    tabs.open(1)
    const pageId = tabs.openPage(1, 'https://www.facebook.com/shop')
    const kept = tabs.openPage(1, 'https://mail.test/', true)
    const others = tabs.snapshot().tabs[0]!.pages.filter((p) => p.id !== pageId)
    tabs.moveToAccount(1, pageId, 3, 'https://www.facebook.com/shop')
    const { tabs: open, activeId } = tabs.snapshot()
    expect(activeId).toBe(3)
    const moved = open.find((t) => t.id === 3)!
    expect(moved.pages.map((p) => p.home)).toEqual([true])
    expect(views.at(-1)!.webContents.loadURL).toHaveBeenCalledWith('https://www.facebook.com/shop')
    // Các tab khác của trình duyệt cũ còn nguyên.
    expect(open.find((t) => t.id === 1)!.pages).toEqual(others)
    expect(others.map((p) => p.id)).toContain(kept)
    expect(moved.slot).toBe(1)
    expect(tabs.snapshot().pageOrder).toEqual([others[0]!.id, moved.pages[0]!.id, kept])
    // Tài khoản đang mở: không mở thêm, tới đó và đóng trang cũ.
    tabs.activatePage(1, kept)
    tabs.activate(1)
    tabs.moveToAccount(1, kept, 3, 'https://mail.test/')
    expect(tabs.snapshot().activeId).toBe(3)
    expect(tabs.snapshot().tabs.find((t) => t.id === 3)!.pages).toEqual(moved.pages)
    expect(tabs.snapshot().pageOrder).toEqual([others[0]!.id, moved.pages[0]!.id])
    expect(() => tabs.moveToAccount(1, others[0]!.id, 2, 'file:///x')).toThrow()
  })

  it('sends the main page back to its home when it was the one moved', () => {
    const { tabs, views } = setup()
    tabs.open(-1)
    const home = tabs.snapshot().tabs[0]!.pages[0]!.id
    tabs.moveToAccount(-1, home, 3, 'https://www.facebook.com/shop')
    expect(views[0]!.webContents.loadURL).toHaveBeenLastCalledWith('https://www.facebook.com/')
    expect(tabs.snapshot().tabs.map((t) => [t.id, t.slot, t.pages.length])).toEqual([
      [-1, 1, 1],
      [3, 1, 1],
    ])
    expect(tabs.snapshot().pageOrder[0]).toBe(home)
    expect(tabs.snapshot().activeId).toBe(3)
  })

  it('does not take the screen when the user is looking at something else', () => {
    const { tabs } = setup()
    tabs.open(1)
    const pageId = tabs.openPage(1, 'https://www.facebook.com/shop')
    tabs.open(2)
    tabs.moveToAccount(1, pageId, 3, 'https://www.facebook.com/shop')
    expect(tabs.snapshot().activeId).toBe(2)
    expect(tabs.has(3)).toBe(true)
  })

  it('goes to the tab an account was saved from instead of opening it again', () => {
    const { tabs, views, saved } = setup()
    tabs.open(-1)
    const pageId = tabs.openPage(-1, 'https://muse.ai/')
    tabs.activatePage(-1, tabs.snapshot().tabs[0]!.pages[0]!.id)
    saved[2] = { browserId: -1, pageId }
    tabs.open(1)
    tabs.show(2)
    expect(tabs.snapshot()).toMatchObject({ activeId: -1 })
    expect(tabs.snapshot().tabs[0]!.activePageId).toBe(pageId)
    expect(tabs.has(2)).toBe(false)
    // Chọn ở trình duyệt khác cũng vậy.
    tabs.activate(1)
    tabs.switchAccount(1, 2)
    expect(tabs.snapshot().activeId).toBe(-1)
    expect(tabs.has(1)).toBe(true)
    expect(views).toHaveLength(3)
    // Chọn ngay ở tab đó: chỉ tab ấy thành của tài khoản, tab kia của "Trống" còn nguyên.
    tabs.switchAccount(-1, 2)
    expect(tabs.snapshot().tabs.find((t) => t.id === -1)!.pages).toHaveLength(1)
    expect(tabs.snapshot().activeId).toBe(2)
    expect(views.at(-1)!.partition).toBe(`persist:acc-${UID2}`)
  })

  it('opens the account when the saved tab is gone or the account is open by itself', () => {
    const { tabs, saved } = setup()
    saved[2] = { browserId: -1, pageId: 99 }
    tabs.show(2)
    expect(tabs.snapshot().activeId).toBe(2)
    tabs.open(-1)
    saved[2] = { browserId: -1, pageId: tabs.snapshot().tabs[1]!.activePageId }
    tabs.show(2)
    expect(tabs.snapshot().activeId).toBe(2)
  })

  it('restores tabs without loading them, and never reuses their page ids', () => {
    const { tabs, views } = setup()
    const pages = [
      { id: 5, home: true, url: FB, title: 'Facebook' },
      { id: 8, home: false, url: 'https://muse.ai/', title: 'Muse' },
    ]
    tabs.restore(-1, pages, 8)
    tabs.restore(-1, [], 0)
    expect(views).toHaveLength(0)
    expect(tabs.snapshot()).toMatchObject({
      activeId: null,
      tabs: [{ id: -1, slot: 1, status: 'unloaded', title: 'Muse', activePageId: 8 }],
    })
    tabs.activate(-1)
    expect(views).toHaveLength(1)
    expect(views[0]!.webContents.loadURL).toHaveBeenCalledWith('https://muse.ai/')
    expect(tabs.openPage(-1, FB)).toBe(9)
  })

  it('restores accounts with their number, and prepares chosen ones at their home page', () => {
    const { tabs, views, onOpened } = setup()
    tabs.restore(2, [{ id: 4, home: true, url: 'https://muse.ai/x', title: 'X' }], 4, 3)
    tabs.restore(3, [{ id: 5, home: true, url: FB, title: 'Y' }], 5, 3)
    tabs.restore(77, [{ id: 6, home: true, url: FB, title: 'gone' }], 6, 5)
    tabs.prepare(1)
    tabs.prepare(2)
    tabs.prepare(77)
    expect(tabs.snapshot().tabs).toMatchObject([
      { id: 2, slot: 3, status: 'unloaded', url: 'https://muse.ai/x' },
      { id: 3, slot: 3, status: 'unloaded' },
      { id: 1, slot: 1, status: 'unloaded', url: FB, pages: [{ id: 6, home: true }] },
    ])
    expect(onOpened.mock.calls).toEqual([
      [2, true],
      [3, true],
      [1, false],
    ])
    expect(views).toHaveLength(0)
    tabs.reloadInBackground(2)
    expect(views[0]!.webContents.loadURL).toHaveBeenCalledWith('https://muse.ai/x')
    expect(tabs.snapshot().activeId).toBeNull()
  })
})

describe('full screen pages', () => {
  const area = { x: 260, y: 80, width: 800, height: 600 }
  const whole = { x: 0, y: 0, width: 1920, height: 1080 }

  function watching() {
    const ctx = setup()
    ctx.tabs.open(2)
    ctx.tabs.open(1)
    ctx.tabs.setArea(area)
    const [other, view] = ctx.views as [(typeof ctx.views)[0], (typeof ctx.views)[0]]
    view.webContents.emit('enter-html-full-screen')
    const exits = view.webContents.executeJavaScriptInIsolatedWorld
    return { ...ctx, other, view, exits }
  }

  it('fills the window while the page is full screen, then goes back to its area', () => {
    const { tabs, view, other, host } = watching()
    expect(view.setBounds).toHaveBeenLastCalledWith(whole)
    expect(view.setBorderRadius).toHaveBeenLastCalledWith(0)
    expect(tabs.visiblePage()?.area).toEqual(whole)
    expect(other.setVisible).toHaveBeenLastCalledWith(false)
    // Cửa sổ phóng to: giao diện báo vùng mới, trang vẫn chiếm hết.
    const wide = { x: 260, y: 80, width: 1660, height: 1000 }
    tabs.setArea(wide)
    expect(view.setBounds).toHaveBeenLastCalledWith(whole)
    host.fullArea.mockReturnValue({ ...whole, height: 1100 })
    tabs.windowResized()
    expect(view.setBounds).toHaveBeenLastCalledWith({ ...whole, height: 1100 })
    view.webContents.emit('leave-html-full-screen')
    expect(view.setBounds).toHaveBeenLastCalledWith(wide)
    expect(view.setBorderRadius).toHaveBeenLastCalledWith(PAGE_RADIUS)
    expect(view.setVisible).toHaveBeenLastCalledWith(true)
  })

  it('leaves when a dialog hides the page', () => {
    const { tabs, view, exits } = watching()
    tabs.setArea(null)
    expect(exits).toHaveBeenCalledTimes(1)
    expect(exits.mock.calls[0]![1][0]!.code).toContain('exitFullscreen')
    expect(view.setVisible).toHaveBeenLastCalledWith(false)
    tabs.setArea(area)
    expect(view.setBounds).toHaveBeenLastCalledWith(area)
  })

  it('leaves when another account or page is shown, or when asked to', () => {
    const first = watching()
    first.tabs.activate(2)
    expect(first.exits).toHaveBeenCalledTimes(1)
    expect(first.other.setBounds).toHaveBeenLastCalledWith(area)

    const second = watching()
    second.tabs.openPage(1, 'https://example.com/')
    expect(second.exits).toHaveBeenCalledTimes(1)

    const third = watching()
    third.tabs.exitFullScreen()
    expect(third.exits).toHaveBeenCalledTimes(1)
    expect(third.view.setBounds).toHaveBeenLastCalledWith(area)
    third.tabs.exitFullScreen()
    expect(third.exits).toHaveBeenCalledTimes(1)
  })

  it('shrinks the window when the full screen tab is closed', () => {
    const { tabs, other, host } = watching()
    tabs.close(1)
    expect(host.exitFullScreen).toHaveBeenCalledTimes(1)
    expect(other.setBounds).toHaveBeenLastCalledWith(area)
    tabs.close(2)
    expect(host.exitFullScreen).toHaveBeenCalledTimes(1)
  })

  it('lets only the page on screen, or a popup, go full screen', () => {
    const { tabs, view, other } = watching()
    const allowed = (wc: unknown) => tabs.canGoFullScreen(wc as never)
    expect(allowed(view.webContents)).toBe(true)
    expect(allowed(other.webContents)).toBe(false)
    expect(allowed(new FakeWebContents())).toBe(true)
    other.webContents.emit('enter-html-full-screen')
    expect(other.webContents.executeJavaScriptInIsolatedWorld).toHaveBeenCalledTimes(1)
    expect(view.setBounds).toHaveBeenLastCalledWith(whole)
    tabs.setArea(null)
    expect(allowed(view.webContents)).toBe(false)
  })
})

describe('page shortcuts', () => {
  const state = (tabs: TabManager, id = 1) => tabs.snapshot().tabs.find((t) => t.id === id)!
  const urls = (tabs: TabManager, id = 1) => state(tabs, id).pages.map((p) => p.url)
  const activeUrl = (tabs: TabManager) => state(tabs).url

  it('Ctrl+Tab and Ctrl+Shift+Tab go round the pages', () => {
    const { tabs } = setup()
    tabs.open(1)
    expect(tabs.runPageShortcut(1, 'nextPage')).toBe(false)
    tabs.openPage(1, 'https://a.vn/', true)
    tabs.openPage(1, 'https://b.vn/', true)
    expect(tabs.runPageShortcut(1, 'nextPage')).toBe(true)
    expect(activeUrl(tabs)).toBe('https://a.vn/')
    tabs.runPageShortcut(1, 'nextPage')
    tabs.runPageShortcut(1, 'nextPage')
    expect(activeUrl(tabs)).toBe('https://www.facebook.com/')
    tabs.runPageShortcut(1, 'previousPage')
    expect(activeUrl(tabs)).toBe('https://b.vn/')
  })

  it('Ctrl+W closes the active page but never the home page or the browser', () => {
    const { tabs, onClosed } = setup()
    tabs.open(1)
    tabs.openPage(1, 'https://a.vn/')
    expect(tabs.runPageShortcut(1, 'closePage')).toBe(true)
    expect(urls(tabs)).toEqual(['https://www.facebook.com/'])
    expect(tabs.runPageShortcut(1, 'closePage')).toBe(false)
    expect(tabs.has(1)).toBe(true)
    expect(onClosed).not.toHaveBeenCalled()
  })

  it('Ctrl+T opens Google even when the account has 10 pages, and Ctrl+W closes it unless used', () => {
    const { tabs } = setup()
    tabs.open(1)
    for (let n = 2; n <= 10; n++) tabs.openPage(1, `https://x.vn/${n}`)
    expect(tabs.runPageShortcut(1, 'newPage')).toBe(true)
    expect(tabs.snapshot().activeId).toBe(-2)
    expect(tabs.runPageShortcut(-2, 'closePage')).toBe(true)
    expect(tabs.has(-2)).toBe(false)
    expect(tabs.snapshot().activeId).toBe(1)
    expect(activeUrl(tabs)).toBe('https://x.vn/10')
    // Đã vào trang khác: có thể đã đăng nhập, chỉ đóng bằng nút.
    const used = tabs.openNewTab(1)
    tabs.navigate(used, 'https://www.facebook.com/')
    expect(tabs.runPageShortcut(used, 'closePage')).toBe(false)
    expect(tabs.has(used)).toBe(true)
  })

  it('Ctrl+Shift+T reopens closed pages at their old place, newest first', () => {
    const { tabs } = setup()
    tabs.open(1)
    const a = tabs.openPage(1, 'https://a.vn/')
    const b = tabs.openPage(1, 'https://b.vn/')
    tabs.openPage(1, 'https://c.vn/')
    tabs.closePage(1, a)
    tabs.closePage(1, b)
    expect(tabs.runPageShortcut(1, 'reopenPage')).toBe(true)
    expect(activeUrl(tabs)).toBe('https://b.vn/')
    tabs.runPageShortcut(1, 'reopenPage')
    expect(urls(tabs)).toEqual([
      'https://www.facebook.com/',
      'https://a.vn/',
      'https://b.vn/',
      'https://c.vn/',
    ])
    expect(tabs.runPageShortcut(1, 'reopenPage')).toBe(false)
  })

  it('keeps the closed page for later when 10 pages are open', () => {
    const { tabs } = setup()
    tabs.open(1)
    tabs.closePage(1, tabs.openPage(1, 'https://a.vn/'))
    let last = 0
    for (let n = 2; n <= 10; n++) last = tabs.openPage(1, `https://x.vn/${n}`)
    expect(tabs.reopenPage(1)).toBeNull()
    tabs.closePage(1, last)
    tabs.runPageShortcut(1, 'reopenPage')
    tabs.closePage(1, state(tabs).activePageId)
    tabs.runPageShortcut(1, 'reopenPage')
    expect(activeUrl(tabs)).toBe('https://x.vn/10')
  })

  it('Alt+Left and Alt+Right move in the history of the active page, only when there is one', () => {
    const { tabs, views } = setup()
    tabs.open(1)
    const history = views[0]!.webContents.navigationHistory
    expect(tabs.runPageShortcut(1, 'goBack')).toBe(true)
    expect(history.goBack).toHaveBeenCalledTimes(1)
    expect(tabs.runPageShortcut(1, 'goForward')).toBe(false)
    history.canGoForward.mockReturnValue(true)
    expect(tabs.runPageShortcut(1, 'goForward')).toBe(true)
    history.canGoBack.mockReturnValue(false)
    expect(tabs.runPageShortcut(1, 'goBack')).toBe(false)
    expect(history.goBack).toHaveBeenCalledTimes(1)
  })

  it('reloads the active page, without the cache for a hard reload', () => {
    const { tabs, views } = setup()
    tabs.open(1)
    tabs.openPage(1, 'https://a.vn/')
    const [home, page] = views.map((v) => v.webContents)
    expect(tabs.runPageShortcut(1, 'reload')).toBe(true)
    expect(page!.reload).toHaveBeenCalledTimes(1)
    expect(tabs.runPageShortcut(1, 'hardReload')).toBe(true)
    expect(page!.reloadIgnoringCache).toHaveBeenCalledTimes(1)
    expect(page!.reload).toHaveBeenCalledTimes(1)
    expect(home!.reload).not.toHaveBeenCalled()
  })

  it('Alt+Home loads the home address in the active page', () => {
    const { tabs } = setup()
    tabs.open(1)
    tabs.openPage(1, 'https://a.vn/')
    expect(tabs.runPageShortcut(1, 'goHome')).toBe(true)
    expect(urls(tabs)).toEqual(['https://www.facebook.com/', 'https://www.facebook.com/'])
    expect(state(tabs).pages[1]!.id).toBe(state(tabs).activePageId)
  })

  it('Ctrl+1 to Ctrl+8 pick a page by its place, Ctrl+9 the last one', () => {
    const { tabs } = setup()
    tabs.open(1)
    for (const host of ['a', 'b', 'c']) tabs.openPage(1, `https://${host}.vn/`, true)
    expect(tabs.runPageShortcut(1, 'page3')).toBe(true)
    expect(activeUrl(tabs)).toBe('https://b.vn/')
    expect(tabs.runPageShortcut(1, 'lastPage')).toBe(true)
    expect(activeUrl(tabs)).toBe('https://c.vn/')
    expect(tabs.runPageShortcut(1, 'page5')).toBe(false)
    expect(activeUrl(tabs)).toBe('https://c.vn/')
    expect(tabs.runPageShortcut(1, 'page1')).toBe(true)
    expect(activeUrl(tabs)).toBe('https://www.facebook.com/')
  })

  it('forgets closed pages with their browser, so another account never gets them', () => {
    const { tabs } = setup()
    tabs.open(1)
    tabs.closePage(1, tabs.openPage(1, 'https://a.vn/'))
    tabs.close(1)
    tabs.open(1)
    expect(tabs.runPageShortcut(1, 'reopenPage')).toBe(false)
    tabs.closePage(1, tabs.openPage(1, 'https://a.vn/'))
    tabs.switchAccount(1, 2)
    expect(tabs.runPageShortcut(2, 'reopenPage')).toBe(false)
    tabs.switchAccount(2, 1)
    expect(tabs.runPageShortcut(1, 'reopenPage')).toBe(false)
  })
})

describe('several accounts in one browser', () => {
  /** Trình duyệt 1: tài khoản 1 (trang chủ, một trang phụ) rồi tài khoản 2. Đang xem trang phụ của 1. */
  function shared() {
    const s = setup()
    const { tabs } = s
    tabs.setArea({ x: 0, y: 0, width: 800, height: 600 })
    tabs.open(1)
    const sub = tabs.openPage(1, 'https://www.facebook.com/messages')
    tabs.openIn(2, 1)
    tabs.showPage(1, sub)
    /** Dải tab: tài khoản của từng tab. */
    const strip = (): number[] => {
      const { tabs: open, pageOrder } = tabs.snapshot()
      return pageOrder.map((id) => open.find((t) => t.pages.some((p) => p.id === id))!.id)
    }
    const page = (id: number, index = 0): number =>
      tabs.snapshot().tabs.find((t) => t.id === id)!.pages[index]!.id
    const now = () => {
      const { tabs: open, activeId } = tabs.snapshot()
      return [activeId, open.find((t) => t.id === activeId)?.activePageId]
    }
    return { ...s, sub, strip, page, now }
  }

  it('puts an account in the browser being viewed, in its own partition', () => {
    const { tabs, views, strip } = shared()
    expect(tabs.snapshot().tabs.map((t) => [t.id, t.slot])).toEqual([
      [1, 1],
      [2, 1],
    ])
    expect(strip()).toEqual([1, 1, 2])
    expect(views.at(-1)!.partition).toBe(`persist:acc-${UID2}`)
    tabs.open(3)
    expect(tabs.snapshot().tabs.at(-1)!.slot).toBe(2)
  })

  it('moves an account that is open elsewhere, without loading it again', () => {
    const { tabs, views, strip, now } = shared()
    tabs.open(3)
    const count = views.length
    tabs.openIn(3, 1)
    expect(views).toHaveLength(count)
    expect(strip()).toEqual([1, 1, 2, 3])
    expect(now()[0]).toBe(3)
    // Số 2 trống trở lại.
    tabs.open(-1)
    expect(tabs.snapshot().tabs.at(-1)!.slot).toBe(2)
  })

  it('can add an account without taking the screen', () => {
    const { tabs, strip } = shared()
    tabs.openIn(3, 1, true)
    expect(strip()).toEqual([1, 1, 2, 3])
    expect(tabs.snapshot().activeId).toBe(1)
  })

  it('shows only the page of the tab that was clicked', () => {
    const { tabs, views, page } = shared()
    tabs.showPage(2, page(2))
    expect(views.map((v) => v.setVisible.mock.lastCall![0] as boolean)).toEqual([
      false,
      false,
      true,
    ])
    expect(tabs.snapshot().tabs.map((t) => t.status)).toEqual(['running', 'active'])
    // Tài khoản không xem vẫn ngủ được riêng.
    tabs.sleep(1)
    expect(tabs.snapshot().tabs.map((t) => t.status)).toEqual(['sleeping', 'active'])
  })

  it('changes the account of the viewed tab only, at the same place', () => {
    const { tabs, strip, views, page } = shared()
    const home = page(1)
    tabs.switchAccount(1, 3)
    expect(strip()).toEqual([1, 3, 2])
    expect(tabs.snapshot().activeId).toBe(3)
    expect(
      tabs
        .snapshot()
        .tabs.find((t) => t.id === 1)!
        .pages.map((p) => p.id),
    ).toEqual([home])
    expect(views[1]!.webContents.close).toHaveBeenCalled()
    expect(views[0]!.webContents.close).not.toHaveBeenCalled()
  })

  it('makes the next tab the main one when the main tab changes account', () => {
    const { tabs, strip, page, sub, onClosed } = shared()
    tabs.showPage(1, page(1))
    tabs.switchAccount(1, 3)
    expect(strip()).toEqual([3, 1, 2])
    const left = tabs.snapshot().tabs.find((t) => t.id === 1)!
    expect(left.pages).toMatchObject([{ id: sub, home: true }])
    expect(left.activePageId).toBe(sub)
    expect(onClosed).not.toHaveBeenCalled()
  })

  it('goes to the tab of an account that is already in this browser', () => {
    const { tabs, strip, now, page } = shared()
    tabs.switchAccount(1, 2)
    expect(strip()).toEqual([1, 1, 2])
    expect(now()).toEqual([2, page(2)])
  })

  it('names a browser until it closes', () => {
    const { tabs } = shared()
    expect(tabs.snapshot().browserNames).toBeUndefined()
    tabs.renameBrowser(2, 'Bán hàng')
    expect(tabs.snapshot().browserNames).toEqual({ 1: 'Bán hàng' })
    // Đổi tài khoản, bớt tài khoản: vẫn là trình duyệt đó.
    tabs.close(1)
    tabs.switchAccount(2, 1)
    expect(tabs.snapshot().browserNames).toEqual({ 1: 'Bán hàng' })
    tabs.renameBrowser(1, '')
    expect(tabs.snapshot().browserNames).toBeUndefined()
    tabs.renameBrowser(1, 'Cũ')
    tabs.close(1)
    tabs.open(1)
    expect(tabs.snapshot().browserNames).toBeUndefined()
    expect(() => tabs.renameBrowser(2, 'x')).toThrow()
  })

  it('adds a new tab at the end, and keeps links with the account of their page', () => {
    const { tabs, views, strip } = shared()
    tabs.runPageShortcut(1, 'newPage')
    expect(strip()).toEqual([1, 1, 2, -2])
    tabs.openPage(1, 'https://www.facebook.com/link')
    expect(strip()).toEqual([1, 1, 2, -2, 1])
    expect(views.at(-1)!.partition).toBe(`persist:acc-${UID1}`)
  })

  it('walks through every tab of the browser with the keyboard', () => {
    const { tabs, now, page, sub } = shared()
    tabs.runPageShortcut(1, 'nextPage')
    expect(now()).toEqual([2, page(2)])
    tabs.runPageShortcut(2, 'nextPage')
    expect(now()).toEqual([1, page(1)])
    tabs.runPageShortcut(1, 'previousPage')
    expect(now()).toEqual([2, page(2)])
    tabs.runPageShortcut(2, 'page2')
    expect(now()).toEqual([1, sub])
    tabs.runPageShortcut(1, 'lastPage')
    expect(now()).toEqual([2, page(2)])
    expect(tabs.runPageShortcut(2, 'page4')).toBe(false)
  })

  it('closes the last tab of an account and brings it back at the same place', () => {
    const { tabs, strip, now, page, sub, onClosed, views } = shared()
    tabs.showPage(2, page(2))
    expect(tabs.runPageShortcut(2, 'closePage')).toBe(true)
    expect(onClosed.mock.calls).toEqual([[2]])
    expect(strip()).toEqual([1, 1])
    expect(now()).toEqual([1, sub])
    expect(tabs.runPageShortcut(1, 'reopenPage')).toBe(true)
    expect(strip()).toEqual([1, 1, 2])
    expect(now()[0]).toBe(2)
    expect(views.at(-1)!.partition).toBe(`persist:acc-${UID2}`)
  })

  it('refuses to close a main tab that still has others, or the last tab of the browser', () => {
    const { tabs, page } = shared()
    expect(tabs.closeInStrip(1, page(1))).toBe(false)
    tabs.close(2)
    tabs.closePage(1, page(1, 1))
    expect(tabs.closeInStrip(1, page(1))).toBe(false)
    expect(tabs.has(1)).toBe(true)
  })

  it('does not close an empty browser with the keyboard: its login would be lost', () => {
    const { tabs, page } = shared()
    tabs.openIn(-1, 1)
    expect(tabs.runPageShortcut(-1, 'closePage')).toBe(false)
    expect(tabs.closeInStrip(-1, page(-1))).toBe(true)
    expect(tabs.runPageShortcut(tabs.snapshot().activeId!, 'reopenPage')).toBe(false)
  })

  it('goes to the tab before the closed one, whoever owns it', () => {
    const { tabs, now, page } = shared()
    const last = tabs.openPage(1, 'https://www.facebook.com/shop')
    tabs.showPage(1, last)
    tabs.closePage(1, last)
    expect(now()).toEqual([2, page(2)])
  })

  it('stays in the browser when one of its accounts closes', () => {
    const { tabs, now, page } = shared()
    tabs.open(3)
    tabs.activate(1)
    tabs.close(1)
    expect(now()).toEqual([2, page(2)])
    expect(tabs.snapshot().tabs.map((t) => t.slot)).toEqual([1, 2])
  })

  it('reopens closed tabs of the browser in turn, each with its own account', () => {
    const { tabs, strip, page, sub } = shared()
    tabs.closeInStrip(2, page(2))
    tabs.closeInStrip(1, sub)
    tabs.runPageShortcut(1, 'reopenPage')
    expect(strip()).toEqual([1, 1])
    tabs.runPageShortcut(1, 'reopenPage')
    expect(strip()).toEqual([1, 1, 2])
    // AI chỉ mở lại được trang của đúng tài khoản nó gọi.
    tabs.closePage(1, page(1, 1))
    expect(tabs.reopenPage(2)).toBeNull()
  })

  it('restores the same tabs in the same order, renumbering pages that clash', () => {
    const { tabs } = shared()
    tabs.runPageShortcut(1, 'newPage')
    const before = tabs.snapshot()
    const { tabs: next } = setup()
    for (const t of before.tabs) next.restore(t.id, t.pages, t.activePageId, t.slot)
    next.arrange(before.pageOrder)
    expect(next.snapshot().pageOrder).toEqual(before.pageOrder)
    next.restore(3, [{ id: 1, home: true, url: 'https://x.vn/', title: '' }], 1, 1)
    const added = next.snapshot().tabs.at(-1)!
    expect(added.activePageId).toBe(added.pages[0]!.id)
    expect(new Set(next.snapshot().pageOrder).size).toBe(before.pageOrder.length + 1)
  })
})
