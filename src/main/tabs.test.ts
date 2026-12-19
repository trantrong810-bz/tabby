import { EventEmitter } from 'node:events'
import { describe, expect, it, vi } from 'vitest'
import { NotFoundError } from '../shared/ipc-contract'
import { secureWebContents, TabManager, TabUnloadedError, type TabView } from './tabs'

const UID1 = '11111111-1111-4111-8111-111111111111'
const UID2 = '22222222-2222-4222-8222-222222222222'

class FakeWebContents extends EventEmitter {
  url = ''
  openHandler: ((d: { url: string }) => unknown) | null = null
  loadURL = vi.fn((url: string) => {
    this.url = url
    return Promise.resolve()
  })
  close = vi.fn()
  reload = vi.fn()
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
  setWindowOpenHandler(fn: (d: { url: string }) => unknown) {
    this.openHandler = fn
  }
}

function fakeView(partition: string) {
  return {
    partition,
    webContents: new FakeWebContents(),
    setBounds: vi.fn(),
    setVisible: vi.fn(),
  }
}

function setup() {
  const onFavicon = vi.fn()
  const views: ReturnType<typeof fakeView>[] = []
  const host = { addView: vi.fn(), removeView: vi.fn(), publish: vi.fn() }
  const accounts: Record<number, { uid: string; homeUrl: string }> = {
    1: { uid: UID1, homeUrl: 'https://www.facebook.com/' },
    2: { uid: UID2, homeUrl: 'https://muse.ai/' },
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
  })
  return { tabs, views, host, onFavicon }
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

  it('captures only the tab on screen and refuses hidden ones without touching them', async () => {
    const { tabs, views } = setup()
    tabs.open(1)
    tabs.open(2)
    const shoot = vi.fn(() => Promise.resolve('png'))
    await expect(tabs.capture(2, shoot)).rejects.toThrow(/not on screen/)
    tabs.setArea({ x: 0, y: 0, width: 500, height: 400 })
    await expect(tabs.capture(1, shoot)).rejects.toThrow(/not on screen/)
    expect(shoot).not.toHaveBeenCalled()
    expect(await tabs.capture(2, shoot)).toBe('png')
    expect(shoot).toHaveBeenCalledWith(views[1]!.webContents)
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
    expect(tabs.snapshot()).toEqual({ tabs: [], activeId: null })
  })

  it('publishes a snapshot with page state on page events', () => {
    const { tabs, views, host } = setup()
    tabs.open(1)
    host.publish.mockClear()
    views[0]!.webContents.emit('page-title-updated')
    expect(host.publish).toHaveBeenCalledWith({
      activeId: 1,
      tabs: [
        {
          id: 1,
          url: 'https://www.facebook.com/',
          title: 'Title',
          status: 'active' as const,
          loading: false,
          canGoBack: true,
          canGoForward: false,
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
    const host = { addView: vi.fn(), removeView: vi.fn(), publish: vi.fn() }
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
