import { EventEmitter } from 'node:events'
import { mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { PageToolEvent } from '../shared/page-tools'
import type { DownloadItemLike } from './downloads'

interface Item {
  type?: string
  label?: string
  click?: () => void
}
const fake = vi.hoisted(() => ({
  menus: [] as { items: Item[]; popup: unknown; closed: boolean }[],
  windows: [] as unknown[],
  copied: [] as unknown[],
}))

class FakeWebContents extends EventEmitter {
  url = 'https://a.vn/x'
  destroyed = false
  devTools = false
  isDestroyed = () => this.destroyed
  getURL = () => this.url
  getTitle = () => 'Tin mới'
  navigationHistory = {
    canGoBack: () => true,
    canGoForward: () => false,
    goBack: vi.fn(),
    goForward: vi.fn(),
  }
  isDevToolsOpened = () => this.devTools
  openDevTools = vi.fn(() => void (this.devTools = true))
  closeDevTools = vi.fn(() => void (this.devTools = false))
  inspectElement = vi.fn()
  downloadURL = vi.fn()
  copyImageAt = vi.fn()
  copy = vi.fn()
  pasteAndMatchStyle = vi.fn()
  print = vi.fn()
  savePage = vi.fn(() => Promise.reject(new Error('disk full')))
  setWindowOpenHandler = vi.fn()
  article: unknown = null
  executeJavaScriptInIsolatedWorld = vi.fn(() => Promise.resolve(this.article))
  session = { fetch: vi.fn() }
}

vi.mock('electron', () => ({
  BrowserWindow: class extends EventEmitter {
    static fromWebContents = () => null
    webContents = new FakeWebContents()
    destroyed = false
    loadURL = vi.fn(() => Promise.resolve())
    constructor(readonly options: { webPreferences: { partition: string; javascript: boolean } }) {
      super()
      fake.windows.push(this)
    }
    isDestroyed = () => this.destroyed
    destroy = () => {
      this.destroyed = true
      this.emit('closed')
    }
  },
  clipboard: {
    writeText: (text: string) => Promise.resolve(void fake.copied.push(text)),
    write: (items: { data: object }[]) => Promise.resolve(void fake.copied.push(items[0]!.data)),
  },
  ClipboardItem: class {
    constructor(readonly data: object) {}
  },
  Menu: {
    buildFromTemplate: (items: Item[]) => {
      const menu = { items, popup: null as unknown, closed: false }
      fake.menus.push(menu)
      return {
        popup: (options: unknown) => void (menu.popup = options),
        closePopup: () => void (menu.closed = true),
      }
    },
  },
}))
const { setupPageMenu } = await import('./page-menu-setup')

const PARAMS = {
  x: 10,
  y: 20,
  linkURL: '',
  srcURL: '',
  mediaType: 'none',
  hasImageContents: false,
  selectionText: '',
  isEditable: false,
  formControlType: 'none',
  menuSourceType: 'mouse',
  editFlags: {},
}

function create() {
  const state = { unlocked: true }
  const win = { isDestroyed: () => false, focus: vi.fn(), webContents: { focus: vi.fn() } }
  const show = vi.fn<(event: PageToolEvent) => void>()
  const page = new FakeWebContents()
  const openPage = vi.fn()
  const download = vi.fn<(item: DownloadItemLike, partition: string) => void>()
  const menus = setupPageMenu({
    win: win as never,
    visiblePage: () => ({
      webContents: page as never,
      area: { x: 300, y: 100, width: 800, height: 600 },
    }),
    unlocked: () => state.unlocked,
    language: () => 'vi',
    download,
    show,
  })
  menus.watch(page as never, 'persist:acc-1', openPage)
  const rightClick = (patch: object = {}) => page.emit('context-menu', {}, { ...PARAMS, ...patch })
  const pick = (label: string) => {
    const item = fake.menus.at(-1)!.items.find((i) => i.label === label)
    if (!item) throw new Error(`no item ${label}`)
    item.click!()
  }
  return { state, show, win, page, openPage, download, menus, rightClick, pick }
}

interface SourceWindow extends EventEmitter {
  options: { webPreferences: { partition: string; javascript: boolean } }
  webContents: FakeWebContents
  loadURL: ReturnType<typeof vi.fn>
  destroyed: boolean
}

describe('setupPageMenu', () => {
  beforeEach(() => {
    fake.menus.length = 0
    fake.windows.length = 0
    fake.copied.length = 0
  })

  it('opens links behind the page and searches in front, in the same account', () => {
    const { openPage, rightClick, pick } = create()
    rightClick({ linkURL: 'https://b.vn/', selectionText: 'abc' })
    pick('Mở link trong tab mới')
    pick('Tìm “abc” trên Google')
    expect(openPage.mock.calls).toEqual([
      ['https://b.vn/', true],
      ['https://www.google.com/search?q=abc', false],
    ])
  })

  it('saves images through the download list and copies addresses', () => {
    const { page, rightClick, pick } = create()
    rightClick({ mediaType: 'image', srcURL: 'blob:https://a.vn/1', hasImageContents: true })
    pick('Lưu ảnh')
    pick('Chép ảnh')
    pick('Chép địa chỉ ảnh')
    expect(page.downloadURL).toHaveBeenCalledWith('blob:https://a.vn/1')
    expect(page.copyImageAt).toHaveBeenCalledWith(10, 20)
    rightClick({ linkURL: 'mailto:a@b.vn' })
    pick('Chép địa chỉ link')
    expect(fake.copied).toEqual(['blob:https://a.vn/1', 'a@b.vn'])
  })

  it('shows at the mouse, or at the caret for the Menu key', () => {
    const { rightClick } = create()
    rightClick()
    expect(fake.menus[0]!.popup).not.toHaveProperty('x')
    rightClick({ menuSourceType: 'keyboard' })
    expect(fake.menus[1]!.popup).toMatchObject({ x: 310, y: 120 })
  })

  it('saves the page of the main window or of a popup, not of an unknown page', () => {
    const { win, page, download, menus } = create()
    menus.command('savePage', win)
    expect(download).toHaveBeenCalledTimes(1)
    const [item, partition] = download.mock.calls[0]!
    expect(partition).toBe('persist:acc-1')
    expect(item.getFilename()).toBe('Tin mới.mhtml')
    menus.command('savePage', {})
    page.url = 'data:text/html,loi'
    menus.command('savePage', win)
    expect(download).toHaveBeenCalledTimes(1)
  })

  it('reports a page that could not be written', async () => {
    const { win, download, menus } = create()
    menus.command('savePage', win)
    const done = vi.fn()
    download.mock.calls[0]![0].once('done', done)
    await vi.waitFor(() => expect(done).toHaveBeenCalledWith(null, 'interrupted'))
  })

  it('shows the source in the same session', () => {
    const { win, menus } = create()
    menus.command('viewSource', win)
    const source = fake.windows[0] as SourceWindow
    expect(source.options.webPreferences.partition).toBe('persist:acc-1')
    expect(source.loadURL).toHaveBeenCalledWith('view-source:https://a.vn/x')
  })

  it('gives popups of the page the same menu', () => {
    const { page, openPage, menus } = create()
    const child = new FakeWebContents()
    page.emit('did-create-window', { webContents: child })
    child.emit('destroyed')
    expect(openPage).not.toHaveBeenCalled()
    expect(child.listenerCount('context-menu')).toBe(1)
    menus.locked()
  })

  it('closes the menu, DevTools and page source when the app locks, and does nothing after', () => {
    const { state, win, page, menus, rightClick, pick, openPage } = create()
    rightClick({ linkURL: 'https://b.vn/' })
    pick('Kiểm tra')
    expect(page.openDevTools).toHaveBeenCalledWith({ mode: 'detach' })
    expect(page.inspectElement).toHaveBeenCalledWith(10, 20)
    menus.command('viewSource', win)
    state.unlocked = false
    menus.locked()
    expect(fake.menus[0]!.closed).toBe(true)
    expect(page.closeDevTools).toHaveBeenCalled()
    expect((fake.windows[0] as SourceWindow).destroyed).toBe(true)
    pick('Mở link trong tab mới')
    expect(openPage).not.toHaveBeenCalled()
    rightClick()
    expect(fake.menus).toHaveLength(1)
  })
  it('makes a QR code of the address, to copy or save', async () => {
    const { win, show, download, menus, rightClick, pick } = create()
    await expect(menus.copyQr()).rejects.toThrow()
    rightClick()
    pick('Tạo mã QR cho trang này')
    await vi.waitFor(() => expect(show).toHaveBeenCalled())
    const event = show.mock.calls[0]![0]
    expect(win.webContents.focus).toHaveBeenCalled()
    expect(event).toMatchObject({ kind: 'qr', url: 'https://a.vn/x' })
    expect(event.kind === 'qr' && event.image).toMatch(/^data:image\/png;base64,iVBOR/)
    await menus.copyQr()
    expect(Object.keys(fake.copied[0] as object)).toEqual(['image/png'])
    const saving = menus.saveQr()
    const [item, partition] = download.mock.calls[0]!
    expect([item.getFilename(), partition]).toEqual(['QR Tin mới.png', 'persist:acc-1'])
    const path = join(mkdtempSync(join(tmpdir(), 'tabby-qr-')), 'qr.png')
    item.setSavePath(path)
    item.once('done', () => undefined)
    await saving
    expect(readFileSync(path).subarray(1, 4).toString()).toBe('PNG')
    menus.locked()
    await expect(menus.saveQr()).rejects.toThrow()
  })

  const ARTICLE = { title: 'Bài', content: '<p>Chữ</p>', length: 900 }

  it('reads an article without scripts, and opens its links in the account', async () => {
    const { page, openPage, menus, rightClick, pick } = create()
    page.article = ARTICLE
    rightClick()
    pick('Mở ở chế độ đọc')
    await vi.waitFor(() => expect(fake.windows).toHaveLength(1))
    const reader = fake.windows[0] as SourceWindow
    expect(reader.options.webPreferences).toMatchObject({
      partition: 'persist:acc-1',
      javascript: false,
    })
    expect(reader.loadURL.mock.calls[0]![0]).toMatch(/^data:text\/html/)
    const link = (url: string) => {
      const event = { url, preventDefault: vi.fn() }
      reader.webContents.emit('will-navigate', event, url)
      expect(event.preventDefault).toHaveBeenCalled()
    }
    link('https://b.vn/')
    link('javascript:alert(1)')
    expect(openPage.mock.calls).toEqual([['https://b.vn/', false]])
    menus.locked()
    expect(reader.destroyed).toBe(true)
  })

  it('says when the page is not an article, and opens nothing once locked', async () => {
    const { state, page, show, rightClick, pick } = create()
    rightClick()
    pick('Mở ở chế độ đọc')
    await vi.waitFor(() =>
      expect(show).toHaveBeenCalledWith({ kind: 'notice', notice: 'notArticle' }),
    )
    page.article = ARTICLE
    pick('Mở ở chế độ đọc')
    state.unlocked = false
    await new Promise((resolve) => setTimeout(resolve, 0))
    expect(fake.windows).toHaveLength(0)
  })

  const IMAGE = { mediaType: 'image', srcURL: 'https://a.vn/x.png', hasImageContents: true }
  const answer = (ok: boolean, type: string) =>
    Promise.resolve({ ok, headers: new Headers({ 'content-type': type }), body: null })

  it('sends a public image address to Lens', async () => {
    const { page, openPage, show, rightClick, pick } = create()
    page.session.fetch.mockReturnValue(answer(true, 'image/png'))
    rightClick(IMAGE)
    pick('Tìm ảnh bằng Google Lens')
    await vi.waitFor(() => expect(openPage).toHaveBeenCalled())
    expect(openPage).toHaveBeenCalledWith(
      'https://lens.google.com/uploadbyurl?url=https%3A%2F%2Fa.vn%2Fx.png',
      false,
    )
    expect(page.session.fetch.mock.calls[0]![1]).toMatchObject({ credentials: 'omit' })
    expect(show).not.toHaveBeenCalled()
  })

  it.each([
    ['needs sign-in', 'https://a.vn/x.png', () => answer(false, 'text/html')],
    ['redirects to a page', 'https://a.vn/x.png', () => answer(true, 'text/html')],
    ['cannot be reached', 'https://a.vn/x.png', () => Promise.reject(new Error('timeout'))],
    ['lives in the page', 'blob:https://a.vn/1', () => answer(true, 'image/png')],
  ])('copies an image that %s, to paste', async (_why, srcURL, reply) => {
    const { page, openPage, show, rightClick, pick } = create()
    page.session.fetch.mockImplementation(reply)
    rightClick({ ...IMAGE, srcURL })
    pick('Tìm ảnh bằng Google Lens')
    await vi.waitFor(() =>
      expect(show).toHaveBeenCalledWith({ kind: 'notice', notice: 'lensPaste' }),
    )
    expect(page.copyImageAt).toHaveBeenCalledWith(10, 20)
    expect(openPage.mock.calls).toEqual([['https://www.google.com/?olud', false]])
  })

  it('copies the address or the selection before opening Gemini', async () => {
    const { openPage, show, rightClick, pick } = create()
    rightClick()
    pick('Hỏi Gemini về trang này')
    await vi.waitFor(() => expect(show).toHaveBeenCalledTimes(1))
    rightClick({ selectionText: ' đoạn chữ ' })
    pick('Hỏi Gemini về đoạn này')
    await vi.waitFor(() => expect(show).toHaveBeenCalledTimes(2))
    expect(fake.copied).toEqual(['https://a.vn/x', 'đoạn chữ'])
    expect(openPage).toHaveBeenCalledWith('https://gemini.google.com/app', false)
    expect(show.mock.calls.map(([e]) => e.kind === 'notice' && e.notice)).toEqual([
      'geminiPage',
      'geminiText',
    ])
  })
})
