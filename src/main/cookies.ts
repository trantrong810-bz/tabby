// Đọc cookie của tài khoản cho màn Quản lý tài khoản. Giá trị cookie không bao giờ gửi sang giao
// diện hay ghi log: chỉ đếm, hoặc main tự ghi vào clipboard.
import type { Cookie, CookiesGetFilter } from 'electron'
import type { CookieFormat } from '../shared/types'
import { partitionFor } from './partitions'

/** Đuôi 2 cấp phổ biến: tên miền gốc lấy 3 nhãn cuối. */
const TWO_LEVEL = new Set([
  'com.vn',
  'net.vn',
  'org.vn',
  'edu.vn',
  'gov.vn',
  'co.uk',
  'org.uk',
  'com.au',
  'net.au',
  'co.jp',
  'co.kr',
  'com.br',
  'com.cn',
  'com.sg',
  'com.tw',
  'co.in',
  'co.id',
  'com.my',
  'com.ph',
  'co.th',
])

/** Tên miền gốc của trang chủ: `www.facebook.com` → `facebook.com`; IP và localhost giữ nguyên. */
export function cookieSiteOf(homeUrl: string): string {
  const host = new URL(homeUrl).hostname.toLowerCase().replace(/^\[|\]$/g, '')
  if (/^[\d.]+$/.test(host) || host.includes(':')) return host
  const labels = host.split('.')
  if (labels.length <= 2) return host
  const lastTwo = labels.slice(-2).join('.')
  return TWO_LEVEL.has(lastTwo) ? labels.slice(-3).join('.') : lastTwo
}

/** Cookie thuộc tên miền gốc hoặc tên miền con của nó. */
export function belongsToSite(cookieDomain: string, site: string): boolean {
  const domain = cookieDomain.replace(/^\./, '').toLowerCase()
  return domain === site || domain.endsWith(`.${site}`)
}

/** Dạng JSON của tiện ích Cookie-Editor / EditThisCookie. */
export function toCookieJson(cookies: Cookie[]): string {
  return JSON.stringify(
    cookies.map((c) => {
      const out: Record<string, unknown> = {
        domain: c.domain ?? '',
        hostOnly: c.hostOnly ?? false,
        httpOnly: c.httpOnly ?? false,
        name: c.name,
        path: c.path ?? '/',
        sameSite: c.sameSite ?? 'unspecified',
        secure: c.secure ?? false,
        session: c.session ?? false,
        value: c.value,
      }
      if (!c.session && c.expirationDate !== undefined) out.expirationDate = c.expirationDate
      return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)))
    }),
    null,
    2,
  )
}

export function toCookieHeader(cookies: Cookie[]): string {
  return `Cookie: ${cookies.map((c) => `${c.name}=${c.value}`).join('; ')}`
}

export interface CookieReaderDeps {
  fromPartition(partition: string): {
    cookies: { get(filter: CookiesGetFilter): Promise<Cookie[]> }
  }
}

export function createCookieReader(deps: CookieReaderDeps) {
  const siteCookies = async (uid: string, homeUrl: string): Promise<Cookie[]> => {
    const site = cookieSiteOf(homeUrl)
    const all = await deps.fromPartition(partitionFor(uid)).cookies.get({})
    return all.filter((c) => belongsToSite(c.domain ?? '', site))
  }
  return {
    async count(uid: string, homeUrl: string): Promise<number> {
      return (await siteCookies(uid, homeUrl)).length
    },
    async read(
      uid: string,
      homeUrl: string,
      format: CookieFormat,
    ): Promise<{ text: string; count: number }> {
      if (format === 'json') {
        const list = await siteCookies(uid, homeUrl)
        return { text: toCookieJson(list), count: list.length }
      }
      const list = await deps.fromPartition(partitionFor(uid)).cookies.get({ url: homeUrl })
      return { text: toCookieHeader(list), count: list.length }
    },
  }
}
