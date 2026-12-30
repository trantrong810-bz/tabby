// Cửa sổ chính của app: tạo, đưa lên trước, gửi sự kiện cho giao diện.
import { BrowserWindow, WebContentsView, type WebContents, type WebPreferences } from 'electron'
import { join } from 'node:path'
import type { Rect } from '../shared/types'
import type { Theme } from '../shared/theme'
import { isAppUrl } from './app-url'
import { createMainWindowOptions } from './window-options'

export const rendererUrl = process.env['ELECTRON_RENDERER_URL']
export const rendererFile = join(import.meta.dirname, '../renderer/index.html')
export const preloadFile = join(import.meta.dirname, '../preload/index.cjs')

/** Trang giao diện của chính Tabby. */
export const isAppPage = (url: string): boolean => isAppUrl(url, rendererUrl, rendererFile)

/** Trang giao diện không mở cửa sổ mới và không đi sang trang khác. */
export function lockToAppPage(wc: WebContents): void {
  wc.setWindowOpenHandler(() => ({ action: 'deny' }))
  wc.on('will-navigate', (event, url) => {
    if (!isAppPage(url)) event.preventDefault()
  })
}

/** Trang giao diện của app trong một view riêng, nền trong suốt (lớp khóa, dấu hiệu AI). */
export function createOverlayPage(hash: string, webPreferences: WebPreferences): WebContentsView {
  const view = new WebContentsView({ webPreferences })
  view.setBackgroundColor('#00000000')
  lockToAppPage(view.webContents)
  if (rendererUrl) void view.webContents.loadURL(`${rendererUrl}#${hash}`)
  else void view.webContents.loadFile(rendererFile, { hash })
  return view
}

export interface AppWindow {
  readonly win: BrowserWindow
  /** Gửi sự kiện (`IPC_EVENTS`) cho giao diện; cửa sổ đã đóng thì bỏ qua. */
  send: (channel: string, ...args: unknown[]) => void
  /** Đưa cửa sổ lên trước, kể cả khi đang thu xuống khay. */
  show: () => void
  /** Toàn bộ vùng nội dung của cửa sổ (tọa độ trong cửa sổ). */
  area: () => Rect
}

/** `hidden`: Windows tự mở app, chỉ có icon ở khay, không bật cửa sổ. */
export function createAppWindow(theme: Theme, hidden: boolean): AppWindow {
  const win = new BrowserWindow(createMainWindowOptions(preloadFile, theme))
  if (!hidden) win.on('ready-to-show', () => win.show())
  lockToAppPage(win.webContents)
  if (rendererUrl) void win.loadURL(rendererUrl)
  else void win.loadFile(rendererFile)
  return {
    win,
    send: (channel, ...args) => {
      if (!win.isDestroyed()) win.webContents.send(channel, ...args)
    },
    show: () => {
      if (win.isDestroyed()) return
      if (win.isMinimized()) win.restore()
      win.show()
      win.focus()
    },
    area: () => {
      const [width = 0, height = 0] = win.getContentSize()
      return { x: 0, y: 0, width, height }
    },
  }
}
