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
  /** Trang đang xem, kể cả khi hộp thoại đang che; null nếu không có. */
  viewed(): FocusTarget | null
  /** Cửa sổ đang được dùng và không bị khóa (lúc khóa thì lớp khóa tự giữ con trỏ). */
  active(): boolean
  /** Chờ một nhịp: đang chuyển con trỏ thì `focus()` bị bỏ qua. */
  later(fn: () => void): void
}

/**
 * Giữ con trỏ bàn phím ở chỗ người dùng đang gõ. Electron đưa con trỏ vào trang mỗi khi trang bắt đầu
 * tải, kể cả trang ở nền (tab mở lại lúc khởi động, tài khoản luôn chạy, trang tải lại): khi đó trả con
 * trỏ về trang đang xem hoặc khung app, để chữ đang gõ không rơi vào tài khoản khác.
 */
export class PageFocus {
  private inPage = false

  constructor(private readonly deps: PageFocusDeps) {
    deps.ui.on('focus', () => {
      this.inPage = false
    })
  }

  /** Theo dõi một trang web của tab. */
  watch(page: FocusTarget): void {
    page.on('focus', () => {
      if (this.deps.viewed() === page) {
        this.inPage = true
        return
      }
      this.deps.later(() => this.giveBack(page))
    })
  }

  private giveBack(page: FocusTarget): void {
    if (page.isDestroyed() || !page.isFocused() || !this.deps.active()) return
    const owner = this.inPage ? this.deps.viewed() : this.deps.ui
    // Trong lúc chờ, chính trang này đã thành trang đang xem.
    if (!owner || owner === page || owner.isDestroyed()) return
    owner.focus()
  }
}
