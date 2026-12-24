// Tab trang vừa đóng của từng trình duyệt riêng, cho Ctrl+Shift+T (docs/plans/phim-tat-chrome.md).

/** Số tab nhớ tối đa mỗi trình duyệt. */
export const MAX_CLOSED_PAGES = 10

export interface ClosedPage {
  url: string
  title: string
  /** Vị trí trong dải tab lúc đóng. */
  index: number
}

export class ClosedPages {
  private readonly stacks = new Map<number, ClosedPage[]>()

  /** Ghi nhận tab vừa đóng. */
  push(browserId: number, page: ClosedPage): void {
    const stack = this.stacks.get(browserId) ?? []
    stack.push(page)
    if (stack.length > MAX_CLOSED_PAGES) stack.splice(0, stack.length - MAX_CLOSED_PAGES)
    this.stacks.set(browserId, stack)
  }

  /** Lấy ra tab đóng gần nhất; null nếu không còn. */
  pop(browserId: number): ClosedPage | null {
    const stack = this.stacks.get(browserId)
    if (!stack || stack.length === 0) return null
    const page = stack.pop() ?? null
    if (stack.length === 0) this.stacks.delete(browserId)
    return page
  }

  /** Trình duyệt đã đóng: quên các tab của nó. */
  forget(browserId: number): void {
    this.stacks.delete(browserId)
  }
}
