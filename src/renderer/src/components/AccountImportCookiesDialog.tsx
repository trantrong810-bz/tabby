import { useTranslation } from 'react-i18next'
import type { AccountImportCookie } from '../../../shared/types'
import { Dialog } from './Dialog'
import { EmptyState } from './EmptyState'

export interface AccountImportCookiesDialogProps {
  /** Stt của dòng trong file (tiêu đề "Cookie dòng {stt}"). */
  stt: string
  /** Cookie của dòng; null = đang tải. Chỉ xem, không sửa. */
  cookies: AccountImportCookie[] | null
  onClose: () => void
}

function cookieFlags(cookie: AccountImportCookie): string {
  const flags: string[] = []
  if (cookie.secure) flags.push('Secure')
  if (cookie.httpOnly) flags.push('HttpOnly')
  return flags.join(' · ')
}

/**
 * Hộp chỉ xem cookie của một dòng trong file nhập tài khoản (docs/plans/nhap-tai-khoan.md, task 2):
 * mỗi cookie một hàng (tên, giá trị, tên miền, đường dẫn, hết hạn, cờ Secure/HttpOnly), cookie sai
 * hiện lý do ngay tại hàng đó. Giá trị chỉ sống trong hộp này.
 */
export function AccountImportCookiesDialog({
  stt,
  cookies,
  onClose,
}: AccountImportCookiesDialogProps) {
  const { t, i18n } = useTranslation()

  return (
    <Dialog
      title={t('accountImport.cookiesTitle', { stt })}
      onClose={onClose}
      bodyClassName="account-import-cookies"
      footer={
        <button type="button" className="btn" onClick={onClose}>
          {t('accountImport.close')}
        </button>
      }
    >
      {cookies === null ? null : cookies.length === 0 ? (
        <EmptyState title={t('accountImport.cookiesEmpty')} />
      ) : (
        <table className="table">
          <thead>
            <tr>
              <th>{t('accountImport.cookie.name')}</th>
              <th>{t('accountImport.cookie.value')}</th>
              <th>{t('accountImport.cookie.domain')}</th>
              <th>{t('accountImport.cookie.path')}</th>
              <th>{t('accountImport.cookie.expires')}</th>
              <th>{t('accountImport.cookie.flags')}</th>
            </tr>
          </thead>
          <tbody>
            {cookies.map((cookie, index) => (
              <tr key={`${cookie.domain}|${cookie.path}|${cookie.name}|${index}`}>
                <td>
                  {cookie.name}
                  {cookie.error && (
                    <div className="field-error">
                      {t('accountImport.cookie.error', { reason: cookie.error })}
                    </div>
                  )}
                </td>
                <td title={cookie.value}>{cookie.value}</td>
                <td>{cookie.domain}</td>
                <td>{cookie.path}</td>
                <td>
                  {cookie.session || cookie.expirationDate === undefined
                    ? t('accountImport.cookie.session')
                    : new Date(cookie.expirationDate * 1000).toLocaleString(i18n.language)}
                </td>
                <td>{cookieFlags(cookie)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Dialog>
  )
}
