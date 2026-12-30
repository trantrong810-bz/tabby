import { useTranslation } from 'react-i18next'
import { PinExportDialog } from './PinExportDialog'

export interface ProxyExportDialogProps {
  /** false khi không dùng mã PIN: chỉ xác nhận, không hỏi PIN (chủ dự án chọn 3A, 2026-12-21). */
  pinEnabled?: boolean
  onClose: () => void
  /** Đã lưu file với `count` proxy. */
  onSaved: (count: number) => void
}

/**
 * Xuất danh sách proxy ra file .txt (có mật khẩu, chữ thường): phải nhập mã PIN trước (chủ dự án
 * chốt 2026-12-21). Sau khi PIN đúng, hộp lưu file của Windows mở. Không dùng mã PIN: chỉ hiện cảnh báo
 * và nút xác nhận.
 */
export function ProxyExportDialog({ pinEnabled = true, onClose, onSaved }: ProxyExportDialogProps) {
  const { t } = useTranslation()
  return (
    <PinExportDialog
      id="proxy-export"
      texts="proxies.export"
      pinEnabled={pinEnabled}
      save={(pin) => window.api.exportProxiesFile(pin)}
      onSaved={(result) => onSaved(result.count)}
      onClose={onClose}
    >
      <p className="notice notice-warning" id="proxy-export-warning">
        {t('proxies.export.warning')}
      </p>
    </PinExportDialog>
  )
}
