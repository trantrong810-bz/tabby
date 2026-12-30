// Lọc, sắp xếp, chữ hiển thị của danh sách cookie (docs/plans/hop-cookie-chon-dong.md).
import type { TFunction } from 'i18next'
import { belongsToSite, filterCookiesByText, siteOfHost } from '../../shared/cookies'
import type { CookieItem } from './cookie-source'

/** Một trang đang mở của tài khoản. */
export interface CookiePage {
  id: number
  title: string
  /** Tên miền gốc, ví dụ `facebook.com`. */
  site: string
}

export type CookieExpiry = 'session' | 'dated'
export type CookieValidity = 'ok' | 'bad'

export interface CookieFilter {
  text: string
  pages: ReadonlySet<number>
  /** Tên miền gốc. */
  domains: ReadonlySet<string>
  expiry: ReadonlySet<CookieExpiry>
  validity: ReadonlySet<CookieValidity>
}

export type CookieFilterGroup = 'pages' | 'domains' | 'expiry' | 'validity'

export const EMPTY_COOKIE_FILTER: CookieFilter = {
  text: '',
  pages: new Set(),
  domains: new Set(),
  expiry: new Set(),
  validity: new Set(),
}

export type CookieSortKey = 'name' | 'value' | 'domain' | 'path' | 'expires' | 'flags'

/** Có chip nào đang chọn không (không tính ô tìm). */
export function hasCookieFilter(filter: CookieFilter): boolean {
  return (
    filter.pages.size > 0 ||
    filter.domains.size > 0 ||
    filter.expiry.size > 0 ||
    filter.validity.size > 0
  )
}

export function toggleCookieFilter<K extends CookieFilterGroup>(
  filter: CookieFilter,
  group: K,
  value: CookieFilter[K] extends ReadonlySet<infer V> ? V : never,
): CookieFilter {
  const groups: Record<CookieFilterGroup, ReadonlySet<unknown>> = {
    pages: filter.pages,
    domains: filter.domains,
    expiry: filter.expiry,
    validity: filter.validity,
  }
  const next = new Set<unknown>(groups[group])
  if (next.has(value)) next.delete(value)
  else next.add(value)
  return { ...filter, [group]: next }
}

export function cookieSite(cookie: { domain: string }): string {
  return siteOfHost(cookie.domain.replace(/^\./, '').toLowerCase())
}

export function filterCookies(
  items: readonly CookieItem[],
  filter: CookieFilter,
  pages: readonly CookiePage[],
): CookieItem[] {
  const selectedPages = pages.filter((page) => filter.pages.has(page.id))
  const matched = items.filter((cookie) => {
    if (
      filter.pages.size > 0 &&
      !selectedPages.some((page) => belongsToSite(cookie.domain, page.site))
    ) {
      return false
    }
    if (filter.domains.size > 0 && !filter.domains.has(cookieSite(cookie))) return false
    if (filter.expiry.size > 0) {
      const kind: CookieExpiry = cookie.session ? 'session' : 'dated'
      if (!filter.expiry.has(kind)) return false
    }
    if (filter.validity.size > 0) {
      const kind: CookieValidity = cookie.error === undefined ? 'ok' : 'bad'
      if (!filter.validity.has(kind)) return false
    }
    return true
  })
  return filterCookiesByText(matched, filter.text)
}

export function cookieSites(items: readonly CookieItem[]): Array<{ site: string; count: number }> {
  const counts = new Map<string, number>()
  for (const item of items) {
    const site = cookieSite(item)
    if (site === '') continue
    counts.set(site, (counts.get(site) ?? 0) + 1)
  }
  return [...counts.entries()]
    .map(([site, count]) => ({ site, count }))
    .sort((a, b) => b.count - a.count || a.site.localeCompare(b.site))
}

export function cookieSortValue(
  cookie: CookieItem,
  key: Exclude<CookieSortKey, 'flags'>,
): string | number | null {
  if (key === 'expires') return cookie.session ? null : (cookie.expirationDate ?? null)
  return cookie[key]
}

export function cookieFlags(t: TFunction, cookie: CookieItem): string {
  const flags: string[] = []
  if (cookie.secure) flags.push('Secure')
  if (cookie.httpOnly) flags.push('HttpOnly')
  if (cookie.sameSite !== 'unspecified') {
    flags.push(t(`cookies.sameSiteShort.${cookie.sameSite}`))
  }
  return flags.join(', ')
}

const ERROR_FIELDS = new Set(['name', 'value', 'domain', 'path', 'secure', 'expirationDate'])

export function cookieErrorText(t: TFunction, error: string): string {
  const colon = error.indexOf(':')
  const field = (colon === -1 ? error : error.slice(0, colon)).trim()
  return t(ERROR_FIELDS.has(field) ? `cookies.error.${field}` : 'cookies.error.other')
}
