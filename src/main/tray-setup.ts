// Nối tray.ts với Electron: Tray, menu, tự chạy cùng Windows (docs/plans/khay-he-thong.md).
import { app, Menu, nativeImage, Tray, type BrowserWindow } from 'electron'
import type { UpdateState } from '../shared/types'
import type { Startup } from './startup'
import type { Toasts } from './toasts'
import { BackgroundMode, trayMenu, trayNotice, type TrayAction, type TrayNotice } from './tray'

/** Cờ của lệnh tự chạy cùng Windows (app.setLoginItemSettings). */
export const STARTUP_FLAG = '--startup'

export interface TraySetupDeps {
  win: BrowserWindow
  icon: string // đường dẫn ảnh
  settings: { get(key: string): string | null; set(key: string, value: string): void }
  startup: Startup
  toasts: Toasts
  language(): 'vi' | 'en'
  showWindow(): void
  canLock(): boolean
  lock(): void
  updates: { state(): UpdateState; install(): void }
}

export interface TraySetup {
  /** Giữ tham chiếu: icon bị dọn khỏi bộ nhớ thì biến mất khỏi khay. */
  tray: Tray
  background: BackgroundMode
  notify: (kind: TrayNotice) => void
}

export function setupTray(deps: TraySetupDeps): TraySetup {
  const { win, settings, startup, updates } = deps
  const showWindow = (): void => deps.showWindow()
  // Khay hệ thống (docs/plans/khay-he-thong.md): X thu xuống khay, thoát hẳn ở menu của icon.
  const notifyTray = (kind: TrayNotice): void => {
    deps.toasts.show(trayNotice(kind, deps.language()), showWindow)
  }
  const loginItem = { path: process.execPath, args: [STARTUP_FLAG] }
  const background = new BackgroundMode({
    read: (key) => settings.get(key),
    write: (key, value) => settings.set(key, value),
    notify: notifyTray,
    startup,
    loginItem: {
      get: () => {
        // Chạy từ mã nguồn thì execPath là Electron, không phải Tabby.
        if (!app.isPackaged || process.platform !== 'win32') return null
        const item = app.getLoginItemSettings(loginItem)
        // Tắt trong Task Manager: khóa vẫn còn nhưng Windows không chạy.
        return item.openAtLogin && item.executableWillLaunchAtLogin
      },
      set: (enabled) => app.setLoginItemSettings({ ...loginItem, openAtLogin: enabled, enabled }),
    },
  })
  // Thoát thật (menu khay, cài bản mới, Windows tắt máy): X không được giữ app lại.
  app.on('before-quit', () => background.allowQuit())
  win.on('session-end', () => {
    background.allowQuit()
    startup.flush()
  })
  const trayActions: Record<TrayAction, () => void> = {
    open: showWindow,
    lock: () => deps.lock(),
    update: () => updates.install(),
    quit: () => app.quit(),
  }
  const tray = new Tray(nativeImage.createFromPath(deps.icon))
  tray.setToolTip('Tabby')
  tray.on('click', showWindow)
  tray.on('right-click', () => {
    const update = updates.state()
    const items = trayMenu(
      {
        canLock: deps.canLock(),
        updateVersion: update.status === 'downloaded' ? update.version : null,
      },
      deps.language(),
    )
    tray.popUpContextMenu(
      Menu.buildFromTemplate(
        items.map((item) =>
          item === 'separator'
            ? { type: 'separator' }
            : { label: item.label, click: trayActions[item.action] },
        ),
      ),
    )
  })
  return { tray, background, notify: notifyTray }
}
