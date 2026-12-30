// Kiểu dùng chung của phần quản lý tab (tabs.ts và các phần của nó).
import type { WebContents } from 'electron'
import type {
  BlankBrowser,
  PageSave,
  PageState,
  Rect,
  TabStatus,
  TabsSnapshot,
} from '../shared/types'
import type { OpenPageHandler } from './tab-security'

/** Phần của WebContentsView mà TabManager dùng (để test được bằng đối tượng giả). */
export interface TabView {
  webContents: WebContents
  setBounds(rect: Rect): void
  setVisible(visible: boolean): void
  setBorderRadius(radius: number): void
}

export interface TabHost {
  addView(view: TabView): void
  removeView(view: TabView): void
  /** Gửi ảnh chụp trạng thái tab cho giao diện. */
  publish(snapshot: TabsSnapshot): void
  /** Toàn bộ vùng nội dung cửa sổ, cho trang đang toàn màn hình. */
  fullArea(): Rect
  /** Vừa xếp lại các trang (đổi tab, đổi vùng, ẩn/hiện): lớp nổi trên trang đi theo. */
  onLayout?(): void
  /** Thu cửa sổ khi trang đang toàn màn hình bị đóng. */
  exitFullScreen(): void
}

export interface TabManagerDeps {
  host: TabHost
  /** Tạo view với createTabWebPreferences(partition) và đã cài quyền/UA cho session. */
  createView(partition: string): TabView
  /** uid và trang chủ của tài khoản chưa xóa; null nếu không có. */
  resolveAccount(accountId: number): { uid: string; homeUrl: string } | null
  /** Trang của tài khoản báo favicon mới (page-favicon-updated): URL theo thứ tự trang khai báo. */
  onFavicon?(accountId: number, urls: string[]): void
  /** Trang chính điều hướng xong (lịch sử gợi ý ô địa chỉ). */
  onVisit?(accountId: number, url: string, title: string): void
  onTitle?(accountId: number, url: string, title: string): void
  /** Đóng băng (ngủ) hoặc chạy lại trang. Không có thì tab "ngủ" chỉ là ẩn (Chromium tự giảm tốc). */
  setFrozen?(wc: WebContents, frozen: boolean): void
  /** Menu chuột phải của trang và các cửa sổ con (src/main/page-menu-setup.ts). */
  watchMenu?(wc: WebContents, partition: string, openPage: OpenPageHandler): void
  /** Mức zoom nhớ theo trang (src/main/zoom.ts). Không có thì zoom không được nhớ. */
  zoom?: { get(url: string): number; set(url: string, factor: number): void }
  /** Đồng hồ (ms), để test. Mặc định Date.now. */
  now?(): number
  /**
   * Chạy trước khi tải trang (áp proxy riêng của tài khoản, src/main/proxies.ts). Lỗi thì không tải
   * trang (không bao giờ đi mạng thật khi chưa áp được proxy).
   */
  prepareLoad?(partition: string, wc: WebContents): Promise<void>
  /** Tạo tab "Trống" chưa có loại (nút +, Ctrl+T); trả id âm, `resolveAccount` cho trang chủ của nó. */
  newBlank?(): number
  /** Trình duyệt "Trống" (id âm): loại và proxy. */
  blankState?(browserId: number): BlankBrowser | null
  /** Trang nào thuộc tài khoản nào, có lưu được không. */
  pageSaves?(browserId: number, pages: PageState[]): Record<number, PageSave>
  /** Trang của trình duyệt "Trống" mà tài khoản được lưu từ đó; null nếu không có. */
  savedIn?(accountId: number): { browserId: number; pageId: number } | null
  /** Vừa mở trình duyệt của tài khoản, trước khi tải trang. */
  onOpened?(id: number, resumed: boolean): void
  /** Trình duyệt vừa bị đóng hẳn (không gọi khi chỉ đóng để trả RAM). */
  onClosed?(id: number): void
  /** Trang chính không tải được: trả trang thay thế (data:, vd "Proxy không kết nối được") hoặc null. */
  failedLoadPage?(partition: string, errorCode: number, url: string): string | null
}

export interface PageEntry {
  id: number
  home: boolean
  /** null khi chưa tải (trang mở lại sau khi trả RAM) hoặc đã đóng để trả RAM. */
  view: TabView | null
  /** Trang và tiêu đề cuối, để tải lại. */
  url: string
  title: string
}

export interface TabEntry {
  /** Trình duyệt chứa các trang này (TabState.slot); nhiều tài khoản chung số được. */
  slot: number
  /** Trang chủ luôn đứng đầu. */
  pages: PageEntry[]
  activePageId: number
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
