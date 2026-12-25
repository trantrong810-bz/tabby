// Cảnh báo "Cần xử lý" của chuông thông báo (docs/plans/canh-bao.md). CHỈ CLAUDE sửa file này.

/** Proxy không kết nối được, proxy sắp/đã hết hạn, tài khoản bị đăng xuất. */
export type AlertKind = 'proxyDown' | 'proxyExpiry' | 'signedOut'

export const ALERT_KINDS: readonly AlertKind[] = ['proxyDown', 'proxyExpiry', 'signedOut']

export interface AlertItem {
  kind: AlertKind
  /** Id proxy, hoặc id tài khoản (`signedOut`). */
  targetId: number
  /** Tên proxy, hoặc tên gợi nhớ ('' nếu không có). */
  name: string
  /** Tên loại tài khoản (`signedOut`), còn lại null. */
  typeName: string | null
  /** Lúc bắt đầu, hoặc lúc sang mức gấp hơn (còn 1 ngày, đã hết hạn). */
  since: string
  /** Số tài khoản đang dùng proxy (0 với `signedOut`). */
  accounts: number
  /** Ngày hết hạn `YYYY-MM-DD` (`proxyExpiry`), còn lại null. */
  expiresOn: string | null
}

export interface AlertsPage {
  /** Mới nhất trước. */
  items: AlertItem[]
  /** Số cảnh báo mới từ lần mở bảng thông báo trước (cộng vào số trên chuông). */
  unseen: number
}

const DAY_MS = 86_400_000

/** Số ngày từ hôm nay (giờ máy) tới ngày `YYYY-MM-DD`: 0 = hôm nay, âm = đã qua. */
export function daysUntil(date: string, now: Date): number {
  const [y, m, d] = date.split('-').map(Number)
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  return Math.round((Date.UTC(y!, m! - 1, d) - today) / DAY_MS)
}

/** Mức báo hết hạn: 0 chưa báo, 1 còn 2–3 ngày, 2 còn 1 ngày hoặc hết hôm nay, 3 đã hết hạn. */
export function expiryStage(date: string | null, now: Date): 0 | 1 | 2 | 3 {
  if (date === null) return 0
  const days = daysUntil(date, now)
  return days < 0 ? 3 : days <= 1 ? 2 : days <= 3 ? 1 : 0
}
