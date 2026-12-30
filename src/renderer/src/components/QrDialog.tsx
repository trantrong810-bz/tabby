import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { PageQr } from '../../../shared/page-tools'
import { Dialog } from './Dialog'

type Result = 'copied' | 'saved' | 'copyFailed' | 'saveFailed'

/** Mã QR của trang đang xem, mở từ menu chuột phải trong trang. */
export function QrDialog({ qr, onClose }: { qr: PageQr; onClose: () => void }) {
  const { t } = useTranslation()
  const [result, setResult] = useState<Result | null>(null)

  const run = async (action: () => Promise<void>, done: Result, failed: Result): Promise<void> => {
    setResult(null)
    try {
      await action()
      setResult(done)
    } catch {
      setResult(failed)
    }
  }
  const failed = result === 'copyFailed' || result === 'saveFailed'

  return (
    <Dialog
      title={t('pageTools.qr.title')}
      onClose={onClose}
      bodyClassName="qr-body"
      footer={
        <>
          <button
            type="button"
            className="btn"
            onClick={() => void run(() => window.api.saveQrCode(), 'saved', 'saveFailed')}
          >
            {t('pageTools.qr.save')}
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void run(() => window.api.copyQrCode(), 'copied', 'copyFailed')}
          >
            {t('pageTools.qr.copy')}
          </button>
        </>
      }
    >
      <img
        className="qr-image"
        src={qr.image}
        alt={t('pageTools.qr.image')}
        width={240}
        height={240}
      />
      <p className="qr-url">{qr.url}</p>
      {result && (
        <p
          className={failed ? 'notice notice-error' : 'notice notice-success'}
          role={failed ? 'alert' : 'status'}
        >
          {t(`pageTools.qr.${result}`)}
        </p>
      )}
    </Dialog>
  )
}
