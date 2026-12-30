// Trang nào hiện trên màn hình, ở vùng nào, có đang toàn màn hình không.
import type { WebContents } from 'electron'
import { PAGE_RADIUS } from '../shared/theme'
import type { Rect } from '../shared/types'
import { FullScreen } from './full-screen'
import type { TabEntry, TabHost, TabView } from './tab-types'

/** Isolated world của lệnh thoát toàn màn hình: trang không ghi đè được `exitFullscreen`. */
const FULL_SCREEN_WORLD = 1001

export class PageStage {
  private area: Rect | null = null
  /** Kích thước gần nhất của vùng trang; tab ẩn vẫn giữ cỡ này để MCP chụp ảnh được. */
  private lastArea: Rect = { x: 0, y: 0, width: 1280, height: 800 }
  /** Trang đang chiếm cả màn hình (nút toàn màn hình của YouTube...). */
  private readonly fullScreen = new FullScreen<TabView>({
    exitPage: (view) => {
      view.webContents
        .executeJavaScriptInIsolatedWorld(FULL_SCREEN_WORLD, [
          { code: 'document.fullscreenElement && document.exitFullscreen()' },
        ])
        .catch(() => undefined)
    },
    exitWindow: () => this.host.exitFullScreen(),
  })

  /** `tabs`: mọi tài khoản đang mở. `active`: view đang xem của tài khoản đang chọn. */
  constructor(
    private readonly host: TabHost,
    private readonly tabs: ReadonlyMap<number, TabEntry>,
    private readonly active: () => TabView | null,
  ) {}

  setArea(rect: Rect | null): void {
    this.area = rect
    if (rect && rect.width > 0 && rect.height > 0) this.lastArea = rect
    this.layout()
  }

  /** Vùng nội dung cửa sổ vừa đổi cỡ: trang toàn màn hình đi theo. */
  windowResized(): void {
    if (this.fullScreen.current) this.layout()
  }

  /** Cho trang thôi toàn màn hình (Ctrl+K, Ctrl+L cần thấy giao diện app). */
  exitFullScreen(): void {
    if (!this.fullScreen.current) return
    this.fullScreen.keepOnly(null)
    this.layout()
  }

  /** Trang của tab chỉ được toàn màn hình khi đang hiện. Popup (cửa sổ riêng) thì luôn được. */
  canGoFullScreen(wc: WebContents): boolean {
    if (this.shownView()?.webContents === wc) return true
    return ![...this.tabs.values()].some((entry) =>
      entry.pages.some((page) => page.view?.webContents === wc),
    )
  }

  /** Trang đang hiện trên màn hình và vùng của nó (ảnh nền mờ khi khóa); null nếu không có. */
  visiblePage(): { webContents: WebContents; area: Rect } | null {
    const view = this.shownView()
    if (!view || !this.area) return null
    const area = view === this.fullScreen.current ? this.host.fullArea() : this.area
    return { webContents: view.webContents, area }
  }

  /** Trang đang phủ kín cửa sổ (video toàn màn hình). */
  get inFullScreen(): boolean {
    return this.fullScreen.current !== null
  }

  /** Vùng trang đang hiện (khác rỗng). */
  get visible(): boolean {
    return this.area !== null && this.area.width > 0 && this.area.height > 0
  }

  /** View đang hiện trên màn hình; null nếu vùng trang rỗng hoặc chưa có trang nào tải. */
  private shownView(): TabView | null {
    return this.visible ? this.active() : null
  }

  /** Gắn view mới vào cửa sổ, còn ẩn. */
  add(view: TabView): void {
    view.setBounds(this.lastArea)
    view.setVisible(false)
    this.host.addView(view)
  }

  /** Bỏ view khỏi cửa sổ, trước khi đóng trang. */
  remove(view: TabView): void {
    this.fullScreen.closed(view)
    this.host.removeView(view)
  }

  enteredFullScreen(view: TabView): void {
    this.fullScreen.entered(view, this.shownView())
    this.layout()
  }

  leftFullScreen(view: TabView): void {
    if (this.fullScreen.left(view)) this.layout()
  }

  /**
   * Chỉ trang đang xem của tab đang chọn hiện, đúng vùng giao diện báo (cả cửa sổ nếu trang đang toàn
   * màn hình); vùng rỗng thì ẩn hết. Trang toàn màn hình không còn hiện thì cho thoát.
   */
  layout(): void {
    this.fullScreen.keepOnly(this.shownView())
    const shown = this.visiblePage()
    for (const entry of this.tabs.values()) {
      for (const page of entry.pages) {
        const view = page.view
        if (!view) continue
        if (view.webContents === shown?.webContents) {
          view.setBounds(shown.area)
          // Trang là thẻ bo góc trong khung app; toàn màn hình thì phủ kín, không bo.
          view.setBorderRadius(this.inFullScreen ? 0 : PAGE_RADIUS)
          view.setVisible(true)
        } else {
          view.setBounds(this.lastArea)
          view.setVisible(false)
        }
      }
    }
    this.host.onLayout?.()
  }
}
