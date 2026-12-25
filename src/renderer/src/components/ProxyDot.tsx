import { useTranslation } from 'react-i18next'
import type { ProxyStatus } from '../../../shared/types'
import { PROXY_STATUS_KEYS } from '../proxy-status'

/**
 * Chấm màu trạng thái proxy (xanh = chạy được, đỏ = lỗi, xám = chưa kiểm tra).
 * `decorative`: chỗ đó đã có chữ trạng thái bên cạnh nên chấm chỉ để nhìn.
 */
export function ProxyDot({
  status,
  decorative = false,
}: {
  status: ProxyStatus
  decorative?: boolean
}) {
  const { t } = useTranslation()
  if (decorative) return <span className={`proxy-dot ${status}`} aria-hidden="true" />
  const label = t(PROXY_STATUS_KEYS[status])
  return <span className={`proxy-dot ${status}`} role="img" aria-label={label} title={label} />
}
