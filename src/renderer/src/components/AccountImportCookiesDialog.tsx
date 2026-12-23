import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { AccountImportRow } from '../../../shared/types'
import { importRowCookieSource } from '../cookie-source'
import { importStatusText } from './AccountImportTable'
import { CookieManagerDialog } from './CookieManagerDialog'

export interface AccountImportCookiesDialogProps {
  sessionId: string
  /** Dòng đang mở, bản mới nhất (đổi sau mỗi lần sửa cookie). */
  row: AccountImportRow
  /** Đang nhập hoặc đã nhập: chỉ xem và xuất. */
  readOnly: boolean
  /** Mọi dòng của phiên sau khi sửa cookie. */
  onRows: (rows: AccountImportRow[]) => void
  onClose: () => void
}

/**
 * Hộp Cookie của một dòng trong file nhập tài khoản. Sửa ở đây chỉ đổi dữ liệu sắp nhập (main giữ),
 * không đổi file của người dùng; main kiểm tra lại dòng sau mỗi lần sửa (chủ dự án, 2026-12-23).
 */
export function AccountImportCookiesDialog({
  sessionId,
  row,
  readOnly,
  onRows,
  onClose,
}: AccountImportCookiesDialogProps) {
  const { t } = useTranslation()
  const [source] = useState(() => importRowCookieSource(sessionId, row.index, onRows))
  const note = readOnly
    ? t('accountImport.cookiesNoteReadOnly')
    : row.error === 'badCookies'
      ? t('accountImport.cookiesNoteBad', { count: Number(row.errorDetail) })
      : t('accountImport.cookiesNoteStatus', { status: importStatusText(t, row, undefined) })
  return (
    <CookieManagerDialog
      title={t('accountImport.cookiesTitle', { stt: row.stt })}
      source={source}
      validity
      readOnly={readOnly}
      note={note}
      onClose={onClose}
    />
  )
}
