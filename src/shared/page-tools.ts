// Việc làm trên trang đang xem mà khung app phải hiện: tìm chữ, mã QR, tin báo của menu chuột phải.
// CHỈ CLAUDE sửa file này.
import type { FindResult } from './types'

/** Tin báo của menu chuột phải trong trang: đã chép gì, dán ở đâu, hoặc vì sao không làm được. */
export type PageNoticeKind = 'geminiPage' | 'geminiText' | 'lensPaste' | 'notArticle'

/** Mã QR của địa chỉ trang; `image` là PNG data URL. */
export interface PageQr {
  url: string
  image: string
}

/** Việc của menu chuột phải mà khung app phải hiện. */
export type PageToolEvent = ({ kind: 'qr' } & PageQr) | { kind: 'notice'; notice: PageNoticeKind }

/** Phần `window.api` của các việc trên. */
export interface PageToolsApi {
  /** Tìm chữ ở trang đang xem; cùng chữ thì tới chỗ sau/trước, chữ trống thì thôi tìm. */
  findInPage: (browserId: number, text: string, forward: boolean) => Promise<void>
  /** Thôi tìm; `focusPage`: đưa con trỏ về trang. */
  stopFind: (focusPage: boolean) => Promise<void>
  /** Trả hàm hủy đăng ký. */
  onFindResult: (listener: (result: FindResult | null) => void) => () => void
  /** Chép ảnh mã QR đang hiện. */
  copyQrCode: () => Promise<void>
  /** Lưu ảnh mã QR đang hiện vào Downloads\Tabby. */
  saveQrCode: () => Promise<void>
  onPageTool: (listener: (event: PageToolEvent) => void) => () => void
}
