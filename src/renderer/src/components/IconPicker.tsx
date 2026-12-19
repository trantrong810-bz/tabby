export interface IconPickerProps {
  /** Tên loại (cho xem trước bằng chữ cái đầu). */
  name: string
  /** Icon riêng hiện tại (`lucide:<tên>` hoặc PNG data URL); null = tự động. */
  value: string | null
  /** Favicon tự động (để xem trước). */
  autoIcon: string | null
  /** Chọn một icon Lucide: nhận `lucide:<tên>`. */
  onPickLucide: (icon: string) => void
  /** Bấm "Tải ảnh lên…" (main mở hộp chọn file). */
  onUpload: () => void
  /** Bấm "Dùng icon tự động". */
  onReset: () => void
  /** Đang lưu: tắt các nút. */
  busy?: boolean
}

/**
 * Chọn icon riêng cho loại tài khoản (ui-dot-3), trong hộp Sửa loại: xem trước (`TypeIcon`, 32 px),
 * ô tìm icon Lucide theo tên (`useLucide` + `searchLucide`, tối đa 60 kết quả, mỗi kết quả là một nút
 * nhãn = tên icon, `aria-pressed` khi đang chọn), nút "Tải ảnh lên…" và "Dùng icon tự động".
 * Hợp đồng: IconPicker.test.tsx.
 * TODO(DeepSeek, Task 2 của docs/plans/ui-dot-3.md): viết thân component.
 */
export function IconPicker(props: IconPickerProps) {
  void props
  return null
}
