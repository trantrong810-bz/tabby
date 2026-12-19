import type { TabState } from '../../../shared/types'

export interface PageStripProps {
  /** Tài khoản đang xem; vẽ `tab.pages`, trang đang xem là `tab.activePageId`. */
  tab: TabState
  onActivate: (pageId: number) => void
  /** Không gọi cho trang chủ (trang chủ không có nút đóng). */
  onClose: (pageId: number) => void
  /** Nút +: mở trang chủ của tài khoản thành trang mới. */
  onNewPage: () => void
}

/**
 * Dải tab ngang các trang trong tài khoản đang xem (ui-dot-4), đặt trên thanh địa chỉ.
 * `<div className="page-strip">` chứa `role="tablist"` nhãn t('pages.label'),
 * `aria-orientation="horizontal"`, class `page-tabs`. Mỗi trang: `<div className="page-tab">`
 * (+ `active` khi là trang đang xem, + `loading` khi đang tải) chứa nút `role="tab"` class
 * `page-tab-button`, `aria-selected`, `title` = tên trang, chữ = tên trang (tiêu đề; trống thì
 * t('pages.home') với trang chủ, t('pages.untitled') với trang khác), bấm → onActivate(id).
 * Trang không phải trang chủ có nút đóng `btn btn-icon btn-sm page-tab-close` nhãn
 * t('pages.close', { title }) với CloseIcon, bấm → onClose(id). Sau danh sách: nút
 * `btn btn-icon btn-sm page-new` nhãn t('pages.new') với PlusIcon → onNewPage.
 * Hợp đồng: PageStrip.test.tsx.
 * TODO(DeepSeek, Task 1 của docs/plans/ui-dot-4.md): viết thân component.
 */
export function PageStrip(props: PageStripProps) {
  void props
  return null
}
