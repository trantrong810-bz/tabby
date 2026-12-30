// Khung app: cửa sổ, theme, phím tắt, con trỏ bàn phím và các lớp nổi trên trang web. Thứ tự từ dưới lên:
// trang web, dấu hiệu AI, lớp khóa.
import type { BrowserWindow, WebContents, WebContentsView } from 'electron'
import { createAppWindow, createOverlayPage, preloadFile, type AppWindow } from './app-window'
import { setupAiOverlay, type AiOverlaySetup } from './ai-overlay-setup'
import type { PageKeysController } from './ipc/types'
import { setupLock, type LockSetup } from './lock-setup'
import { setupPageKeys } from './page-keys'
import type { PageMenu } from './page-menu-setup'
import { setupShortcuts } from './shortcuts-setup'
import type { TabManager } from './tabs'
import type { ThemeController } from './theme'
import { setupTheme } from './theme-setup'
import { createAiOverlayWebPreferences, createLockOverlayWebPreferences } from './window-options'

export interface AppShellDeps {
  settings: { get(key: string): string | null; set(key: string, value: string): void }
  /** Windows tự mở app: chỉ có icon ở khay, không bật cửa sổ. */
  hidden: boolean
  tabs(): TabManager
  unlocked(): boolean
  pageCommand: PageMenu['command']
  /** Tên của trình duyệt cho dấu hiệu AI ('' = "Trống"); null nếu không còn. */
  nameOf(browserId: number): string | null
  quitting(): boolean
}

export interface AppShell extends AppWindow {
  readonly win: BrowserWindow
  theme: ThemeController
  lock: LockSetup
  ai: AiOverlaySetup
  pageKeys: PageKeysController
  /** Trang web vừa tạo: con trỏ bàn phím, phím tắt. */
  watchPage(wc: WebContents): void
  /** Vừa chèn trang web lên trên cùng: đưa các lớp nổi lên lại. */
  raiseLayers(): void
  /** Vùng nội dung cửa sổ đổi cỡ. */
  resized(): void
}

export function createAppShell(deps: AppShellDeps): AppShell {
  const themeSetup = setupTheme(deps.settings)
  const { theme } = themeSetup
  const appWindow = createAppWindow(theme.state().theme, deps.hidden)
  const { win, area } = appWindow
  const quitting = (): boolean => deps.quitting()
  const tabs = (): TabManager => deps.tabs()
  const shortcuts = setupShortcuts({
    win,
    tabs,
    unlocked: () => deps.unlocked(),
    pageCommand: (command, window) => deps.pageCommand(command, window),
  })
  const createPage = (...page: Parameters<typeof createOverlayPage>): WebContentsView => {
    const view = createOverlayPage(...page)
    shortcuts.watch(view.webContents)
    return view
  }
  const lock = setupLock({
    win,
    area,
    createPage: () => createPage('lock', createLockOverlayWebPreferences(preloadFile)),
    visiblePage: () => tabs().visiblePage(),
  })
  const pageKeys = setupPageKeys({ win, tabs, covered: () => lock.overlay.shown })
  win.on('focus', () => {
    lock.overlay.windowFocused()
    pageKeys.focus.windowFocused()
  })
  const ai = setupAiOverlay({
    win,
    area,
    createPage: (part) => createPage(`ai-${part}`, createAiOverlayWebPreferences(preloadFile)),
    raiseLock: () => lock.overlay.raise(),
    tabs,
    nameOf: (id) => deps.nameOf(id),
    quitting,
  })
  themeSetup.attach({ win, pages: () => [...lock.pages(), ...ai.pages()], quitting })
  return {
    ...appWindow,
    theme,
    lock,
    ai,
    pageKeys: pageKeys.controller,
    watchPage: (wc) => {
      pageKeys.focus.watch(wc)
      shortcuts.watchTab(wc)
    },
    // Tab mở trong lúc khóa (luôn chạy, luân phiên) không được nằm trên lớp khóa.
    raiseLayers: () => {
      ai.raise()
      lock.overlay.raise()
    },
    resized: () => {
      lock.overlay.resize()
      ai.refresh()
    },
  }
}
