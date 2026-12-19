import type { UpdateState } from '../../../shared/types'

export interface UpdateSettingsProps {
  /** Phiên bản đang chạy; `null` khi chưa nạp xong (hiện "…"). */
  version: string | null
  /** Trạng thái cập nhật hiện tại (từ useUpdateState). */
  state: UpdateState
  /** Kiểm tra bản mới ngay (window.api.checkForUpdates). Có thể ném lỗi. */
  onCheck: () => Promise<UpdateState>
  /** "Cập nhật" / "Tải bản MSI mới" / "Thử lại" (window.api.downloadUpdate). */
  onDownload: () => void
  /** "Khởi động lại ngay" (window.api.installUpdate). */
  onInstall: () => void
}

/**
 * Mục "Cập nhật" trong Cài đặt (ui-dot-1): phiên bản đang chạy, nút kiểm tra bản mới,
 * và hành động theo `state` (tải, tiến độ, khởi động lại, lỗi). Hợp đồng: UpdateSettings.test.tsx.
 * TODO(DeepSeek, Task 2 của docs/plans/ui-dot-1.md): viết thân component.
 */
export function UpdateSettings(props: UpdateSettingsProps) {
  void props
  return null
}
