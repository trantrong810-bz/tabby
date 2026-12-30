// Nối theme (main/theme.ts) với Electron: màu cửa sổ, báo các trang giao diện của Tabby.
import { nativeTheme, type BrowserWindow, type WebContentsView } from 'electron'
import { IPC_EVENTS } from '../shared/ipc-contract'
import { WINDOW_COLORS } from '../shared/theme'
import { ThemeController } from './theme'
import { titleBarOverlay } from './window-options'

export interface ThemeTarget {
  win: BrowserWindow
  /** Các trang giao diện nổi trên cửa sổ. Không duyệt mọi cửa sổ: trang ẩn đọc Muse cũng là cửa sổ. */
  pages(): WebContentsView[]
  quitting(): boolean
}

export interface ThemeSetup {
  theme: ThemeController
  /** Từ giờ đổi theme thì đổi màu cửa sổ này và báo các trang. */
  attach(target: ThemeTarget): void
}

/** Áp theme ngay, trước khi tạo cửa sổ, để không nháy màu lúc mở (docs/plans/theme.md). */
export function setupTheme(settings: {
  get(key: string): string | null
  set(key: string, value: string): void
}): ThemeSetup {
  const targets: ThemeTarget[] = []
  const theme = new ThemeController({
    read: () => settings.get('theme'),
    write: (choice) => settings.set('theme', choice),
    systemDark: () => nativeTheme.shouldUseDarkColors,
    setSource: (source) => {
      nativeTheme.themeSource = source
    },
    publish: (state) => {
      for (const target of targets) {
        const { win } = target
        if (target.quitting() || win.isDestroyed()) continue
        if (process.platform !== 'darwin') win.setTitleBarOverlay(titleBarOverlay(state.theme))
        win.setBackgroundColor(WINDOW_COLORS[state.theme].background)
        for (const wc of [win.webContents, ...target.pages().map((view) => view.webContents)])
          if (!wc.isDestroyed()) wc.send(IPC_EVENTS.themeChanged, state)
      }
    },
  })
  theme.start()
  nativeTheme.on('updated', () => theme.systemChanged())
  return { theme, attach: (target) => void targets.push(target) }
}
