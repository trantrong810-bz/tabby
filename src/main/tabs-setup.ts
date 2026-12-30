// Nối TabManager với Electron: tạo trang trong phiên riêng của tài khoản, đặt vào cửa sổ, chờ proxy và
// cookie trước khi tải. CHỈ CLAUDE sửa: phiên đăng nhập, quyền của trang, proxy.
import { WebContentsView, type BrowserWindow, type WebContents } from 'electron'
import type { ProxyServer, Rect, TabsSnapshot } from '../shared/types'
import type { BlankSetup } from './blank-setup'
import type { BrowserLookup } from './browser-lookup'
import { createFreezer } from './freeze'
import { guardGoogleSignIn, type SignInTarget } from './google-signin'
import { loadErrorPage } from './load-error-page'
import type { PageHistory } from './page-history'
import type { PageMenu } from './page-menu-setup'
import { createPageMirror } from './page-mirror'
import { PROXY_ERROR_CODES, type ProxyManager } from './proxies'
import { proxyErrorPage } from './proxy-error-page'
import { TabManager } from './tabs'
import { createTabWebPreferences } from './window-options'
import { ZoomStore } from './zoom'

export interface TabsSetupDeps {
  win: BrowserWindow
  area(): Rect
  settings: {
    get(key: string): string | null
    set(key: string, value: string): void
    delete(key: string): void
  }
  blanks: BlankSetup
  browsers: BrowserLookup
  proxies: { manager: ProxyManager; of(browserId: number): ProxyServer | null }
  history: Pick<PageHistory, 'record' | 'setTitle'>
  /** Cài quyền, tải file, lưu cookie cho phiên; gọi trước khi tạo trang. */
  setupPartition(partition: string): void
  /** Trang web vừa tạo: phím tắt, con trỏ bàn phím. */
  watchPage(wc: WebContents): void
  /** Menu chuột phải của trang. */
  watchMenu: PageMenu['watch']
  language(): 'vi' | 'en'
  /** Đang tắt app: đóng tab nhưng giữ trình duyệt "Trống" cho lần sau. */
  quitting(): boolean
  /** Vừa chèn trang web lên trên cùng: đưa dấu hiệu AI, lớp khóa lên lại. */
  onAdded(): void
  onLayout(): void
  /** Vùng nội dung cửa sổ đổi cỡ. */
  onResized(): void
  onClosed(browserId: number): void
  /** Proxy của trang vừa không kết nối được. */
  onProxyFailed(proxyId: number): void
  onFavicon(accountId: number, urls: string[]): void
  publish(snapshot: TabsSnapshot): void
}

export function setupTabs(deps: TabsSetupDeps): TabManager {
  const { win, settings, blanks: blankSetup, browsers, proxies, history } = deps
  const { blanks } = blankSetup
  const freezer = createFreezer((message, error) => console.error(`[tabs] ${message}`, error))
  const createView = (partition: string): WebContentsView => {
    deps.setupPartition(partition)
    const view = new WebContentsView({ webPreferences: createTabWebPreferences(partition) })
    // Trang đăng nhập Google (kể cả trong popup "Đăng nhập bằng Google"): xưng Firefox.
    const guard = (wc: SignInTarget): void => {
      guardGoogleSignIn(wc, {
        osPlatform: process.platform,
        log: (message, error) => console.error(`[tabs] ${message}`, error),
      })
    }
    guard(view.webContents)
    view.webContents.on('did-create-window', (child) => {
      guard(child.webContents)
      child.webContents.on('did-create-window', (grandchild) => guard(grandchild.webContents))
    })
    deps.watchPage(view.webContents)
    return view
  }
  const tabs = new TabManager({
    // Mức zoom trang theo tên miền (Ctrl + lăn chuột, Ctrl + =/−/0), lưu trong bảng settings.
    zoom: new ZoomStore({
      read: () => settings.get('pageZoom'),
      write: (value) =>
        value === null ? settings.delete('pageZoom') : settings.set('pageZoom', value),
    }),
    prepareLoad: async (partition, wc) => {
      await blankSetup.ready(partition)
      await proxies.manager.prepare(partition, wc)
    },
    newBlank: () => blanks.create(null).id,
    blankState: (id) => blanks.state(id),
    pageSaves: (id, pages) => blanks.pageSaves(id, pages),
    savedIn: (accountId) => blanks.locate(accountId),
    onOpened: (id, resumed) => blankSetup.opened(id, resumed),
    onClosed: (id) => {
      deps.onClosed(id)
      if (!deps.quitting()) blankSetup.closed(id)
    },
    failedLoadPage: (partition, code, url) => {
      const browser = PROXY_ERROR_CODES.has(code) ? browsers.ofPartition(partition) : null
      const proxy = browser ? proxies.of(browser.id) : null
      if (!proxy) return loadErrorPage(url, code, deps.language())
      proxies.manager.failed(partition)
      deps.onProxyFailed(proxy.id)
      return proxyErrorPage(url, proxy.name, deps.language())
    },
    host: {
      addView: (view) => {
        win.contentView.addChildView(view as WebContentsView)
        deps.onAdded()
      },
      removeView: (view) => win.contentView.removeChildView(view as WebContentsView),
      publish: (snapshot) => {
        if (!deps.quitting())
          for (const tab of snapshot.tabs) blanks.remember(tab.id, tab.pages, tab.activePageId)
        deps.publish(snapshot)
      },
      onLayout: () => deps.onLayout(),
      fullArea: () => deps.area(),
      exitFullScreen: () => win.setFullScreen(false),
    },
    createView,
    watchMenu: deps.watchMenu,
    setFrozen: (wc, frozen) => void freezer(wc, frozen),
    resolveAccount: (browserId) => browsers.resolve(browserId),
    // Lịch sử gợi ý và icon loại đi theo tài khoản: trình duyệt "Trống" (id âm) không có.
    onFavicon: (accountId, urls) => {
      if (accountId > 0) deps.onFavicon(accountId, urls)
    },
    onVisit: (accountId, url, title) => {
      if (accountId > 0) history.record(accountId, url, title)
    },
    onTitle: (accountId, url, title) => {
      if (accountId > 0) history.setTitle(accountId, url, title)
    },
  })
  // Bảng chọn, hộp thoại che trang thì khung app chiếu trực tiếp trang đang xem (page-mirror.ts).
  const mirrorPage = createPageMirror({
    shellFrame: () => (win.isDestroyed() ? null : win.webContents.mainFrame),
    pageFrame: () => tabs.activeWebContents()?.mainFrame ?? null,
  })
  win.webContents.session.setDisplayMediaRequestHandler((request, callback) => {
    // null: Electron từ chối yêu cầu.
    callback(mirrorPage(request))
  })
  // Vùng nội dung đổi cỡ, kể cả khi chỉ thanh menu ẩn đi (lúc đó cửa sổ không phát 'resize').
  win.contentView.on('bounds-changed', () => {
    tabs.windowResized()
    deps.onResized()
  })
  return tabs
}
