import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { VaultStatus } from '../../../shared/types'
import { ConfirmDialog } from './ConfirmDialog'

export interface VaultErrorScreenProps {
  /** Trạng thái sau khi bắt đầu lại kho. */
  onStatus: (status: VaultStatus) => void
}

/**
 * Kho không dùng PIN mà Windows không mở được khóa (thư mục dữ liệu chép từ máy hoặc tài khoản Windows
 * khác). "Bắt đầu lại" xóa mật khẩu, 2FA, mật khẩu proxy, token MCP đã lưu (sau hộp xác nhận) rồi tạo
 * kho mới; tài khoản, cookie, cài đặt giữ nguyên.
 */
export function VaultErrorScreen({ onStatus }: VaultErrorScreenProps) {
  const { t } = useTranslation()
  const [confirming, setConfirming] = useState(false)
  const [failed, setFailed] = useState(false)

  return (
    <main className="lock-screen">
      <div className="lock-form pin-dialog" role="alert" aria-labelledby="vault-error-title">
        <h1 id="vault-error-title">{t('lock.osFailedTitle')}</h1>
        <p>{t('lock.osFailedText')}</p>
        {failed && <p className="field-error">{t('lock.osFailedFailed')}</p>}
        <button type="button" className="btn btn-danger" onClick={() => setConfirming(true)}>
          {t('lock.osFailedReset')}
        </button>
      </div>
      {confirming && (
        <ConfirmDialog
          title={t('lock.osFailedConfirmTitle')}
          message={t('lock.osFailedConfirm')}
          confirmLabel={t('lock.osFailedReset')}
          onCancel={() => setConfirming(false)}
          onConfirm={async () => {
            try {
              onStatus(await window.api.resetVault())
            } catch {
              setFailed(true)
              setConfirming(false)
            }
          }}
        />
      )}
    </main>
  )
}
