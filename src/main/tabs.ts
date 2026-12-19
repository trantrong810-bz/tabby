// Quản lý tab: mỗi tài khoản một WebContentsView với partition riêng.
// Phần bảo mật (secureWebContents: popup, điều hướng) CHỈ CLAUDE sửa.
import type { WebContents } from 'electron'
import { NotFoundError } from '../shared/ipc-contract'
import type { Rect, TabState, TabStatus, TabsSnapshot } from '../shared/types'
import { isWebUrl, partitionFor } from './partitions'
import { createPopupWindowOptions } from './window-options'

/** Phần của WebContentsView mà TabManager dùng (để test được bằng đối tượng giả). */
export interface TabView {
  webContents: WebContents
  setBounds(rect: Rect): void
  setVisible(visible: boolean): void
}

export interface TabHost {
  addView(view: TabView): void
  removeView(view: TabView): void
  /** Gửi ảnh chụp trạng thái tab cho giao diện. */
  publish(snapshot: TabsSnapshot): void
}

export interface TabManagerDeps {
  host: TabHost
  /** Tạo view với createTabWebPreferences(partition) và đã cài quyền/UA cho session. */
  createView(partition: string): TabView
  /** uid và trang chủ của tài khoản chưa xóa; null nếu không có. */
  resolveAccount(accountId: number): { uid: string; homeUrl: string } | null
  /** Trang của tài khoản báo favicon mới (page-favicon-updated): URL theo thứ tự trang khai báo. */
  onFavicon?(accountId: number, urls: string[]): void
  /** Đóng băng (ngủ) hoặc chạy lại trang. Không có thì tab "ngủ" chỉ là ẩn (Chromium tự giảm tốc). */
  setFrozen?(wc: WebContents, frozen: boolean): void
  /** Đồng hồ (ms), để test. Mặc định Date.now. */
  now?(): number
}

/**
 * Khóa một webContents của trang tài khoản: popup chỉ http(s) và mở trong cùng partition
 * (áp dụng lại cho popup con), không điều hướng ra scheme khác, không gắn webview.
 */
export function secureWebContents(wc: WebContents, partition: string): void {
  wc.setWindowOpenHandler(({ url }) =>
    isWebUrl(url)
      ? { action: 'allow', overrideBrowserWindowOptions: createPopupWindowOptions(partition) }
      : { action: 'deny' },
  )
  wc.on('did-create-window', (child) => secureWebContents(child.webContents, partition))
  const blockNonWeb = (event: { preventDefault(): void }, url: string): void => {
    if (!isWebUrl(url)) event.preventDefault()
  }
  wc.on('will-navigate', blockNonWeb)
  wc.on('will-redirect', blockNonWeb)
  wc.on('will-frame-navigate', (event) => {
    if (!isWebUrl(event.url)) event.preventDefault()
  })
  wc.on('will-attach-webview', (event) => event.preventDefault())
}

const STATE_EVENTS = [
  'did-start-loading',
  'did-stop-loading',
  'did-navigate',
  'did-navigate-in-page',
  'page-title-updated',
] as const

export class TabHiddenError extends Error {
  override name = 'TabHiddenError'
}

/** Tab đã đóng để trả RAM; phải chuyển sang tab (tải lại) mới đọc được trang. */
export class TabUnloadedError extends Error {
  override name = 'TabUnloadedError'
}

interface TabEntry {
  /** null khi đã đóng để trả RAM (`unloaded`). */
  view: TabView | null
  /** Trang và tiêu đề cuối, để tải lại khi đánh thức tab đã đóng. */
  url: string
  title: string
  sleeping: boolean
  /** Lần cuối người dùng xem tab (ms). */
  lastUsedAt: number
  /** Lần cuối tab được tải (ms), để chế độ luân phiên chọn tab chạy lâu nhất. */
  loadedAt: number
}

/** Thông tin cho bộ quản lý ngủ/đóng tab (src/main/lifecycle.ts). */
export interface TabUsage {
  accountId: number
  status: TabStatus
  lastUsedAt: number
  loadedAt: number
  pid: number | null
}

export class TabManager {
  private readonly tabs = new Map<number, TabEntry>()
  private activeId: number | null = null
  private area: Rect | null = null
  /** Kích thước gần nhất của vùng trang; tab ẩn vẫn giữ cỡ này để MCP chụp ảnh được. */
  private lastArea: Rect = { x: 0, y: 0, width: 1280, height: 800 }
  private readonly now: () => number

  constructor(private readonly deps: TabManagerDeps) {
    this.now = deps.now ? () => deps.now!() : () => Date.now()
  }

  snapshot(): TabsSnapshot {
    return {
      tabs: [...this.tabs].map(([id, entry]) => this.tabState(id, entry)),
      activeId: this.activeId,
    }
  }

  /** Tab đã tải theo thứ tự, kèm pid tiến trình trang (null nếu chưa có). */
  processes(): { accountId: number; pid: number | null }[] {
    const out: { accountId: number; pid: number | null }[] = []
    for (const [accountId, entry] of this.tabs) {
      if (entry.view) out.push({ accountId, pid: pidOf(entry.view) })
    }
    return out
  }

  /** Mọi tab (kể cả đã đóng để trả RAM) với thời gian dùng, cho bộ quản lý ngủ/đóng. */
  usage(): TabUsage[] {
    return [...this.tabs].map(([accountId, entry]) => ({
      accountId,
      status: this.statusOf(accountId, entry),
      lastUsedAt: entry.lastUsedAt,
      loadedAt: entry.loadedAt,
      pid: entry.view ? pidOf(entry.view) : null,
    }))
  }

  has(accountId: number): boolean {
    return this.tabs.has(accountId)
  }

  open(accountId: number): void {
    this.openInBackground(accountId)
    this.activate(accountId)
  }

  /** Mở tab mà không chuyển sang (tài khoản "luôn chạy"). Đã mở thì không làm gì. */
  openInBackground(accountId: number): void {
    if (this.tabs.has(accountId)) return
    const account = this.deps.resolveAccount(accountId)
    if (!account) throw new NotFoundError(`account ${accountId} not found`)
    const now = this.now()
    const entry: TabEntry = {
      view: null,
      url: account.homeUrl,
      title: '',
      sleeping: false,
      lastUsedAt: now,
      loadedAt: now,
    }
    this.tabs.set(accountId, entry)
    this.load(accountId, entry)
    this.publish()
  }

  activate(accountId: number): void {
    const entry = this.get(accountId)
    this.activeId = accountId
    entry.lastUsedAt = this.now()
    if (!entry.view) this.load(accountId, entry)
    else if (entry.sleeping) this.wake(accountId)
    this.layout()
    this.publish()
  }

  /** Tài khoản vừa được ghim "luôn chạy": mở ở nền, đánh thức hoặc tải lại cho chạy ngay. */
  ensureRunning(accountId: number): void {
    const entry = this.tabs.get(accountId)
    if (!entry) this.openInBackground(accountId)
    else if (!entry.view) this.reloadInBackground(accountId)
    else if (entry.sleeping) this.wake(accountId)
  }

  /** Ghi nhận tab đang xem vẫn được dùng (bộ quản lý gọi định kỳ). */
  touchActive(): void {
    if (this.activeId === null) return
    const entry = this.tabs.get(this.activeId)
    if (entry) entry.lastUsedAt = this.now()
  }

  /** Cho tab ngủ (đóng băng trang). Bỏ qua tab đang xem, đã ngủ hoặc đã đóng. */
  sleep(accountId: number): void {
    const entry = this.tabs.get(accountId)
    if (!entry?.view || entry.sleeping || accountId === this.activeId) return
    entry.sleeping = true
    this.deps.setFrozen?.(entry.view.webContents, true)
    this.publish()
  }

  /** Đánh thức tab đang ngủ (không đổi tab đang xem). */
  wake(accountId: number): void {
    const entry = this.tabs.get(accountId)
    if (!entry?.view || !entry.sleeping) return
    entry.sleeping = false
    this.deps.setFrozen?.(entry.view.webContents, false)
    this.publish()
  }

  /** Tải lại tab đã đóng để trả RAM, ở nền (chế độ luân phiên). */
  reloadInBackground(accountId: number): void {
    const entry = this.tabs.get(accountId)
    if (!entry || entry.view) return
    this.load(accountId, entry)
    this.layout()
    this.publish()
  }

  /**
   * Đóng trang để trả RAM nhưng giữ tab trong danh sách (đăng nhập vẫn còn trong partition);
   * bấm vào thì tải lại trang cuối. Bỏ qua tab đang xem.
   */
  unload(accountId: number): void {
    const entry = this.tabs.get(accountId)
    if (!entry?.view || accountId === this.activeId) return
    entry.url = entry.view.webContents.getURL() || entry.url
    entry.title = entry.view.webContents.getTitle() || entry.title
    this.destroyView(entry.view)
    entry.view = null
    entry.sleeping = false
    this.publish()
  }

  close(accountId: number): void {
    const entry = this.tabs.get(accountId)
    if (!entry) return
    this.tabs.delete(accountId)
    if (entry.view) this.destroyView(entry.view)
    if (this.activeId === accountId) this.activeId = [...this.tabs.keys()].at(-1) ?? null
    // Tab mới được chọn có thể đang ngủ hoặc đã đóng: đánh thức/tải lại.
    if (this.activeId !== null) {
      const next = this.tabs.get(this.activeId)!
      next.lastUsedAt = this.now()
      if (!next.view) this.load(this.activeId, next)
      else if (next.sleeping) this.wake(this.activeId)
    }
    this.layout()
    this.publish()
  }

  closeMany(accountIds: number[]): void {
    for (const id of accountIds) this.close(id)
  }

  closeAll(): void {
    this.closeMany([...this.tabs.keys()])
  }

  navigate(accountId: number, url: string): void {
    if (!isWebUrl(url)) throw new Error('only http and https URLs can be opened')
    const entry = this.get(accountId)
    if (!entry.view) {
      entry.url = url
      this.load(accountId, entry)
      this.layout()
      this.publish()
      return
    }
    entry.view.webContents.loadURL(url).catch(() => undefined)
  }

  goBack(accountId: number): void {
    const view = this.get(accountId).view
    const history = view?.webContents.navigationHistory
    if (history?.canGoBack()) history.goBack()
  }

  goForward(accountId: number): void {
    const view = this.get(accountId).view
    const history = view?.webContents.navigationHistory
    if (history?.canGoForward()) history.goForward()
  }

  reload(accountId: number): void {
    const entry = this.get(accountId)
    if (!entry.view) {
      this.load(accountId, entry)
      this.layout()
      this.publish()
      return
    }
    entry.view.webContents.reload()
  }

  setArea(rect: Rect | null): void {
    this.area = rect
    if (rect && rect.width > 0 && rect.height > 0) this.lastArea = rect
    this.layout()
  }

  /**
   * webContents của tab đang mở (để MCP đọc chữ/chụp ảnh). Tab đang ngủ được đánh thức.
   * Ném NotFoundError nếu chưa mở, TabUnloadedError nếu đã đóng để trả RAM.
   */
  webContentsOf(accountId: number): WebContents {
    return this.loadedView(accountId).webContents
  }

  /** Trang đang hiện trên màn hình và vùng của nó (ảnh nền mờ khi khóa); null nếu không có. */
  visiblePage(): { webContents: WebContents; area: Rect } | null {
    const area = this.area
    if (area === null || area.width <= 0 || area.height <= 0 || this.activeId === null) return null
    const view = this.tabs.get(this.activeId)?.view
    return view ? { webContents: view.webContents, area } : null
  }

  /**
   * Chụp ảnh tab cho MCP. Chỉ chụp được tab đang hiện trên màn hình: trên Windows, chụp trang
   * đang ẩn trả ảnh rỗng hoặc treo, nên báo lỗi rõ thay vì thử.
   */
  async capture<T>(accountId: number, shoot: (wc: WebContents) => Promise<T>): Promise<T> {
    const view = this.loadedView(accountId)
    const area = this.area
    const shown = area !== null && area.width > 0 && area.height > 0 && accountId === this.activeId
    if (!shown) {
      throw new TabHiddenError(
        `tab ${accountId} is not on screen: call switch_tab, and the user must be on the tab screen`,
      )
    }
    return shoot(view.webContents)
  }

  private loadedView(accountId: number): TabView {
    const entry = this.get(accountId)
    if (!entry.view) {
      throw new TabUnloadedError(
        `tab ${accountId} was closed to save memory: call switch_tab to load it again`,
      )
    }
    if (entry.sleeping) this.wake(accountId)
    return entry.view
  }

  private get(accountId: number): TabEntry {
    const entry = this.tabs.get(accountId)
    if (!entry) throw new NotFoundError(`tab ${accountId} is not open`)
    return entry
  }

  private load(accountId: number, entry: TabEntry): void {
    const account = this.deps.resolveAccount(accountId)
    if (!account) throw new NotFoundError(`account ${accountId} not found`)
    const partition = partitionFor(account.uid)
    const view = this.deps.createView(partition)
    secureWebContents(view.webContents, partition)
    for (const name of STATE_EVENTS) {
      view.webContents.on(name as 'did-start-loading', () => this.publish())
    }
    view.webContents.on('page-favicon-updated', (_event, favicons: string[]) => {
      this.deps.onFavicon?.(accountId, favicons)
    })
    view.setBounds(this.lastArea)
    view.setVisible(false)
    this.deps.host.addView(view)
    entry.view = view
    entry.sleeping = false
    entry.loadedAt = this.now()
    view.webContents.loadURL(entry.url).catch(() => undefined)
  }

  private destroyView(view: TabView): void {
    this.deps.host.removeView(view)
    // Ghi cookie xuống đĩa ngay để mở lại (hoặc tắt app) vẫn còn đăng nhập.
    view.webContents.session.cookies.flushStore().catch(() => undefined)
    view.webContents.close()
  }

  private statusOf(accountId: number, entry: TabEntry): TabStatus {
    if (!entry.view) return 'unloaded'
    if (accountId === this.activeId) return 'active'
    return entry.sleeping ? 'sleeping' : 'running'
  }

  /** Chỉ tab đang chọn hiện, đúng vùng giao diện báo; vùng null/rỗng thì ẩn hết. */
  private layout(): void {
    const area = this.area
    const visible = area !== null && area.width > 0 && area.height > 0
    for (const [id, entry] of this.tabs) {
      const view = entry.view
      if (!view) continue
      if (visible && id === this.activeId) {
        view.setBounds(area)
        view.setVisible(true)
      } else {
        view.setBounds(this.lastArea)
        view.setVisible(false)
      }
    }
  }

  private publish(): void {
    this.deps.host.publish(this.snapshot())
  }

  private tabState(id: number, entry: TabEntry): TabState {
    const status = this.statusOf(id, entry)
    const wc = entry.view?.webContents
    if (!wc) {
      return {
        id,
        status,
        url: entry.url,
        title: entry.title,
        loading: false,
        canGoBack: false,
        canGoForward: false,
      }
    }
    return { ...tabState(id, wc), status }
  }
}

function pidOf(view: TabView): number | null {
  const pid = view.webContents.getOSProcessId()
  return pid > 0 ? pid : null
}

function tabState(id: number, wc: WebContents): Omit<TabState, 'status'> {
  return {
    id,
    url: wc.getURL(),
    title: wc.getTitle(),
    loading: wc.isLoading(),
    canGoBack: wc.navigationHistory.canGoBack(),
    canGoForward: wc.navigationHistory.canGoForward(),
  }
}
