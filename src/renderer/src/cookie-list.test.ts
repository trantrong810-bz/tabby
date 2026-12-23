import { describe, expect, it } from 'vitest'
import {
  EMPTY_COOKIE_FILTER,
  cookieErrorText,
  cookieFlags,
  cookieSite,
  cookieSites,
  cookieSortValue,
  filterCookies,
  hasCookieFilter,
  toggleCookieFilter,
  type CookieFilter,
} from './cookie-list'
import { initI18n } from './i18n'
import { cookieItem } from './test-cookies'

const items = [
  cookieItem(1, { name: 'c_user', value: '42' }),
  cookieItem(2, { name: 'xs', domain: 'm.facebook.com', session: false, expirationDate: 1.8e9 }),
  cookieItem(3, { name: 'NID', domain: '.google.com' }),
  cookieItem(4, { name: 'bad name', domain: 'face book', error: 'name: is not a valid name' }),
]
const pages = [
  { id: 10, title: 'Facebook', site: 'facebook.com' },
  { id: 11, title: 'Google', site: 'google.com' },
]
const ids = (patch: Partial<CookieFilter>) =>
  filterCookies(items, { ...EMPTY_COOKIE_FILTER, ...patch }, pages).map((c) => c.id)

describe('cookie filter', () => {
  it('keeps everything when nothing is picked', () => {
    expect(ids({})).toEqual([1, 2, 3, 4])
    expect(hasCookieFilter(EMPTY_COOKIE_FILTER)).toBe(false)
    expect(hasCookieFilter({ ...EMPTY_COOKIE_FILTER, text: 'x' })).toBe(false)
    expect(hasCookieFilter({ ...EMPTY_COOKIE_FILTER, domains: new Set(['a.com']) })).toBe(true)
  })

  it('is "or" inside a group and "and" between groups and the text', () => {
    expect(ids({ pages: new Set([10]) })).toEqual([1, 2])
    expect(ids({ pages: new Set([10, 11]) })).toEqual([1, 2, 3])
    expect(ids({ domains: new Set(['google.com']) })).toEqual([3])
    expect(ids({ pages: new Set([10]), domains: new Set(['google.com']) })).toEqual([])
    expect(ids({ expiry: new Set(['dated']) })).toEqual([2])
    expect(ids({ expiry: new Set(['dated', 'session']) })).toEqual([1, 2, 3, 4])
    expect(ids({ validity: new Set(['bad']) })).toEqual([4])
    expect(ids({ validity: new Set(['ok']), text: ' FACEBOOK ' })).toEqual([1, 2])
    expect(ids({ text: '42' })).toEqual([1])
  })

  it('ignores a picked page that is no longer open', () => {
    expect(ids({ pages: new Set([99]) })).toEqual([])
  })

  it('toggles one value without touching the original or the other groups', () => {
    const on = toggleCookieFilter(EMPTY_COOKIE_FILTER, 'expiry', 'session')
    expect([...on.expiry]).toEqual(['session'])
    expect(EMPTY_COOKIE_FILTER.expiry.size).toBe(0)
    expect(on.domains).toBe(EMPTY_COOKIE_FILTER.domains)
    expect(toggleCookieFilter(on, 'expiry', 'session').expiry.size).toBe(0)
  })
})

describe('cookie list texts', () => {
  it('groups cookies by site, most cookies first, then by name', () => {
    expect(cookieSite({ domain: '.M.Facebook.com' })).toBe('facebook.com')
    expect(cookieSite({ domain: 'shop.example.com.vn' })).toBe('example.com.vn')
    expect(cookieSites(items)).toEqual([
      { site: 'facebook.com', count: 2 },
      { site: 'face book', count: 1 },
      { site: 'google.com', count: 1 },
    ])
    expect(cookieSites([cookieItem(1, { domain: '' })])).toEqual([])
  })

  it('sorts expiry by time, session cookies having none', () => {
    expect(cookieSortValue(items[0]!, 'expires')).toBeNull()
    expect(cookieSortValue(items[1]!, 'expires')).toBe(1.8e9)
    expect(cookieSortValue(items[0]!, 'value')).toBe('42')
  })

  it('writes flags and the reason a cookie is refused', async () => {
    const { t } = await initI18n()
    expect(cookieFlags(t, cookieItem(1, { httpOnly: true, sameSite: 'lax' }))).toBe(
      'Secure, HttpOnly, Lax',
    )
    expect(cookieFlags(t, cookieItem(1, { secure: false }))).toBe('')
    expect(cookieErrorText(t, 'domain: is not a valid domain')).toBe('Tên miền không hợp lệ')
    expect(cookieErrorText(t, 'cookie: must be an object')).toBe('Cookie không hợp lệ')
  })
})
