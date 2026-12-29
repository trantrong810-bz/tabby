// Mở app thì hiện gì: màn chào, tiếp tục như lần trước, hay tài khoản chọn sẵn
// (docs/plans/khi-khoi-dong.md). Không phụ thuộc Electron để test được.
import {
  STARTUP_MODES,
  type PageState,
  type StartupChoice,
  type TabsSnapshot,
} from '../shared/types'

const MODE_KEY = 'startup.mode'
const ACCOUNTS_KEY = 'startup.accounts'
const SESSION_KEY = 'startup.session'
/** Tiêu đề trang đổi liên tục (số tin chưa đọc), nên gom lại rồi mới ghi. */
export const SAVE_DELAY_MS = 1000

type SavedPage = Omit<PageState, 'loading'>

interface SavedBrowser {
  id: number
  slot: number
  /** Tên người dùng đặt cho trình duyệt chứa nó. */
  name?: string
  pages: SavedPage[]
  activePageId: number
}

interface SavedSession {
  browsers: SavedBrowser[]
  activeId: number | null
  /** Thứ tự các tab trên dải tab (id trang). Phiên của 0.70.0 không có. */
  pageOrder: number[]
}

/** Phần TabManager cần để dựng lại. */
export interface StartupTabs {
  restore(id: number, pages: SavedPage[], activePageId: number, slot?: number): void
  prepare(accountId: number, slot?: number): void
  arrange(pageOrder: readonly number[]): void
  activate(id: number): void
  renameBrowser(id: number, name: string): void
  has(id: number): boolean
  snapshot(): TabsSnapshot
}

export interface StartupDeps {
  read(key: string): string | null
  write(key: string, value: string): void
  /** Tài khoản còn đó (chưa vào Thùng rác). */
  accountExists(id: number): boolean
}

const isId = (v: unknown): v is number => Number.isSafeInteger(v)

function isPage(v: unknown): v is SavedPage {
  const p = v as Partial<Record<keyof SavedPage, unknown>> | null
  return (
    typeof p === 'object' &&
    p !== null &&
    isId(p.id) &&
    typeof p.home === 'boolean' &&
    typeof p.url === 'string' &&
    /^https?:\/\//i.test(p.url) &&
    typeof p.title === 'string'
  )
}

function parse(text: string | null): unknown {
  try {
    return JSON.parse(text ?? 'null')
  } catch {
    return null
  }
}

/** Phiên đã nhớ; phần hỏng thì bỏ. */
function readSession(text: string | null): SavedSession {
  const data = parse(text) as {
    browsers?: unknown
    activeId?: unknown
    pageOrder?: unknown
  } | null
  const browsers: SavedBrowser[] = []
  for (const item of Array.isArray(data?.browsers) ? (data.browsers as unknown[]) : []) {
    const b = item as Partial<Record<keyof SavedBrowser, unknown>> | null
    if (!b || !isId(b.id) || !isId(b.slot) || b.slot < 1 || !isId(b.activePageId)) continue
    const pages = Array.isArray(b.pages) ? b.pages.filter(isPage) : []
    // Trang chủ luôn đứng đầu; mất trang chủ thì chỉ mở lại ở trang chủ của loại.
    if (!pages[0]?.home) pages.length = 0
    const saved: SavedBrowser = { id: b.id, slot: b.slot, pages, activePageId: b.activePageId }
    if (typeof b.name === 'string' && b.name !== '') saved.name = b.name
    browsers.push(saved)
  }
  return {
    browsers,
    activeId: isId(data?.activeId) ? data.activeId : null,
    pageOrder: Array.isArray(data?.pageOrder) ? data.pageOrder.filter(isId) : [],
  }
}

export class Startup {
  /** Đã dựng lại xong: từ đây mới nhớ phiên, để không ghi đè phiên trước khi chưa mở khóa. */
  private started = false
  private pending: TabsSnapshot | null = null
  private timer: ReturnType<typeof setTimeout> | null = null

  constructor(private readonly deps: StartupDeps) {}

  choice(): StartupChoice {
    const mode = this.deps.read(MODE_KEY)
    return {
      startupMode: STARTUP_MODES.find((m) => m === mode) ?? 'continue',
      startupAccounts: this.savedAccounts().filter((id) => this.deps.accountExists(id)),
    }
  }

  setChoice(patch: Partial<StartupChoice>): void {
    if (patch.startupMode !== undefined) this.deps.write(MODE_KEY, patch.startupMode)
    if (patch.startupAccounts !== undefined)
      this.deps.write(ACCOUNTS_KEY, JSON.stringify(patch.startupAccounts))
  }

  /**
   * Gọi mỗi lần mở khóa, chỉ làm ở lần đầu: dựng lại trình duyệt "Trống" (luôn giữ) và các tài khoản
   * theo lựa chọn, rồi chuyển tới trình duyệt cần xem. Trả các tài khoản vừa dựng để tải ở nền.
   */
  start(
    tabs: StartupTabs,
    blanks: readonly { id: number; pages: SavedPage[]; activePageId: number }[],
  ): number[] {
    if (this.started) return []
    const { startupMode, startupAccounts } = this.choice()
    const session = readSession(this.deps.read(SESSION_KEY))
    const blankById = new Map(blanks.map((blank) => [blank.id, blank]))
    let wanted: number | null = null
    if (startupMode === 'continue') {
      for (const saved of session.browsers) {
        // Trang của trình duyệt "Trống" lấy ở nơi nó tự nhớ, ở đây chỉ dùng số thứ tự.
        const from = saved.id < 0 ? blankById.get(saved.id) : saved
        if (from) tabs.restore(saved.id, from.pages, from.activePageId, saved.slot)
        if (saved.id > 0 && saved.pages.length === 0) tabs.prepare(saved.id, saved.slot)
      }
      tabs.arrange(session.pageOrder)
      wanted = session.activeId
    }
    for (const blank of blanks)
      if (!tabs.has(blank.id)) tabs.restore(blank.id, blank.pages, blank.activePageId)
    // Ngoài "tiếp tục như lần trước" thì chỉ trình duyệt "Trống" còn là trình duyệt cũ.
    for (const { id, name } of session.browsers)
      if (name && tabs.has(id) && (startupMode === 'continue' || id < 0))
        tabs.renameBrowser(id, name)
    if (startupMode === 'accounts') {
      for (const id of startupAccounts) tabs.prepare(id)
      wanted = startupAccounts[0] ?? null
    }
    this.started = true
    try {
      if (wanted !== null && tabs.has(wanted)) tabs.activate(wanted)
    } catch {
      // Không mở được trang đang xem thì vẫn vào app, ở màn chào.
    }
    const snapshot = tabs.snapshot()
    this.remember(snapshot)
    return snapshot.tabs
      .filter((tab) => tab.id > 0 && tab.status === 'unloaded')
      .map((tab) => tab.id)
  }

  /** Các trình duyệt vừa đổi: ghi lại sau `SAVE_DELAY_MS`. */
  remember(snapshot: TabsSnapshot): void {
    if (!this.started) return
    this.pending = snapshot
    this.timer ??= setTimeout(() => this.flush(), SAVE_DELAY_MS)
  }

  /** Ghi ngay phần đang chờ (lúc thoát app). */
  flush(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    if (!this.pending) return
    const { tabs, activeId, pageOrder, browserNames } = this.pending
    this.pending = null
    const session: SavedSession = {
      browsers: tabs.map(({ id, slot, pages, activePageId }) => ({
        id,
        slot,
        name: browserNames?.[slot],
        pages: pages.map(({ id: pageId, home, url, title }) => ({ id: pageId, home, url, title })),
        activePageId,
      })),
      activeId,
      pageOrder,
    }
    const text = JSON.stringify(session)
    if (text !== this.deps.read(SESSION_KEY)) this.deps.write(SESSION_KEY, text)
  }

  private savedAccounts(): number[] {
    const ids = parse(this.deps.read(ACCOUNTS_KEY))
    return Array.isArray(ids) ? ids.filter(isId) : []
  }
}
