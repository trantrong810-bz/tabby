// Quản lý tab: mỗi tài khoản một nhóm trang (TabEntry) với partition riêng. Trình duyệt riêng chỉ là khung:
// các nhóm cùng `slot` nằm chung một dải tab (docs/plans/moi-tai-khoan-mot-tab.md).
// Các phần của nó: browser-strips.ts (dải tab), page-stage.ts (trang nào hiện ở đâu), page-events.ts và
// tab-security.ts (dựng và khóa trang, chỉ Claude sửa), tab-pages.ts, tab-types.ts.
import type { WebContents } from 'electron'
import { NotFoundError, type PageShortcut } from '../shared/ipc-contract'
import { isGoogleSearch } from '../shared/type-match'
import type { PageState, Rect, TabState, TabStatus, TabsSnapshot } from '../shared/types'
import { BrowserStrips } from './browser-strips'
import { createPageView } from './page-events'
import { PageStage } from './page-stage'
import { isWebUrl, partitionFor } from './partitions'
import {
  activePage,
  activeView,
  failedLoadOf,
  pageState,
  pidOf,
  reloadWebContents,
  shownUrl,
} from './tab-pages'
import type { PageEntry, TabEntry, TabManagerDeps, TabUsage, TabView } from './tab-types'
import { stepZoom, zoomKey, type ZoomAction } from './zoom'

/** Số trang tối đa mỗi tài khoản; quá thì link mở trong trang đang xem. */
export const MAX_PAGES = 10
/** Trang hiện ở tab mới (chủ dự án chốt 2026-12-29). */
export const NEW_TAB_URL = 'https://www.google.com/'

/** Tab đã đóng để trả RAM; phải chuyển sang tab (tải lại) mới đọc được trang. */
export class TabUnloadedError extends Error {
  override name = 'TabUnloadedError'
}

export class TabManager {
  private readonly tabs = new Map<number, TabEntry>()
  private activeId: number | null = null
  private nextPageId = 1
  private readonly strips = new BrowserStrips(this.tabs)
  /** Trang nào hiện trên màn hình, ở đâu. */
  private readonly stage: PageStage
  private readonly now: () => number

  constructor(private readonly deps: TabManagerDeps) {
    this.stage = new PageStage(deps.host, this.tabs, () => {
      const entry = this.activeId === null ? undefined : this.tabs.get(this.activeId)
      return entry ? activeView(entry) : null
    })
    this.now = deps.now ? () => deps.now!() : () => Date.now()
  }

  snapshot(): TabsSnapshot {
    const browserNames = this.strips.browserNames()
    return {
      tabs: [...this.tabs].map(([id, entry]) => this.tabState(id, entry)),
      activeId: this.activeId,
      pageOrder: this.strips.pageOrder(),
      ...(browserNames ? { browserNames } : {}),
    }
  }

  /** Tab đã tải theo thứ tự, kèm pid tiến trình trang đang xem (null nếu chưa có). */
  processes(): { accountId: number; pid: number | null }[] {
    const out: { accountId: number; pid: number | null }[] = []
    for (const [accountId, entry] of this.tabs) {
      const view = activeView(entry)
      if (view) out.push({ accountId, pid: pidOf(view) })
    }
    return out
  }

  /** Mọi tab (kể cả đã đóng để trả RAM) với thời gian dùng, cho bộ quản lý ngủ/đóng. */
  usage(): TabUsage[] {
    return [...this.tabs].map(([accountId, entry]) => {
      const view = activeView(entry)
      return {
        accountId,
        status: this.statusOf(accountId, entry),
        lastUsedAt: entry.lastUsedAt,
        loadedAt: entry.loadedAt,
        pid: view ? pidOf(view) : null,
      }
    })
  }

  has(accountId: number): boolean {
    return this.tabs.has(accountId)
  }

  open(accountId: number): void {
    this.openInBackground(accountId)
    this.activate(accountId)
  }

  /**
   * Người dùng mở tài khoản: đang mở thì chuyển sang; được lưu từ một trang của trình duyệt "Trống" còn
   * mở thì tới đúng trang đó; còn lại thì mở mới.
   */
  show(accountId: number): void {
    const saved = this.savedPage(accountId)
    if (!saved) {
      this.open(accountId)
      return
    }
    this.showPage(saved.browserId, saved.pageId)
  }

  /** Người dùng bấm một tab ở dải tab: chuyển sang tài khoản của tab và trang đó. */
  showPage(accountId: number, pageId: number): void {
    const entry = this.get(accountId)
    entry.activePageId = this.getPage(entry, pageId).id
    this.activate(accountId)
  }

  /**
   * Đưa tài khoản vào trình duyệt đang có `browserId`, thành tab cuối, rồi chuyển sang. Đang mở ở trình
   * duyệt khác thì các tab của nó dời sang, không tải lại.
   */
  openIn(accountId: number, browserId: number, background = false): void {
    const { slot } = this.get(browserId)
    const saved = this.savedPage(accountId)
    if (saved) {
      if (!background) this.show(accountId)
      return
    }
    const entry = this.tabs.get(accountId)
    if (!entry) this.create(accountId, slot)
    else if (entry.slot !== slot) {
      const ids = entry.pages.map((page) => page.id)
      this.strips.leave(entry.slot, ids)
      entry.slot = slot
      this.strips.add(slot, ids)
    }
    if (background) {
      this.ensureRunning(accountId)
      this.publish()
    } else this.activate(accountId)
  }

  private savedPage(accountId: number): { browserId: number; pageId: number } | null {
    if (this.tabs.has(accountId)) return null
    const saved = this.deps.savedIn?.(accountId) ?? null
    const entry = saved && this.tabs.get(saved.browserId)
    return entry && entry.pages.some((page) => page.id === saved.pageId) ? saved : null
  }

  /**
   * Dựng lại các tab của lần chạy trước mà chưa tải trang nào: tải khi người dùng chuyển tới hoặc khi
   * `reloadInBackground`. `slot`: trình duyệt chứa chúng, đã có tài khoản khác ở đó thì nằm chung.
   */
  restore(
    id: number,
    pages: Omit<PageState, 'loading'>[],
    activePageId: number,
    slot = this.strips.freeSlot(),
    resumed = true,
  ): void {
    if (this.tabs.has(id) || pages.length === 0) return
    if (id > 0 && !this.deps.resolveAccount(id)) return
    // Id trang là duy nhất trong cả app; phiên cũ có thể trùng.
    const used = new Set(this.strips.pageOrder())
    this.nextPageId = Math.max(this.nextPageId, ...pages.map((page) => page.id + 1))
    let active = activePageId
    const own = pages.map((page): PageEntry => {
      if (!used.has(page.id)) return { ...page, view: null }
      const next = this.nextPageId++
      if (page.id === activePageId) active = next
      return { ...page, id: next, view: null }
    })
    const now = this.now()
    this.tabs.set(id, {
      slot,
      pages: own,
      activePageId: active,
      sleeping: false,
      lastUsedAt: now,
      loadedAt: now,
    })
    this.strips.add(
      slot,
      own.map((page) => page.id),
    )
    if (id > 0) this.deps.onOpened?.(id, resumed)
    this.publish()
  }

  /** Xếp lại các dải tab theo thứ tự đã nhớ (id trang); trang không có trong đó thì đứng cuối. */
  arrange(pageOrder: readonly number[]): void {
    this.strips.arrange(pageOrder)
    this.publish()
  }

  /** Thêm tài khoản ở trang chủ mà chưa tải (tài khoản chọn sẵn khi khởi động). */
  prepare(accountId: number, slot?: number): void {
    const account = this.deps.resolveAccount(accountId)
    if (!account) return
    const id = this.nextPageId
    this.restore(accountId, [{ id, home: true, url: account.homeUrl, title: '' }], id, slot, false)
  }

  /** Gửi lại trạng thái cho giao diện (tài khoản đã lưu của trình duyệt "Trống" vừa đổi). */
  refresh(): void {
    this.publish()
  }

  /** Mở tab mà không chuyển sang (tài khoản "luôn chạy"). Đã mở thì không làm gì. */
  openInBackground(accountId: number): void {
    if (this.tabs.has(accountId)) return
    this.create(accountId, this.strips.freeSlot())
    this.publish()
  }

  /**
   * Đổi tài khoản của tab đang xem ở `fromId`: trang đó đóng, trang chủ của `toId` mở đúng chỗ ấy trong
   * partition của chính nó. Đăng nhập của `fromId` còn nguyên; các tab khác của nó giữ nguyên.
   * `toId` đang mở (ở đây hay ở trình duyệt khác) thì chỉ chuyển sang chỗ đó.
   */
  switchAccount(fromId: number, toId: number): void {
    const from = this.get(fromId)
    if (fromId === toId) return
    const page = activePage(from)
    const saved = this.savedPage(toId)
    if (this.tabs.has(toId) || (saved && saved.pageId !== page.id)) {
      this.show(toId)
      return
    }
    // Tạo trước, đóng sau: tài khoản mới không còn thì trình duyệt cũ giữ nguyên.
    this.create(toId, from.slot, undefined, this.strips.pageIds(from.slot).indexOf(page.id))
    if (this.activeId === fromId) this.activeId = toId
    if (from.pages.length === 1) this.drop(fromId, from)
    else {
      this.removePage(from, page)
      from.pages[0]!.home = true
    }
    this.stage.layout()
    this.publish()
  }

  /** Bỏ một trang của tài khoản còn trang khác; đang là trang được chọn thì chọn trang đã tải gần nhất. */
  private removePage(entry: TabEntry, page: PageEntry): void {
    const index = entry.pages.indexOf(page)
    entry.pages.splice(index, 1)
    this.strips.leave(entry.slot, [page.id])
    if (page.view) this.destroyView(page.view)
    if (entry.activePageId !== page.id) return
    const before = entry.pages.slice(0, index).reverse()
    const near = [...before, ...entry.pages.slice(index)]
    entry.activePageId = (near.find((p) => p.view) ?? near[0]!).id
  }

  /** Đóng hẳn mọi trang của tài khoản và quên nó. */
  private drop(accountId: number, entry: TabEntry): void {
    this.tabs.delete(accountId)
    for (const page of entry.pages) if (page.view) this.destroyView(page.view)
    this.strips.forgetClosed(accountId)
    this.strips.leave(
      entry.slot,
      entry.pages.map((page) => page.id),
    )
    this.deps.onClosed?.(accountId)
  }

  /**
   * Trang vừa được lưu vào `accountId` (ô 19 của flow): tab đổi tại chỗ thành của tài khoản đó, vẫn ở
   * `url`. Là trang chủ của tài khoản cũ thì nó về trang chủ, tab mới đứng ngay cạnh. Tài khoản đang mở
   * sẵn thì không mở thêm, chỉ tới đó. Người dùng đang xem trang đó thì chuyển theo.
   */
  moveToAccount(browserId: number, pageId: number, accountId: number, url: string): void {
    if (!isWebUrl(url)) throw new Error('only http and https URLs can be opened')
    const entry = this.get(browserId)
    const page = this.getPage(entry, pageId)
    if (!this.tabs.has(accountId)) {
      const at = this.strips.pageIds(entry.slot).indexOf(page.id)
      this.create(accountId, entry.slot, url, page.home ? at + 1 : at)
    }
    if (this.activeId === browserId && entry.activePageId === pageId) this.activate(accountId)
    if (!page.home) {
      this.closePage(browserId, pageId)
      return
    }
    const homeUrl = this.deps.resolveAccount(browserId)?.homeUrl
    if (homeUrl !== undefined) {
      page.url = homeUrl
      page.view?.webContents.loadURL(homeUrl).catch(() => undefined)
    }
    this.publish()
  }

  /** `at`: vị trí trong dải tab, mặc định là cuối. */
  private create(accountId: number, slot: number, url?: string, at?: number): void {
    const account = this.deps.resolveAccount(accountId)
    if (!account) throw new NotFoundError(`account ${accountId} not found`)
    const now = this.now()
    const home: PageEntry = {
      id: this.nextPageId++,
      home: true,
      view: null,
      url: url ?? account.homeUrl,
      title: '',
    }
    const entry: TabEntry = {
      slot,
      pages: [home],
      activePageId: home.id,
      sleeping: false,
      lastUsedAt: now,
      loadedAt: now,
    }
    this.tabs.set(accountId, entry)
    this.strips.add(slot, [home.id], at)
    this.deps.onOpened?.(accountId, false)
    this.loadPage(accountId, entry, home)
  }

  activate(accountId: number): void {
    const entry = this.get(accountId)
    this.activeId = accountId
    entry.lastUsedAt = this.now()
    if (!activeView(entry)) this.loadActive(accountId, entry)
    else if (entry.sleeping) this.wake(accountId)
    this.stage.layout()
    this.publish()
  }

  /**
   * Mở trang mới trong tài khoản (link "tab mới", MCP). Trả id trang. Tài khoản đã có
   * MAX_PAGES trang thì tải vào trang đang xem và trả id của nó.
   */
  openPage(accountId: number, url: string, background = false): number {
    if (!isWebUrl(url)) throw new Error('only http and https URLs can be opened')
    const entry = this.get(accountId)
    if (entry.pages.length >= MAX_PAGES) {
      this.navigate(accountId, url)
      return entry.activePageId
    }
    return this.addPage(accountId, entry, url, background)
  }

  /**
   * Nút + và Ctrl+T: thêm tab "Trống" ở Google vào trình duyệt của `accountId` và chuyển sang. Tab có
   * phiên riêng, chưa thuộc tài khoản nào. Trả id của nó.
   */
  openNewTab(accountId: number): number {
    const { slot } = this.get(accountId)
    const id = this.deps.newBlank?.()
    if (id === undefined) throw new Error('new tabs are not available')
    this.create(id, slot)
    this.activate(id)
    return id
  }

  /** Đặt tên trình duyệt đang có `browserId`; '' là về tên mặc định (tên tab đầu tiên). */
  renameBrowser(browserId: number, name: string): void {
    const { slot } = this.get(browserId)
    this.strips.rename(slot, name)
    this.publish()
  }

  activatePage(accountId: number, pageId: number): void {
    const entry = this.get(accountId)
    const page = this.getPage(entry, pageId)
    entry.activePageId = page.id
    entry.lastUsedAt = this.now()
    if (!page.view) this.loadPage(accountId, entry, page)
    else if (entry.sleeping) this.wake(accountId)
    this.stage.layout()
    this.publish()
  }

  /** Đóng một trang (không phải trang chủ). Đang xem thì chuyển sang trang đứng trước. */
  closePage(accountId: number, pageId: number): void {
    const entry = this.get(accountId)
    const page = this.getPage(entry, pageId)
    if (page.home) throw new Error('the home page of an account cannot be closed')
    const wasActive = entry.activePageId === pageId
    const next = this.strips.neighbor(entry, pageId, false)
    this.strips.rememberClosed(this.strips.closedPage(accountId, entry, page))
    this.removePage(entry, page)
    if (wasActive && next?.id === accountId) entry.activePageId = next.pageId
    if (wasActive && next && next.id !== accountId && this.activeId === accountId) {
      this.showPage(next.id, next.pageId)
      return
    }
    const now = activePage(entry)
    if (wasActive && !now.view && (accountId === this.activeId || entry.pages.some((p) => p.view)))
      this.loadPage(accountId, entry, now)
    this.stage.layout()
    this.publish()
  }

  /**
   * Người dùng đóng một tab ở dải tab. Trang chủ đóng được khi nó là tab duy nhất của tài khoản và trình
   * duyệt còn tài khoản khác: tài khoản rời trình duyệt. Trả false nếu không đóng được.
   */
  closeInStrip(accountId: number, pageId: number): boolean {
    const entry = this.get(accountId)
    const page = this.getPage(entry, pageId)
    if (!page.home) {
      this.closePage(accountId, pageId)
      return true
    }
    const alone = this.strips.tabsOf(entry.slot).every((tab) => tab.entry === entry)
    if (entry.pages.length > 1 || alone) return false
    const { slot } = entry
    const closed = this.strips.closedPage(accountId, entry, page)
    this.close(accountId)
    // `close` quên các tab đã đóng của tài khoản. "Trống" đóng là xóa hẳn, không mở lại được.
    if (closed && accountId > 0 && this.strips.has(slot)) this.strips.rememberClosed(closed)
    return true
  }

  /**
   * Mở lại trang vừa đóng của tài khoản, đúng chỗ cũ, và chuyển sang. Trả null nếu không còn hoặc đã đủ
   * MAX_PAGES.
   */
  reopenPage(accountId: number): number | null {
    const entry = this.get(accountId)
    if (entry.pages.length >= MAX_PAGES) return null
    const closed = this.strips.popClosed((page) => page.accountId === accountId)
    return closed ? this.addPage(accountId, entry, closed.url, false, closed) : null
  }

  /** Mở lại tab đóng gần nhất của trình duyệt, đúng tài khoản của nó (Ctrl+Shift+T). */
  private reopenInStrip(slot: number): boolean {
    const closed = this.strips.popClosed((page) => {
      if (page.slot !== slot) return false
      const owner = this.tabs.get(page.accountId)
      if (owner) return owner.slot === slot && owner.pages.length < MAX_PAGES
      return !this.savedPage(page.accountId) && this.deps.resolveAccount(page.accountId) !== null
    })
    if (!closed) return false
    const { accountId } = closed
    const entry = this.tabs.get(accountId)
    if (entry) this.addPage(accountId, entry, closed.url, false, closed)
    else this.create(accountId, slot, closed.url, closed.index)
    this.activate(accountId)
    return true
  }

  /** Phím tắt tab trang như Chrome. Trả false nếu không có gì để làm. */
  runPageShortcut(accountId: number, action: PageShortcut): boolean {
    const entry = this.get(accountId)
    const strip = this.strips.tabsOf(entry.slot)
    const index = strip.findIndex((tab) => tab.page.id === activePage(entry).id)
    switch (action) {
      case 'newPage':
        this.openNewTab(accountId)
        return true
      case 'closePage':
        // Tab cuối cùng của "Trống" đóng là mất đăng nhập: chỉ đóng bằng nút, có hỏi. Đang ở Google như
        // lúc mới mở thì không có gì để mất.
        if (
          accountId < 0 &&
          entry.pages.length === 1 &&
          !isGoogleSearch(pageState(activePage(entry)).url)
        )
          return false
        return this.closeInStrip(accountId, activePage(entry).id)
      case 'reopenPage':
        return this.reopenInStrip(entry.slot)
      case 'nextPage':
      case 'previousPage': {
        if (strip.length < 2) return false
        const step = action === 'nextPage' ? 1 : -1
        const next = strip[(index + step + strip.length) % strip.length]!
        this.showPage(next.id, next.page.id)
        return true
      }
      case 'goBack':
        if (!activeView(entry)?.webContents.navigationHistory.canGoBack()) return false
        this.goBack(accountId)
        return true
      case 'goForward':
        if (!activeView(entry)?.webContents.navigationHistory.canGoForward()) return false
        this.goForward(accountId)
        return true
      case 'goHome': {
        const account = this.deps.resolveAccount(accountId)
        if (!account) return false
        this.navigate(accountId, account.homeUrl)
        return true
      }
      case 'reload':
      case 'hardReload':
        this.reload(accountId, action === 'hardReload')
        return true
      default: {
        const tab = action === 'lastPage' ? strip.at(-1) : strip[Number(action.slice(4)) - 1]
        if (!tab) return false
        this.showPage(tab.id, tab.page.id)
        return true
      }
    }
  }

  /** Tài khoản vừa được ghim "luôn chạy": mở ở nền, đánh thức hoặc tải lại cho chạy ngay. */
  ensureRunning(accountId: number): void {
    const entry = this.tabs.get(accountId)
    if (!entry) this.openInBackground(accountId)
    else if (!activeView(entry)) this.reloadInBackground(accountId)
    else if (entry.sleeping) this.wake(accountId)
  }

  /** Ghi nhận tab đang xem vẫn được dùng (bộ quản lý gọi định kỳ). */
  touchActive(): void {
    if (this.activeId === null) return
    const entry = this.tabs.get(this.activeId)
    if (entry) entry.lastUsedAt = this.now()
  }

  /** Cho tab ngủ (đóng băng mọi trang). Bỏ qua tab đang xem, đã ngủ hoặc đã đóng. */
  sleep(accountId: number): void {
    const entry = this.tabs.get(accountId)
    if (!entry || !activeView(entry) || entry.sleeping || accountId === this.activeId) return
    entry.sleeping = true
    for (const page of entry.pages) {
      if (page.view) this.deps.setFrozen?.(page.view.webContents, true)
    }
    this.publish()
  }

  /** Đánh thức tab đang ngủ (không đổi tab đang xem). */
  wake(accountId: number): void {
    const entry = this.tabs.get(accountId)
    if (!entry || !entry.sleeping) return
    entry.sleeping = false
    for (const page of entry.pages) {
      if (page.view) this.deps.setFrozen?.(page.view.webContents, false)
    }
    this.publish()
  }

  /** Tải lại tab đã đóng để trả RAM, ở nền (chế độ luân phiên). */
  reloadInBackground(accountId: number): void {
    const entry = this.tabs.get(accountId)
    if (!entry || activeView(entry)) return
    this.loadActive(accountId, entry)
    this.stage.layout()
    this.publish()
  }

  /**
   * Đóng mọi trang để trả RAM nhưng giữ tab và danh sách trang (đăng nhập vẫn còn trong
   * partition); bấm vào thì tải lại trang đang xem, các trang khác tải khi chuyển tới.
   * Bỏ qua tab đang xem.
   */
  unload(accountId: number): void {
    const entry = this.tabs.get(accountId)
    if (!entry || !activeView(entry) || accountId === this.activeId) return
    for (const page of entry.pages) {
      if (!page.view) continue
      page.url = shownUrl(page.view.webContents) || page.url
      page.title = page.view.webContents.getTitle() || page.title
      this.destroyView(page.view)
      page.view = null
    }
    entry.sleeping = false
    this.publish()
  }

  close(accountId: number): void {
    const entry = this.tabs.get(accountId)
    if (!entry) return
    // Trình duyệt còn tài khoản khác thì ở lại đó, sang tab kế bên.
    const next = this.strips.neighbor(entry, entry.activePageId, true)
    this.drop(accountId, entry)
    if (this.activeId === accountId) {
      this.activeId = next?.id ?? [...this.tabs.keys()].at(-1) ?? null
      if (next) this.get(next.id).activePageId = next.pageId
    }
    // Tab mới được chọn có thể đang ngủ hoặc đã đóng: đánh thức/tải lại.
    if (this.activeId !== null) {
      const next = this.tabs.get(this.activeId)!
      next.lastUsedAt = this.now()
      if (!activeView(next)) this.loadActive(this.activeId, next)
      else if (next.sleeping) this.wake(this.activeId)
    }
    this.stage.layout()
    this.publish()
  }

  closeMany(accountIds: number[]): void {
    for (const id of accountIds) this.close(id)
  }

  closeAll(): void {
    this.closeMany([...this.tabs.keys()])
  }

  /** Điều hướng trang đang xem của tài khoản. */
  navigate(accountId: number, url: string): void {
    if (!isWebUrl(url)) throw new Error('only http and https URLs can be opened')
    const entry = this.get(accountId)
    const page = activePage(entry)
    if (!page.view) {
      page.url = url
      this.loadPage(accountId, entry, page)
      this.stage.layout()
      this.publish()
      return
    }
    page.view.webContents.loadURL(url).catch(() => undefined)
  }

  goBack(accountId: number): void {
    const history = activeView(this.get(accountId))?.webContents.navigationHistory
    if (history?.canGoBack()) history.goBack()
  }

  goForward(accountId: number): void {
    const history = activeView(this.get(accountId))?.webContents.navigationHistory
    if (history?.canGoForward()) history.goForward()
  }

  /** `ignoreCache`: tải lại mọi file của trang từ mạng, không lấy bản đã lưu. */
  reload(accountId: number, ignoreCache = false): void {
    const entry = this.get(accountId)
    const view = activeView(entry)
    if (!view) {
      this.loadActive(accountId, entry)
      this.stage.layout()
      this.publish()
      return
    }
    reloadWebContents(view.webContents, ignoreCache)
  }

  /** Tải lại mọi trang đang chạy của tài khoản (sau khi đổi proxy). Tab chưa mở thì thôi. */
  reloadAll(accountId: number): void {
    const entry = this.tabs.get(accountId)
    if (!entry) return
    for (const page of entry.pages) if (page.view) reloadWebContents(page.view.webContents)
  }

  /** Mọi webContents đang chạy của tài khoản (chính sách WebRTC khi đổi proxy). */
  allWebContents(accountId: number): WebContents[] {
    const entry = this.tabs.get(accountId)
    if (!entry) return []
    return entry.pages.flatMap((page) => (page.view ? [page.view.webContents] : []))
  }

  /** webContents của một trang; null nếu trang đã đóng hoặc chưa tải. Không đánh thức tab. */
  pageWebContents(browserId: number, pageId: number): WebContents | null {
    const page = this.tabs.get(browserId)?.pages.find((p) => p.id === pageId)
    return page?.view?.webContents ?? null
  }

  /** Phóng to/thu nhỏ trang đang xem của tài khoản (Ctrl + lăn chuột, Ctrl + =/−/0, nút %). */
  zoom(accountId: number, action: ZoomAction): void {
    const view = activeView(this.get(accountId))
    if (view) this.zoomView(view, action)
  }

  /** Như zoom() nhưng cho trang đang hiện trên màn hình; không có thì thôi. */
  zoomActive(action: ZoomAction): void {
    if (this.activeId === null) return
    const entry = this.tabs.get(this.activeId)
    const view = entry ? activeView(entry) : null
    if (view) this.zoomView(view, action)
  }

  setArea(rect: Rect | null): void {
    this.stage.setArea(rect)
  }

  /** Vùng nội dung cửa sổ vừa đổi cỡ: trang toàn màn hình đi theo. */
  windowResized(): void {
    this.stage.windowResized()
  }

  /** Cho trang thôi toàn màn hình (Ctrl+K, Ctrl+L cần thấy giao diện app). */
  exitFullScreen(): void {
    this.stage.exitFullScreen()
  }

  /** Trang của tab chỉ được toàn màn hình khi đang hiện. Popup (cửa sổ riêng) thì luôn được. */
  canGoFullScreen(wc: WebContents): boolean {
    return this.stage.canGoFullScreen(wc)
  }

  /**
   * webContents của trang đang xem của tài khoản (để MCP đọc chữ/chụp ảnh). Tab đang ngủ được
   * đánh thức. Ném NotFoundError nếu chưa mở, TabUnloadedError nếu đã đóng để trả RAM.
   */
  webContentsOf(accountId: number): WebContents {
    return this.loadedView(accountId).webContents
  }

  /** Trang đang hiện trên màn hình và vùng của nó (ảnh nền mờ khi khóa); null nếu không có. */
  visiblePage(): { webContents: WebContents; area: Rect } | null {
    return this.stage.visiblePage()
  }

  /** Trang đang xem kể cả khi bảng chọn, hộp thoại đang che (chiếu vào khung app: page-mirror.ts). */
  activeWebContents(): WebContents | null {
    const entry = this.activeId === null ? undefined : this.tabs.get(this.activeId)
    return (entry && activeView(entry)?.webContents) ?? null
  }

  /** Trang đang phủ kín cửa sổ (video toàn màn hình). */
  get inFullScreen(): boolean {
    return this.stage.inFullScreen
  }

  /** Id trang đang chọn của trình duyệt; null nếu chưa mở. */
  activePageOf(accountId: number): number | null {
    return this.tabs.get(accountId)?.activePageId ?? null
  }

  get activeBrowserId(): number | null {
    return this.activeId
  }

  /**
   * Chụp ảnh tab cho MCP, cả tab đang ẩn. `hidden` báo cho hàm chụp biết tab không hiện trên màn
   * hình, để chụp mà vẫn giữ trang ở trạng thái ẩn (`capturePage` với `stayHidden`).
   */
  async capture<T>(
    accountId: number,
    shoot: (wc: WebContents, hidden: boolean) => Promise<T>,
  ): Promise<T> {
    const view = this.loadedView(accountId)
    return shoot(view.webContents, !(this.stage.visible && accountId === this.activeId))
  }

  /** Trang đang xem hiện trang lỗi: địa chỉ gốc và lý do; null nếu tải được hoặc chưa tải. */
  loadError(accountId: number): { url: string; reason: string } | null {
    const entry = this.tabs.get(accountId)
    const wc = entry && activeView(entry)?.webContents
    return wc ? failedLoadOf(wc) : null
  }

  /** Ghi nhận tab vừa được AI dùng, để bộ quản lý không cho ngủ/đóng. Tab chưa mở thì bỏ qua. */
  touch(accountId: number): void {
    const entry = this.tabs.get(accountId)
    if (entry) entry.lastUsedAt = this.now()
  }

  private loadedView(accountId: number): TabView {
    const entry = this.get(accountId)
    const view = activeView(entry)
    if (!view) {
      throw new TabUnloadedError(
        `tab ${accountId} was closed to save memory: call open_account_tab with background: true to load it again`,
      )
    }
    if (entry.sleeping) this.wake(accountId)
    return view
  }

  private get(accountId: number): TabEntry {
    const entry = this.tabs.get(accountId)
    if (!entry) throw new NotFoundError(`tab ${accountId} is not open`)
    return entry
  }

  private getPage(entry: TabEntry, pageId: number): PageEntry {
    const page = entry.pages.find((p) => p.id === pageId)
    if (!page) throw new NotFoundError(`page ${pageId} is not open`)
    return page
  }

  private addPage(
    accountId: number,
    entry: TabEntry,
    url: string,
    background: boolean,
    at?: { index: number; title: string },
  ): number {
    const page: PageEntry = {
      id: this.nextPageId++,
      home: false,
      view: null,
      url,
      title: at?.title ?? '',
    }
    // Trang chủ luôn đứng trước các trang khác của tài khoản.
    const before = this.strips.pageIds(entry.slot)
    const first = before.indexOf(entry.pages[0]!.id) + 1
    this.strips.add(entry.slot, [page.id], Math.max(at?.index ?? before.length, first))
    const strip = this.strips.pageIds(entry.slot)
    entry.pages.push(page)
    entry.pages.sort((a, b) => strip.indexOf(a.id) - strip.indexOf(b.id))
    if (!background) {
      entry.activePageId = page.id
      entry.lastUsedAt = this.now()
    }
    this.loadPage(accountId, entry, page)
    if (entry.sleeping) this.deps.setFrozen?.(page.view!.webContents, true)
    this.stage.layout()
    this.publish()
    return page.id
  }

  private loadActive(accountId: number, entry: TabEntry): void {
    this.loadPage(accountId, entry, activePage(entry))
  }

  private loadPage(accountId: number, entry: TabEntry, page: PageEntry): void {
    const account = this.deps.resolveAccount(accountId)
    if (!account) throw new NotFoundError(`account ${accountId} not found`)
    const partition = partitionFor(account.uid)
    const { view, load } = createPageView(this.deps, accountId, partition, {
      openPage: (url, background) => {
        // Trang có thể đã đóng hoặc tài khoản đã đóng khi link được bấm.
        if (this.tabs.has(accountId)) this.openPage(accountId, url, background)
      },
      changed: () => this.publish(),
      zoom: (target, direction) => this.zoomView(target, direction),
      enteredFullScreen: (target) => this.stage.enteredFullScreen(target),
      leftFullScreen: (target) => this.stage.leftFullScreen(target),
    })
    this.stage.add(view)
    page.view = view
    entry.sleeping = false
    entry.loadedAt = this.now()
    load(page.url)
  }

  /** Đổi mức zoom, nhớ theo host và áp cho mọi trang đang mở cùng host (mọi tài khoản). */
  private zoomView(view: TabView, action: ZoomAction): void {
    const wc = view.webContents
    const url = wc.getURL()
    const next = stepZoom(wc.getZoomFactor(), action)
    wc.setZoomFactor(next)
    this.deps.zoom?.set(url, next)
    const key = zoomKey(url)
    if (key !== null) {
      for (const entry of this.tabs.values()) {
        for (const page of entry.pages) {
          const other = page.view?.webContents
          if (other && other !== wc && zoomKey(other.getURL()) === key) other.setZoomFactor(next)
        }
      }
    }
    this.publish()
  }

  private destroyView(view: TabView): void {
    this.stage.remove(view)
    // Ghi cookie xuống đĩa ngay để mở lại (hoặc tắt app) vẫn còn đăng nhập.
    view.webContents.session.cookies.flushStore().catch(() => undefined)
    view.webContents.close()
  }

  private statusOf(accountId: number, entry: TabEntry): TabStatus {
    if (!activeView(entry)) return 'unloaded'
    if (accountId === this.activeId) return 'active'
    return entry.sleeping ? 'sleeping' : 'running'
  }

  private publish(): void {
    this.deps.host.publish(this.snapshot())
  }

  private tabState(id: number, entry: TabEntry): TabState {
    const status = this.statusOf(id, entry)
    const pages = entry.pages.map(pageState)
    const active = pages.find((p) => p.id === entry.activePageId) ?? pages[0]!
    const wc = activeView(entry)?.webContents
    return {
      id,
      blank: id < 0 ? (this.deps.blankState?.(id) ?? null) : null,
      pageSaves: this.deps.pageSaves?.(id, pages) ?? {},
      slot: entry.slot,
      status,
      url: active.url,
      title: active.title,
      loading: active.loading,
      canGoBack: wc ? wc.navigationHistory.canGoBack() : false,
      canGoForward: wc ? wc.navigationHistory.canGoForward() : false,
      pages,
      activePageId: entry.activePageId,
      zoom: wc ? wc.getZoomFactor() : 1,
    }
  }
}
