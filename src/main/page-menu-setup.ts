// Menu chuột phải trong trang web: lưu trang, in, mã nguồn, mã QR, chế độ đọc, Lens, Gemini
// (docs/plans/menu-chuot-phai-trong-trang.md).
// CHỈ CLAUDE sửa: mở cửa sổ trong phiên của tài khoản, đóng mọi cửa sổ ngoài lớp khóa khi khóa app.
import {
  BrowserWindow,
  clipboard,
  ClipboardItem,
  Menu,
  type ContextMenuParams,
  type MenuItemConstructorOptions,
  type WebContents,
} from 'electron'
import { stat, writeFile } from 'node:fs/promises'
import readability from '@mozilla/readability/Readability.js?raw'
import QRCode from 'qrcode'
import { NotFoundError } from '../shared/ipc-contract'
import type { Rect } from '../shared/types'
import type { PageNoticeKind, PageToolEvent } from '../shared/page-tools'
import type { DownloadItemLike } from './downloads'
import {
  googleCanFetch,
  lensUrl,
  pageFileName,
  pageMenu,
  searchUrl,
  translateUrl,
  type PageMenuAction,
  type PageMenuEntry,
} from './page-menu'
import { articleOf, readerUrl } from './page-reader'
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
  /** Khung app hiện mã QR hoặc tin báo. */
  show(event: PageToolEvent): void
}

export interface PageMenu {
  /** Trang của tab, hoặc cửa sổ con của nó. */
  watch(wc: WebContents, partition: string, openPage: OpenPageHandler): void
  /** Phím tắt bấm ở `window`: cửa sổ chính thì tính cho trang đang hiện. */
  command(command: PageCommand, window: unknown): void
  /** App vừa khóa: đóng mọi thứ nằm ngoài lớp khóa. */
  locked(): void
  /** Mã QR đang hiện trong hộp thoại; ném NotFoundError nếu không còn. */
  copyQr(): Promise<void>
  saveQr(): Promise<void>
}

interface Watched {
  partition: string
  openPage: OpenPageHandler
}

const GEMINI_URL = 'https://gemini.google.com/app'
/** Trang chủ Google mở sẵn khung tìm bằng ảnh, dán ảnh vào được. */
const LENS_PASTE_URL = 'https://www.google.com/?olud'
const FETCH_CHECK_MS = 3000
/** Vùng chạy riêng trong trang: trang không thấy và không sửa được mã của Tabby. */
const READER_WORLD = 1002
/** Bản sao của trang, nên trang đang xem không đổi. Bỏ thẻ có thể tự chuyển trang hoặc để lại khung trống. */
const READER_SCRIPT = `(() => {
const module = {};
${readability}
return new Readability(document.cloneNode(true), {
  serializer: (el) => {
    for (const node of el.querySelectorAll('meta,base,link,iframe,object,embed,form,video,audio')) node.remove();
    return el.innerHTML;
  },
}).parse();
})()`

/** File Tabby tự ghi, như một lượt tải: danh sách tải đặt nơi lưu rồi gọi `write`. */
function writtenFile(
  name: string,
  url: string,
  write: (path: string) => Promise<void>,
): DownloadItemLike {
  let path = ''
  let size = 0
  const save = async (): Promise<'completed' | 'interrupted'> => {
    try {
      await write(path)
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

/** Mã QR dày quá thì điện thoại khó quét. */
const canQr = (url: string): boolean => isWebUrl(url) && url.length <= 2000

/** Ảnh ai cũng tải được (không cookie) thì Google cũng tải được. */
async function isPublicImage(wc: WebContents, src: string): Promise<boolean> {
  if (!googleCanFetch(src)) return false
  try {
    const signal = AbortSignal.timeout(FETCH_CHECK_MS)
    const res = await wc.session.fetch(src, { credentials: 'omit', signal })
    void res.body?.cancel()
    return res.ok && (res.headers.get('content-type') ?? '').startsWith('image/')
  } catch {
    return false
  }
}

export function setupPageMenu(deps: PageMenuDeps): PageMenu {
  const { win } = deps
  const watched = new Map<WebContents, Watched>()
  /** Cửa sổ mã nguồn và cửa sổ đọc. */
  const windows = new Set<BrowserWindow>()
  let qr: { name: string; url: string; png: Buffer; partition: string } | null = null
  let open: { menu: Menu; window: BrowserWindow } | null = null

  /** Cửa sổ riêng, cùng phiên với tab, đóng khi khóa app. */
  const openWindow = (
    { partition, openPage }: Watched,
    options: { width: number; height: number; title: string; javascript?: boolean },
  ): BrowserWindow => {
    const { javascript = true, ...size } = options
    const base = createPopupWindowOptions(partition)
    const window = new BrowserWindow({
      ...base,
      ...size,
      webPreferences: { ...base.webPreferences, javascript },
    })
    windows.add(window)
    window.on('closed', () => windows.delete(window))
    window.on('page-title-updated', (event) => event.preventDefault())
    secureWebContents(window.webContents, partition, openPage)
    watch(window.webContents, partition, openPage)
    return window
  }

  const viewSource = (url: string, page: Watched): void => {
    const window = openWindow(page, { width: 1000, height: 700, title: url })
    window.loadURL(`view-source:${url}`).catch(() => undefined)
  }

  /** Làm xong việc chờ thì app có thể đã khóa, tab có thể đã đóng. */
  const alive = (wc: WebContents): boolean => deps.unlocked() && !wc.isDestroyed()
  const notify = (notice: PageNoticeKind): void => {
    // Trang ở cửa sổ con: tin báo và tab mới nằm ở cửa sổ chính.
    win.focus()
    deps.show({ kind: 'notice', notice })
  }

  const openReader = async (wc: WebContents, page: Watched): Promise<void> => {
    const url = wc.getURL()
    if (!isWebUrl(url)) return
    const found: unknown = await wc
      .executeJavaScriptInIsolatedWorld(READER_WORLD, [{ code: READER_SCRIPT }])
      .catch(() => null)
    if (!alive(wc)) return
    const article = articleOf(found)
    const target = article && readerUrl(article, url, deps.language())
    if (!target) return notify('notArticle')
    const window = openWindow(page, {
      width: 860,
      height: 900,
      title: article.title || url,
      // Bài viết là HTML của trang web: chỉ để đọc.
      javascript: false,
    })
    window.webContents.on('will-navigate', (event) => {
      event.preventDefault()
      if (!isWebUrl(event.url)) return
      page.openPage(event.url, false)
      win.focus()
    })
    window.loadURL(target).catch(() => undefined)
  }

  const showQr = async (wc: WebContents, { partition }: Watched): Promise<void> => {
    const url = wc.getURL()
    if (!canQr(url)) return
    const png = await QRCode.toBuffer(url, { errorCorrectionLevel: 'M', margin: 4, width: 720 })
    if (!alive(wc)) return
    qr = { name: `QR ${pageFileName(wc.getTitle(), url, 'png')}`, url, png, partition }
    win.focus()
    // Bàn phím đang ở trang web: đưa về khung app để dùng được hộp thoại (Esc, Tab, Enter).
    win.webContents.focus()
    deps.show({ kind: 'qr', url, image: `data:image/png;base64,${png.toString('base64')}` })
  }

  const searchImage = async (
    wc: WebContents,
    { openPage }: Watched,
    { srcURL, x, y }: ContextMenuParams,
  ): Promise<void> => {
    const isPublic = await isPublicImage(wc, srcURL)
    if (!alive(wc)) return
    if (isPublic) return openPage(lensUrl(srcURL), false)
    wc.copyImageAt(x, y)
    openPage(LENS_PASTE_URL, false)
    notify('lensPaste')
  }

  const askGemini = async (wc: WebContents, page: Watched, selection: string): Promise<void> => {
    await clipboard.writeText(selection || wc.getURL())
    page.openPage(GEMINI_URL, false)
    notify(selection ? 'geminiText' : 'geminiPage')
  }

  const savePage = (wc: WebContents, { partition }: Watched): void => {
    const url = wc.getURL()
    if (!isWebUrl(url)) return
    const name = pageFileName(wc.getTitle(), url)
    deps.download(
      writtenFile(name, url, (path) => wc.savePage(path, 'MHTML')),
      partition,
    )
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
        return savePage(wc, page)
      case 'print':
        return wc.print({}, () => undefined)
      case 'viewSource':
        if (isWebUrl(wc.getURL())) viewSource(wc.getURL(), page)
        return
      case 'qrCode':
        return void showQr(wc, page)
      case 'reader':
        return void openReader(wc, page)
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
      case 'lens':
        return void searchImage(wc, page, params)
      case 'askGemini':
        return void askGemini(wc, page, selectionText.trim())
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
        canQr: canQr(wc.getURL()),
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
      for (const window of [...windows]) window.destroy()
      qr = null
    },
    copyQr: async () => {
      if (!qr) throw new NotFoundError('no QR code')
      const image = new Blob([new Uint8Array(qr.png)], { type: 'image/png' })
      await clipboard.write([new ClipboardItem({ 'image/png': image })])
    },
    saveQr: () => {
      if (!qr) return Promise.reject(new NotFoundError('no QR code'))
      const { name, url, png, partition } = qr
      return new Promise((resolve, reject) => {
        const write = (path: string): Promise<void> => {
          const written = writeFile(path, png)
          written.then(resolve, reject)
          return written
        }
        deps.download(writtenFile(name, url, write), partition)
      })
    },
  }
}
