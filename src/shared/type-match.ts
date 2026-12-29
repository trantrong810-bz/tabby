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

const hostOf = (url: string): string | null => {
  try {
    const parsed = new URL(url)
    return /^https?:$/.test(parsed.protocol)
      ? parsed.hostname.toLowerCase().replace(/^\[|\]$/g, '')
      : null
  } catch {
    return null
  }
}
const bare = (host: string | null): string | null => host?.replace(/^www\./, '') ?? null

/** Trang đăng nhập Google: chưa biết sẽ về trang nào nên chưa lưu được. */
export function isGoogleSignIn(url: string): boolean {
  return hostOf(url) === 'accounts.google.com'
}

/** Trang chủ và trang tìm kiếm Google (google.com, google.com.vn): trang của tab mới, không phải để lưu. */
export function isGoogleSearch(url: string): boolean {
  return /^google\.[a-z]{2,3}(\.[a-z]{2})?$/.test(bare(hostOf(url)) ?? '')
}

/**
 * Mọi loại khớp địa chỉ, `preferredId` đứng đầu. Gmail và Gemini cùng tên miền gốc google.com, nên loại
 * có đúng tên máy của trang thì thắng; không loại nào đúng tên máy thì lấy theo tên miền gốc.
 */
export function typesForUrl<T extends Pick<AccountType, 'id' | 'homeUrl'>>(
  types: readonly T[],
  url: string,
  preferredId?: number | null,
): T[] {
  const host = hostOf(url)
  if (host === null) return []
  const exact = types.filter((type) => bare(hostOf(type.homeUrl)) === bare(host))
  const found =
    exact.length > 0
      ? exact
      : types.filter((type) => {
          const site = typeSite(type)
          return site !== null && belongsToSite(host, site)
        })
  return [...found].sort((a, b) => Number(b.id === preferredId) - Number(a.id === preferredId))
}
