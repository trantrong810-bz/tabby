// Tìm chữ trong trang đang xem (Ctrl+F), xem docs/plans/phim-tat-chrome.md.
import type { WebContents } from 'electron'
import type { FindResult } from '../shared/types'

/** Phần webContents mà PageFinder dùng (để test được bằng đối tượng giả). */
export type FindPage = Pick<
  WebContents,
  'findInPage' | 'stopFindInPage' | 'on' | 'removeListener' | 'isDestroyed'
>

export interface PageFinderDeps {
  /** Kết quả mới cho thanh tìm; null = chưa tìm gì (vừa dừng, hoặc trang vừa đổi). */
  publish(result: FindResult | null): void
}

interface FoundResult {
  requestId: number
  matches: number
  activeMatchOrdinal: number
  finalUpdate: boolean
}

interface Handlers {
  found: (_event: unknown, result: FoundResult) => void
  navigate: () => void
}

/** Mỗi lúc chỉ tìm ở một trang. */
export class PageFinder {
  private page: FindPage | null = null
  private text: string | null = null
  private requestId: number | null = null
  private handlers: Handlers | null = null

  constructor(private readonly deps: PageFinderDeps) {}

  /** Tìm `text`; gọi lại với cùng chữ thì tới chỗ sau (`forward`) hoặc chỗ trước. */
  find(page: FindPage, text: string, forward: boolean): void {
    if (!text) {
      this.stop()
      return
    }
    if (page.isDestroyed()) return
    if (page !== this.page) {
      this.leavePage('clearSelection')
      this.attach(page)
    }
    const sameSession = this.text === text && this.requestId !== null
    this.text = text
    this.requestId = page.findInPage(text, { forward, findNext: !sameSession })
  }

  /** Thôi tìm, bỏ tô màu; chỗ đang đứng thành vùng chọn như Chrome. */
  stop(): void {
    if (!this.page) return
    this.leavePage('keepSelection')
    this.deps.publish(null)
  }

  private attach(page: FindPage): void {
    const found = (_event: unknown, result: FoundResult): void => {
      if (!result.finalUpdate) return
      if (this.requestId === null || result.requestId !== this.requestId) return
      this.deps.publish({ matches: result.matches, active: result.activeMatchOrdinal })
    }
    const navigate = (): void => {
      this.text = null
      this.requestId = null
      this.deps.publish(null)
    }
    this.handlers = { found, navigate }
    this.page = page
    this.text = null
    this.requestId = null
    page.on('found-in-page', found)
    page.on('did-navigate', navigate)
  }

  private leavePage(mode: 'clearSelection' | 'keepSelection'): void {
    const page = this.page
    if (!page) return
    if (!page.isDestroyed()) page.stopFindInPage(mode)
    const handlers = this.handlers
    if (handlers) {
      page.removeListener('found-in-page', handlers.found)
      page.removeListener('did-navigate', handlers.navigate)
    }
    this.handlers = null
    this.page = null
    this.text = null
    this.requestId = null
  }
}
