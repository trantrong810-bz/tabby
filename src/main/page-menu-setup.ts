// Menu chuột phải trong trang web, lưu trang, in, xem mã nguồn (docs/plans/menu-chuot-phai-trong-trang.md).
// CHỈ CLAUDE sửa: mở cửa sổ trong phiên của tài khoản, đóng DevTools và mã nguồn khi khóa app.
import {
  BrowserWindow,
  clipboard,
  Menu,
  type ContextMenuParams,
  type MenuItemConstructorOptions,
  type WebContents,
} from 'electron'
import { stat } from 'node:fs/promises'
import type { Rect } from '../shared/types'
import type { DownloadItemLike } from './downloads'
import {
  pageFileName,
  pageMenu,
  searchUrl,
  translateUrl,
  type PageMenuAction,
  type PageMenuEntry,
} from './page-menu'
import { isWebUrl } from './partitions'
import { reloadWebContents } from './tab-pages'
import { secureWebContents, type OpenPageHandler } from './tab-security'
import { createPopupWindowOptions } from './window-options'

/** Việc làm được bằng phím, không cần chỗ bấm. */
export type PageCommand = 'savePage' | 'print' | 'viewSource'

export interface PageMenuDeps {
  win: BrowserWindow
  /** Trang đang hiện và vùng của nó trong cửa sổ chính. */
  visiblePage(): { webContents: WebContents; area: Rect } | null
  unlocked(): boolean
  language(): 'vi' | 'en'
  /** Đưa vào danh sách tải; danh sách chọn tên và nơi lưu (main/downloads.ts). */
  download(item: DownloadItemLike, partition: string): void
}

export interface PageMenu {
  /** Trang của tab, hoặc cửa sổ con của nó. */
  watch(wc: WebContents, partition: string, openPage: OpenPageHandler): void
  /** Phím tắt bấm ở `window`: cửa sổ chính thì tính cho trang đang hiện. */
  command(command: PageCommand, window: unknown): void
  /** App vừa khóa: đóng mọi thứ nằm ngoài lớp khóa. */
  locked(): void
}

interface Watched {
  partition: string
  openPage: OpenPageHandler
}

/** "Lưu trang" như một lượt tải: danh sách tải đặt nơi lưu, rồi Electron ghi file. */
export function savedPage(
  wc: Pick<WebContents, 'savePage' | 'getURL' | 'getTitle'>,
): DownloadItemLike {
  const url = wc.getURL()
  const name = pageFileName(wc.getTitle(), url)
  let path = ''
  let size = 0
  const save = async (): Promise<'completed' | 'interrupted'> => {
    try {
      await wc.savePage(path, 'MHTML')
      size = (await stat(path)).size
      return 'completed'
    } catch {
      return 'interrupted'
    }
  }
  return {
    getFilename: () => name,
    getURL: () => url,
    getTotalBytes: () => size,
    getReceivedBytes: () => size,
    isPaused: () => false,
    canResume: () => false,
    // Ghi file chỉ mất chốc lát, không dừng hay hủy giữa chừng được.
    pause: () => undefined,
    resume: () => undefined,
    cancel: () => undefined,
    setSavePath: (value) => void (path = value),
    on: () => undefined,
    once: (_event, listener) => void save().then((state) => listener(null, state)),
  }
}

export function setupPageMenu(deps: PageMenuDeps): PageMenu {
  const { win } = deps
  const watched = new Map<WebContents, Watched>()
  const sources = new Set<BrowserWindow>()
  let open: { menu: Menu; window: BrowserWindow } | null = null

  const viewSource = (url: string, { partition, openPage }: Watched): void => {
    const window = new BrowserWindow({
      ...createPopupWindowOptions(partition),
      width: 1000,
      height: 700,
      title: url,
    })
    sources.add(window)
    window.on('closed', () => sources.delete(window))
    window.on('page-title-updated', (event) => event.preventDefault())
    secureWebContents(window.webContents, partition, openPage)
    watch(window.webContents, partition, openPage)
    window.loadURL(`view-source:${url}`).catch(() => undefined)
  }

  const inspect = (wc: WebContents, x: number, y: number): void => {
    // Trang là một lớp trong cửa sổ, không có chỗ gắn DevTools: mở cửa sổ riêng.
    if (!wc.isDevToolsOpened()) wc.openDevTools({ mode: 'detach' })
    wc.inspectElement(x, y)
  }

  const run = (
    action: PageMenuAction,
    wc: WebContents,
    page: Watched,
    params?: ContextMenuParams,
  ): void => {
    if (!deps.unlocked() || wc.isDestroyed()) return
    switch (action) {
      case 'back':
        return wc.navigationHistory.goBack()
      case 'forward':
        return wc.navigationHistory.goForward()
      case 'reload':
        return reloadWebContents(wc)
      case 'savePage':
        if (isWebUrl(wc.getURL())) deps.download(savedPage(wc), page.partition)
        return
      case 'print':
        return wc.print({}, () => undefined)
      case 'viewSource':
        if (isWebUrl(wc.getURL())) viewSource(wc.getURL(), page)
        return
      case 'undo':
      case 'redo':
      case 'cut':
      case 'copy':
      case 'paste':
      case 'selectAll':
        return wc[action]()
      case 'pastePlain':
        return wc.pasteAndMatchStyle()
    }
    if (!params) return
    const { linkURL, srcURL, selectionText, x, y } = params
    switch (action) {
      case 'openLink':
        return page.openPage(linkURL, true)
      case 'saveLink':
        return wc.downloadURL(linkURL)
      case 'copyLink':
        return void clipboard.writeText(linkURL.replace(/^mailto:/i, ''))
      case 'openMedia':
        return page.openPage(srcURL, true)
      case 'saveMedia':
        return wc.downloadURL(srcURL)
      case 'copyImage':
        return wc.copyImageAt(x, y)
      case 'copyMediaAddress':
        return void clipboard.writeText(srcURL)
      case 'search':
        return page.openPage(searchUrl(selectionText), false)
      case 'translateText':
        return page.openPage(translateUrl(selectionText, deps.language()), false)
      case 'inspect':
        return inspect(wc, x, y)
    }
  }

  const popup = (wc: WebContents, page: Watched, params: ContextMenuParams): void => {
    if (!deps.unlocked()) return
    const child = BrowserWindow.fromWebContents(wc)
    const shown = deps.visiblePage()
    const inTab = shown?.webContents === wc
    const window = inTab ? win : child
    if (!window || window.isDestroyed()) return
    const items = pageMenu(
      params,
      {
        canGoBack: wc.navigationHistory.canGoBack(),
        canGoForward: wc.navigationHistory.canGoForward(),
        isWebPage: isWebUrl(wc.getURL()),
      },
      deps.language(),
    )
    const toItem = (item: PageMenuEntry): MenuItemConstructorOptions => ({
      label: item.label,
      enabled: item.enabled,
      // Chỉ để nhắc phím: phím thật do trang hoặc shortcuts-setup.ts bắt.
      ...(item.accelerator ? { accelerator: item.accelerator, registerAccelerator: false } : {}),
      click: () => run(item.action, wc, page, params),
    })
    const menu = Menu.buildFromTemplate(
      items.map((item) => (item === 'separator' ? { type: 'separator' } : toItem(item))),
    )
    open = { menu, window }
    // Mở bằng phím Menu: hiện ở chỗ con trỏ bàn phím, không phải chỗ chuột.
    const at =
      params.menuSourceType === 'keyboard'
        ? {
            x: Math.round((inTab ? shown.area.x : 0) + params.x),
            y: Math.round((inTab ? shown.area.y : 0) + params.y),
          }
        : {}
    menu.popup({
      window,
      ...at,
      callback: () => {
        if (open?.menu === menu) open = null
      },
    })
  }

  const watch = (wc: WebContents, partition: string, openPage: OpenPageHandler): void => {
    const page = { partition, openPage }
    watched.set(wc, page)
    wc.once('destroyed', () => watched.delete(wc))
    wc.on('context-menu', (_event, params) => popup(wc, page, params))
    wc.on('did-create-window', (child) => watch(child.webContents, partition, openPage))
  }

  return {
    watch,
    command: (command, window) => {
      const wc =
        window === win
          ? deps.visiblePage()?.webContents
          : window instanceof BrowserWindow
            ? window.webContents
            : undefined
      const page = wc && watched.get(wc)
      if (page) run(command, wc, page)
    },
    locked: () => {
      if (open && !open.window.isDestroyed()) open.menu.closePopup(open.window)
      open = null
      for (const wc of watched.keys()) if (wc.isDevToolsOpened()) wc.closeDevTools()
      for (const window of [...sources]) window.destroy()
    },
  }
}
