// Lớp khóa tạm: một trang giao diện trong suốt đặt trên cùng cửa sổ (trên cả trang web của tab),
// vẽ hộp nhập PIN và nhận hết chuột/bàn phím, nên app phía sau vẫn chạy và hiện nhưng không thao
// tác được tới khi mở khóa (chủ dự án, 2026-12-20). CHỈ CLAUDE sửa file này.
import type { Rect } from '../shared/types'

/** Phần của WebContentsView mà lớp khóa dùng (để test bằng đối tượng giả). */
export interface LockOverlayView {
  setBounds(rect: Rect): void
  focus(): void
  /** Đăng ký khi trang lớp khóa mất focus. */
  onBlur(listener: () => void): void
}

export interface LockOverlayDeps {
  /** Tạo view (tải trang giao diện ở chế độ lớp khóa). Chỉ gọi một lần, lần khóa đầu tiên. */
  createView(): LockOverlayView
  /** Thêm vào cuối danh sách view của cửa sổ (nằm trên cùng). */
  addView(view: LockOverlayView): void
  removeView(view: LockOverlayView): void
  /** Vùng nội dung của cửa sổ (tọa độ trong cửa sổ). */
  bounds(): Rect
  windowFocused(): boolean
}

export class LockOverlay {
  private view: LockOverlayView | null = null
  private visible = false

  constructor(private readonly deps: LockOverlayDeps) {}

  get shown(): boolean {
    return this.visible
  }

  show(): void {
    const view = this.ensureView()
    if (this.visible) this.deps.removeView(view)
    this.deps.addView(view)
    this.visible = true
    view.setBounds(this.deps.bounds())
    // Khóa lúc cửa sổ ở nền (tự khóa, Win+L): không giành focus, chờ cửa sổ được chọn lại.
    if (this.deps.windowFocused()) view.focus()
  }

  /** Cửa sổ vừa được chọn lại: đưa bàn phím vào hộp PIN. */
  windowFocused(): void {
    if (this.visible && this.view) this.view.focus()
  }

  hide(): void {
    if (!this.visible || !this.view) return
    this.deps.removeView(this.view)
    this.visible = false
  }

  /** Gọi sau khi thêm view khác (tab mở trong lúc khóa) để lớp khóa vẫn nằm trên cùng. */
  raise(): void {
    if (!this.visible || !this.view) return
    this.deps.removeView(this.view)
    this.deps.addView(this.view)
  }

  resize(): void {
    if (this.visible && this.view) this.view.setBounds(this.deps.bounds())
  }

  private ensureView(): LockOverlayView {
    if (this.view) return this.view
    const view = this.deps.createView()
    // Trang tab hoặc giao diện chính giành focus trong lúc khóa: lấy lại để không gõ được vào đó.
    view.onBlur(() => {
      if (this.visible && this.deps.windowFocused()) view.focus()
    })
    this.view = view
    return view
  }
}
