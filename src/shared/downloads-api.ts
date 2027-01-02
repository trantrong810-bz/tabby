// Phần `window.api` của hộp Tải về. CHỈ CLAUDE sửa file này.
import type { ListChange } from './list-change'
import type { DownloadEntry } from './types'

/**
 * Tải file: mọi tab tự lưu vào Downloads\Tabby\ với tên `ID_tên gốc`; một danh sách chung
 * (200 dòng mới nhất). Mọi id là id của lượt tải.
 */
export interface DownloadsApi {
  listDownloads: () => Promise<DownloadEntry[]>
  /** Các dòng vừa đổi (ghép bằng `applyChange`). Trả hàm hủy đăng ký. */
  onDownloads: (listener: (change: ListChange<DownloadEntry>) => void) => () => void
  pauseDownload: (id: number) => Promise<void>
  resumeDownload: (id: number) => Promise<void>
  cancelDownload: (id: number) => Promise<void>
  /**
   * Mở file đã tải. File chạy được (`dangerous`) phải gọi với `confirmed` = true sau khi
   * người dùng xác nhận; không thì ném ConfirmRequiredError. File mất thì ném NotFoundError.
   */
  openDownload: (id: number, confirmed?: boolean) => Promise<void>
  /** Mở Explorer, chọn sẵn file (file mất thì mở thư mục Tabby). */
  showDownloadInFolder: (id: number) => Promise<void>
  /** Bỏ khỏi danh sách (file giữ nguyên); đang tải thì hủy. */
  removeDownloads: (ids: number[]) => Promise<void>
  /** Bỏ mọi dòng không còn tải khỏi danh sách (file giữ nguyên). Trả số dòng đã bỏ. */
  clearDownloads: () => Promise<number>
}
