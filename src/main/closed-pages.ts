// Tab trang vừa đóng của từng trình duyệt riêng, cho Ctrl+Shift+T (docs/plans/phim-tat-chrome.md).

/** Số tab nhớ tối đa mỗi trình duyệt. */
export const MAX_CLOSED_PAGES = 10

export interface ClosedPage {
  /** Tài khoản (hoặc "Trống") của tab. */
  accountId: number
  /** Số của trình duyệt lúc đóng. */
  slot: number
  url: string
  title: string
  /** Vị trí trong dải tab lúc đóng. */
  index: number
}

export class ClosedPages {
  /** Cũ trước, mới sau. */
  private pages: ClosedPage[] = []

  /** Ghi nhận tab vừa đóng. */
  push(page: ClosedPage): void {
    this.pages.push(page)
    const same = this.pages.filter((p) => p.slot === page.slot)
    if (same.length > MAX_CLOSED_PAGES) this.pages.splice(this.pages.indexOf(same[0]!), 1)
  }

  /** Lấy ra tab đóng gần nhất thỏa `wanted`; null nếu không còn. */
  pop(wanted: (page: ClosedPage) => boolean): ClosedPage | null {
    const page = [...this.pages].reverse().find(wanted)
    if (!page) return null
    this.pages.splice(this.pages.indexOf(page), 1)
    return page
  }

  /** Quên các tab thỏa `unwanted` (tài khoản hoặc trình duyệt đã đóng). */
  forget(unwanted: (page: ClosedPage) => boolean): void {
    this.pages = this.pages.filter((page) => !unwanted(page))
  }
}
