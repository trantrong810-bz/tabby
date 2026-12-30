// Dải tab của từng trình duyệt riêng (theo `slot`): thứ tự tab, tên trình duyệt, tab vừa đóng.
import { ClosedPages, type ClosedPage } from './closed-pages'
import { isWebUrl } from './partitions'
import { pageState } from './tab-pages'
import type { PageEntry, TabEntry } from './tab-types'

export interface StripTab {
  /** Tài khoản (hoặc "Trống") của tab. */
  id: number
  entry: TabEntry
  page: PageEntry
}

export class BrowserStrips {
  /** Tên người dùng đặt cho trình duyệt (theo `slot`); đóng trình duyệt thì quên. */
  private readonly names = new Map<number, string>()
  /** Dải tab của từng trình duyệt (theo `slot`): id trang của mọi tài khoản trong đó, theo thứ tự. */
  private readonly strips = new Map<number, number[]>()
  /** Trang vừa đóng, để mở lại (Ctrl+Shift+T). */
  private readonly closedPages = new ClosedPages()

  /** `tabs`: mọi tài khoản đang mở, do TabManager giữ. */
  constructor(private readonly tabs: ReadonlyMap<number, TabEntry>) {}

  has(slot: number): boolean {
    return this.strips.has(slot)
  }

  /** Số trống nhỏ nhất, tính từ 1. */
  freeSlot(): number {
    let slot = 1
    while (this.strips.has(slot)) slot++
    return slot
  }

  /** Id trang của mọi trình duyệt, theo thứ tự. */
  pageOrder(): number[] {
    return [...this.strips.values()].flat()
  }

  /** Id trang của một trình duyệt, theo thứ tự. */
  pageIds(slot: number): readonly number[] {
    return this.strips.get(slot) ?? []
  }

  /** Thêm các trang vào dải tab. `at`: vị trí, mặc định là cuối. */
  add(slot: number, pageIds: readonly number[], at?: number): void {
    const strip = this.strips.get(slot) ?? []
    this.strips.set(slot, strip)
    strip.splice(at ?? strip.length, 0, ...pageIds)
  }

  /** Bỏ các trang khỏi dải tab; trình duyệt không còn tab nào thì quên luôn. */
  leave(slot: number, pageIds: readonly number[]): void {
    const strip = this.pageIds(slot).filter((id) => !pageIds.includes(id))
    if (strip.length > 0) this.strips.set(slot, strip)
    else {
      this.strips.delete(slot)
      this.names.delete(slot)
      this.closedPages.forget((page) => page.slot === slot)
    }
  }

  /** Mọi tab của trình duyệt theo thứ tự, kèm tài khoản của nó. */
  tabsOf(slot: number): StripTab[] {
    const owners = [...this.tabs].filter(([, entry]) => entry.slot === slot)
    return this.pageIds(slot).flatMap((pageId) =>
      owners.flatMap(([id, entry]) => {
        const page = entry.pages.find((p) => p.id === pageId)
        return page ? [{ id, entry, page }] : []
      }),
    )
  }

  /** Tab đứng trước (không có thì đứng sau) trang này, không tính `accountId` khi `skipOwn`. */
  neighbor(
    entry: TabEntry,
    pageId: number,
    skipOwn: boolean,
  ): { id: number; pageId: number } | null {
    const strip = this.tabsOf(entry.slot)
    const at = strip.findIndex((tab) => tab.page.id === pageId)
    const wanted = (tab: StripTab): boolean => !skipOwn || tab.entry !== entry
    const next = strip.slice(0, at).reverse().find(wanted) ?? strip.slice(at + 1).find(wanted)
    return next ? { id: next.id, pageId: next.page.id } : null
  }

  /** Xếp lại các dải tab theo thứ tự đã nhớ (id trang); trang không có trong đó thì đứng cuối. */
  arrange(pageOrder: readonly number[]): void {
    const rank = new Map(pageOrder.map((id, i) => [id, i]))
    const at = (id: number): number => rank.get(id) ?? Infinity
    for (const [slot, strip] of this.strips)
      this.strips.set(
        slot,
        [...strip].sort((a, b) => (at(a) === at(b) ? 0 : at(a) - at(b))),
      )
  }

  /** Đặt tên trình duyệt; '' là về tên mặc định. */
  rename(slot: number, name: string): void {
    if (name === '') this.names.delete(slot)
    else this.names.set(slot, name)
  }

  /** Tên đã đặt, theo `slot`; undefined khi chưa trình duyệt nào có tên. */
  browserNames(): Record<number, string> | undefined {
    return this.names.size > 0 ? Object.fromEntries(this.names) : undefined
  }

  /** Mô tả trang sắp đóng để mở lại được; null nếu không phải trang web. */
  closedPage(accountId: number, entry: TabEntry, page: PageEntry): ClosedPage | null {
    const { url, title } = pageState(page)
    if (!isWebUrl(url)) return null
    const index = this.pageIds(entry.slot).indexOf(page.id)
    return { accountId, slot: entry.slot, url, title, index }
  }

  /** Ghi nhận trang vừa đóng (Ctrl+Shift+T). */
  rememberClosed(page: ClosedPage | null): void {
    if (page) this.closedPages.push(page)
  }

  /** Lấy ra trang đóng gần nhất thỏa `wanted`; null nếu không còn. */
  popClosed(wanted: (page: ClosedPage) => boolean): ClosedPage | null {
    return this.closedPages.pop(wanted)
  }

  /** Quên các trang đã đóng của tài khoản. */
  forgetClosed(accountId: number): void {
    this.closedPages.forget((page) => page.accountId === accountId)
  }
}
