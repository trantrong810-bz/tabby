import type { AccountImportCookie } from '../../../shared/types'

export interface AccountImportCookiesDialogProps {
  /** Stt của dòng trong file (tiêu đề "Cookie dòng {stt}"). */
  stt: string
  /** Cookie của dòng; null = đang tải. Chỉ xem, không sửa. */
  cookies: AccountImportCookie[] | null
  onClose: () => void
}

/**
 * Hộp chỉ xem cookie của một dòng trong file nhập tài khoản (docs/plans/nhap-tai-khoan.md, task 2):
 * mỗi cookie một hàng (tên, giá trị, tên miền, đường dẫn, hết hạn, cờ Secure/HttpOnly), cookie sai
 * hiện lý do ngay tại hàng đó. Giá trị chỉ sống trong hộp này.
 */
export function AccountImportCookiesDialog(props: AccountImportCookiesDialogProps) {
  // DeepSeek viết thân (task 2).
  void props
  return null
}
