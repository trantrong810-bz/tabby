// Dựng view cho một trang của tab: khóa trang, nối sự kiện, áp proxy rồi mới tải. CHỈ CLAUDE sửa file này.
import { rememberFailedLoad } from './tab-pages'
import { secureWebContents, type OpenPageHandler } from './tab-security'
import type { TabManagerDeps, TabView } from './tab-types'

const STATE_EVENTS = [
  'did-start-loading',
  'did-stop-loading',
  'did-navigate',
  'did-navigate-in-page',
  'page-title-updated',
] as const

export interface PageHandlers {
  /** Link "tab mới" trong trang. */
  openPage: OpenPageHandler
  /** Trạng thái trang đổi (đang tải, địa chỉ, tiêu đề). */
  changed(): void
  /** Ctrl + lăn chuột trên trang. */
  zoom(view: TabView, direction: 'in' | 'out'): void
  enteredFullScreen(view: TabView): void
  leftFullScreen(view: TabView): void
}

/** Tạo view đã khóa và nối sự kiện. `load` áp proxy rồi mới tải địa chỉ đầu tiên. */
export function createPageView(
  deps: TabManagerDeps,
  accountId: number,
  partition: string,
  handlers: PageHandlers,
): { view: TabView; load: (url: string) => void } {
  const view = deps.createView(partition)
  secureWebContents(view.webContents, partition, handlers.openPage)
  deps.watchMenu?.(view.webContents, partition, handlers.openPage)
  for (const name of STATE_EVENTS) {
    view.webContents.on(name as 'did-start-loading', () => handlers.changed())
  }
  view.webContents.on('page-favicon-updated', (_event, favicons: string[]) => {
    deps.onFavicon?.(accountId, favicons)
  })
  view.webContents.on('did-navigate', (_event, url: string) => {
    // Trang mới (có thể khác host): áp mức zoom đã nhớ cho host đó.
    if (deps.zoom) view.webContents.setZoomFactor(deps.zoom.get(url))
    deps.onVisit?.(accountId, url, view.webContents.getTitle())
  })
  // Ctrl + lăn chuột: Electron chỉ báo sự kiện, app tự đổi mức zoom.
  view.webContents.on('zoom-changed', (_event, direction: 'in' | 'out') => {
    handlers.zoom(view, direction === 'in' ? 'in' : 'out')
  })
  view.webContents.on('did-navigate-in-page', (_event, url: string, isMainFrame: boolean) => {
    if (isMainFrame) deps.onVisit?.(accountId, url, view.webContents.getTitle())
  })
  view.webContents.on('page-title-updated', (_event, title: string) => {
    deps.onTitle?.(accountId, view.webContents.getURL(), title)
  })
  const wc = view.webContents
  const showFailure = (code: number, reason: string, url: string): void => {
    const replacement = deps.failedLoadPage?.(partition, code, url)
    if (!replacement) return
    rememberFailedLoad(wc, url, reason)
    wc.loadURL(replacement).catch(() => undefined)
  }
  wc.on(
    'did-fail-load',
    (_event, code: number, reason: string, url: string, isMainFrame: boolean) => {
      if (isMainFrame) showFailure(code, reason, url)
    },
  )
  wc.on('enter-html-full-screen', () => handlers.enteredFullScreen(view))
  wc.on('leave-html-full-screen', () => handlers.leftFullScreen(view))
  const load = (url: string): void => {
    const start = (): void => {
      wc.loadURL(url).catch(() => undefined)
    }
    if (deps.prepareLoad) {
      // ERR_PROXY_CONNECTION_FAILED: chưa áp được proxy thì coi như proxy lỗi.
      deps
        .prepareLoad(partition, wc)
        .then(start, () => showFailure(-130, 'ERR_PROXY_CONNECTION_FAILED', url))
    } else start()
  }
  return { view, load }
}
