// Trang web nào đang xem toàn màn hình (docs/plans/trang-toan-man-hinh.md).

export interface FullScreenDeps<V> {
  /** Bảo trang thoát toàn màn hình (Electron thu cửa sổ theo). */
  exitPage(view: V): void
  /** Thu cửa sổ khi trang đang toàn màn hình bị đóng. */
  exitWindow(): void
}

export class FullScreen<V extends object> {
  private view: V | null = null

  constructor(private readonly deps: FullScreenDeps<V>) {}

  /** View đang toàn màn hình; null nếu không có. */
  get current(): V | null {
    return this.view
  }

  /** Trang vừa vào toàn màn hình; `shown` là view đang hiện trên màn hình. */
  entered(view: V, shown: V | null): void {
    if (view !== shown) {
      this.deps.exitPage(view)
      return
    }
    const previous = this.view
    this.view = view
    if (previous !== null && previous !== view) this.deps.exitPage(previous)
  }

  /** Trang vừa thoát toàn màn hình. Trả true nếu nó là `current`. */
  left(view: V): boolean {
    if (view !== this.view) return false
    this.view = null
    return true
  }

  /** View đang hiện vừa đổi: trang toàn màn hình không còn hiện thì cho thoát. */
  keepOnly(shown: V | null): void {
    const view = this.view
    if (view === null || view === shown) return
    this.view = null
    this.deps.exitPage(view)
  }

  /** View sắp bị đóng. */
  closed(view: V): void {
    if (view !== this.view) return
    this.view = null
    this.deps.exitWindow()
  }
}
