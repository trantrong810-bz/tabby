import { belongsToSite, cookieSiteOf } from './cookies'
import type { AccountType } from './types'

/** Tên miền gốc của trang chủ loại; null nếu địa chỉ hỏng. */
export function typeSite(type: Pick<AccountType, 'homeUrl'>): string | null {
  try {
    return cookieSiteOf(type.homeUrl)
  } catch {
    return null
  }
}

/**
 * Loại tài khoản của một trang theo địa chỉ (cùng tên miền gốc với trang chủ loại, kể cả tên miền con).
 * Nhiều loại cùng trang web thì ưu tiên `preferredId`, rồi tới loại đứng trước. null nếu không loại nào khớp.
 */
export function typeForUrl<T extends Pick<AccountType, 'id' | 'homeUrl'>>(
  types: readonly T[],
  url: string,
  preferredId?: number,
): T | null {
  let host: string
  try {
    const parsed = new URL(url)
    if (!/^https?:$/.test(parsed.protocol)) return null
    host = parsed.hostname.replace(/^\[|\]$/g, '')
  } catch {
    return null
  }
  const matching = types.filter((type) => {
    const site = typeSite(type)
    return site !== null && belongsToSite(host, site)
  })
  return matching.find((type) => type.id === preferredId) ?? matching[0] ?? null
}
