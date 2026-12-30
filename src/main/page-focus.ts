/** Phần của WebContents mà `PageFocus` dùng (để test bằng đối tượng giả). */
export interface FocusTarget {
  on(event: 'focus', listener: () => void): unknown
  focus(): void
  isFocused(): boolean
  isDestroyed(): boolean
}

export interface PageFocusDeps {
  /** Khung app (thanh bên, thanh địa chỉ, hộp thoại). */
  ui: FocusTarget
  /** Trang đang xem, kể cả khi hộp thoại hay danh sách gợi ý đang che; null nếu không có. */
  current(): FocusTarget | null
  /** Trang đang hiện trên màn hình; null nếu đang bị che hoặc không có. */
  shown(): FocusTarget | null
  /** Cửa sổ đang được dùng và không bị khóa (lúc khóa thì lớp khóa tự giữ con trỏ). */
  active(): boolean
  /** Chờ một nhịp: đang chuyển con trỏ thì `focus()` bị bỏ qua. */
  later(fn: () => void): void
}

/**
 * Electron đưa con trỏ bàn phím vào trang mỗi khi trang bắt đầu tải, kể cả trang người dùng không thấy (tab
 * mở lại lúc khởi động, tài khoản luôn chạy, trang bị hộp thoại che): khi đó trả con trỏ về trang đang xem
 * hoặc khung app, để chữ đang gõ không rơi vào tài khoản khác. Trang đang hiện thì vẫn nhận con trỏ khi tải.
 */
export class PageFocus {
  private inPage = false
  /** Trang đang bị che mà app chủ ý đưa con trỏ vào (`focusPage`). */
  private wanted: FocusTarget | null = null
  /** Trang giành con trỏ lúc cửa sổ không được dùng: trả lại khi người dùng quay về. */
  private stolen: FocusTarget | null = null
  /** Trang nhận con trỏ lúc đang ẩn: Chromium lấy lại khi hình chiếu của trang tắt (`TabArea`). */
  private tookHidden: FocusTarget | null = null

  constructor(private readonly deps: PageFocusDeps) {
    deps.ui.on('focus', () => {
      this.inPage = false
      this.wanted = null
    })
  }

  /** Theo dõi một trang web của tab. */
  watch(page: FocusTarget): void {
    page.on('focus', () => {
      this.tookHidden = page === this.deps.shown() ? null : page
      if (this.mayHold(page)) this.inPage = true
      else this.deps.later(() => this.giveBack(page))
    })
  }

  /** Đưa con trỏ về trang đang xem, kể cả khi nó còn bị danh sách gợi ý của ô địa chỉ che. */
  focusPage(): void {
    const page = this.deps.current()
    // `focus()` không làm gì với trang đang giữ con trỏ, nên phải rời ra rồi vào lại lúc trang đã hiện.
    if (page && page === this.tookHidden && page.isFocused()) this.deps.ui.focus()
    this.wanted = page
    page?.focus()
  }

  /** Người dùng vừa quay lại cửa sổ. */
  windowFocused(): void {
    const page = this.stolen
    if (page) this.deps.later(() => this.giveBack(page))
  }

  private mayHold(page: FocusTarget): boolean {
    return page === this.deps.shown() || (page === this.wanted && page === this.deps.current())
  }

  private giveBack(page: FocusTarget): void {
    this.stolen = null
    // Trong lúc chờ, con trỏ đã đi chỗ khác, hoặc chính trang này đã thành trang đang xem.
    if (page.isDestroyed() || !page.isFocused() || this.mayHold(page)) return
    if (!this.deps.active()) {
      this.stolen = page
      return
    }
    const current = this.deps.current()
    const owner = this.inPage && current && this.mayHold(current) ? current : this.deps.ui
    if (!owner.isDestroyed()) owner.focus()
  }
}
