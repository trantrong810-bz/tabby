export interface AccountImportDialogProps {
  onClose: () => void
  /** Bấm ID của dòng đã nhập: đóng hộp, chọn tài khoản đó ở bảng. */
  onOpenAccount: (accountId: number) => void
  /** "Xem tài khoản vừa nhập": đóng hộp, lọc bảng theo các tài khoản vừa nhập. */
  onViewImported: (accountIds: number[]) => void
}

/**
 * Hộp nhập tài khoản (docs/plans/nhap-tai-khoan.md, task 3): bước 1 dán hoặc chọn file (kèm "Tải
 * file mẫu"); bước 2 danh sách Stt · ID · Tên hiển thị · Loại · Tên đăng nhập · Mật khẩu · Ghi chú ·
 * Cookie · Trạng thái; nhập từng dòng hợp lệ; xong thì bảng tổng kết theo loại. Main giữ mật khẩu.
 */
export function AccountImportDialog(props: AccountImportDialogProps) {
  // DeepSeek viết thân (task 3).
  void props
  return null
}
