import { useTranslation } from 'react-i18next'
import type { AccountExportResult } from '../../../shared/ipc-contract'
import { PinExportDialog } from './PinExportDialog'

type SavedResult = Extract<AccountExportResult, { status: 'saved' }>

export interface AccountExportDialogProps {
  /** Tài khoản cần xuất, theo thứ tự đang hiện trên bảng. */
  ids: readonly number[]
  /** 'selected': các hàng đang chọn; 'shown': mọi hàng đang hiện theo bộ lọc. */
  scope: 'selected' | 'shown'
  /** false khi không dùng mã PIN: chỉ xác nhận, không hỏi PIN (như xuất proxy). */
  pinEnabled?: boolean
  onClose: () => void
  onSaved: (result: SavedResult) => void
}

/**
 * Xuất tài khoản ra CSV khuôn file nhập, có mật khẩu chữ thường và cookie (chủ dự án chốt 2026-12-22,
 * docs/plans/xuat-tai-khoan.md). Dùng PIN thì phải nhập PIN; PIN đúng thì hộp lưu file của Windows mở.
 * Giao diện chỉ gửi ID và PIN; main đọc mật khẩu, cookie và ghi file.
 */
export function AccountExportDialog({
  ids,
  scope,
  pinEnabled = true,
  onClose,
  onSaved,
}: AccountExportDialogProps) {
  const { t } = useTranslation()
  const count = ids.length
  return (
    <PinExportDialog
      id="account-export"
      texts="accountExport"
      pinEnabled={pinEnabled}
      save={(pin) => window.api.exportAccountsFile([...ids], pin)}
      onSaved={onSaved}
      onClose={onClose}
    >
      <p>
        {scope === 'selected'
          ? t('accountExport.scopeSelected', { count })
          : t('accountExport.scopeShown', { count })}
      </p>
      <p className="field-hint">{t('accountExport.format')}</p>
      <p className="notice notice-warning">{t('accountExport.warning')}</p>
    </PinExportDialog>
  )
}
