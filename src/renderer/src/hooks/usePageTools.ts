import { useCallback, useEffect, useState } from 'react'
import type { PageNoticeKind, PageQr } from '../../../shared/page-tools'

export interface PageTools {
  qr: PageQr | null
  closeQr: () => void
  /** `n` tăng mỗi lần báo, để cùng một tin báo lại thì đếm giờ lại. */
  notice: { kind: PageNoticeKind; n: number } | null
  closeNotice: () => void
}

/** Mã QR và tin báo do menu chuột phải trong trang gửi lên (`onPageTool`). */
export function usePageTools(): PageTools {
  const [qr, setQr] = useState<PageQr | null>(null)
  const [notice, setNotice] = useState<PageTools['notice']>(null)

  useEffect(() => {
    let n = Date.now()
    return window.api.onPageTool((event) => {
      if (event.kind === 'qr') setQr({ url: event.url, image: event.image })
      else setNotice({ kind: event.notice, n: ++n })
    })
  }, [])

  const closeQr = useCallback(() => setQr(null), [])
  const closeNotice = useCallback(() => setNotice(null), [])

  return { qr, closeQr, notice, closeNotice }
}
