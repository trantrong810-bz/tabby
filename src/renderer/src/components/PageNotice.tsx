import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { PageNoticeKind } from '../../../shared/page-tools'
import { CloseIcon } from './icons'

/** Tin báo tự mất sau chừng này mili giây. */
export const PAGE_NOTICE_MS = 10_000

/** Hàng tin báo dưới thanh địa chỉ: menu chuột phải vừa chép gì, dán ở đâu. */
export function PageNotice({ notice, onClose }: { notice: PageNoticeKind; onClose: () => void }) {
  const { t } = useTranslation()
  const text = t(`pageTools.notice.${notice}`)
  // Giữ onClose trong ref để đổi hàm không làm đếm giờ lại.
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  }, [onClose])
  useEffect(() => {
    const timer = setTimeout(() => closeRef.current(), PAGE_NOTICE_MS)
    return () => clearTimeout(timer)
  }, [notice])

  return (
    <div className="toolbar page-notice">
      <span role="status" className="page-notice-text" title={text}>
        {text}
      </span>
      <button
        type="button"
        className="btn btn-icon btn-sm"
        aria-label={t('common.close')}
        title={t('common.close')}
        onClick={onClose}
      >
        <CloseIcon />
      </button>
    </div>
  )
}
