import { describe, expect, it } from 'vitest'
import {
  filterCookiesBySites,
  filterCookiesByText,
  MAX_COOKIE_QUERY,
  siteOfPageUrl,
  parseCookieImport,
  toCookieJson,
  toNetscape,
  validateCookieExportFormat,
  validateCookieQuery,
  validateCookieSites,
  validateCookieKey,
  validateCookieRecord,
} from './cookies'
import { ValidationError } from './validation'
import type { CookieRecord } from './types'

const rec = (patch: Partial<CookieRecord> = {}): CookieRecord => ({
  name: 'c_user',
  value: '42',
  domain: '.facebook.com',
  hostOnly: false,
  path: '/',
  secure: true,
  httpOnly: true,
  sameSite: 'no_restriction',
  session: false,
  expirationDate: 1800000000,
  ...patch,
})

describe('validateCookieRecord', () => {
  it('accepts a normal cookie and fills defaults', () => {
    expect(validateCookieRecord({ name: 'a', value: 'b', domain: 'x.com' })).toEqual({
      name: 'a',
      value: 'b',
      domain: 'x.com',
      hostOnly: true,
      path: '/',
      secure: false,
      httpOnly: false,
      sameSite: 'unspecified',
      session: true,
    })
    expect(validateCookieRecord(rec())).toEqual(rec())
  })

  it('rejects bad names, values, domains, paths and flags', () => {
    const bad = [
      { ...rec(), name: '' },
      { ...rec(), name: 'a b' },
      { ...rec(), name: 'a;b' },
      { ...rec(), value: 'a;b' },
      { ...rec(), value: 'x'.repeat(5000) },
      { ...rec(), domain: '' },
      { ...rec(), domain: 'bad domain' },
      { ...rec(), domain: 'x.com/evil' },
      { ...rec(), path: 'no-slash' },
      { ...rec(), sameSite: 'weird' },
      { ...rec(), secure: 'yes' },
      { ...rec(), session: false, expirationDate: undefined },
      'nope',
    ]
    for (const v of bad) expect(() => validateCookieRecord(v)).toThrow(ValidationError)
  })

  it('requires secure for SameSite=None', () => {
    expect(() => validateCookieRecord(rec({ secure: false }))).toThrow(ValidationError)
  })

  it('drops the expiry of a session cookie', () => {
    expect(validateCookieRecord(rec({ session: true })).expirationDate).toBeUndefined()
  })
})

describe('validateCookieKey', () => {
  it('keeps only the fields that name a cookie', () => {
    expect(validateCookieKey({ ...rec(), extra: 1 })).toEqual({
      name: 'c_user',
      domain: '.facebook.com',
      path: '/',
      secure: true,
    })
    expect(() => validateCookieKey({ name: 'a' })).toThrow(ValidationError)
  })
})

describe('parseCookieImport', () => {
  it('reads the JSON format of Cookie-Editor / EditThisCookie', () => {
    const text = JSON.stringify([
      {
        domain: '.facebook.com',
        hostOnly: false,
        httpOnly: true,
        name: 'xs',
        path: '/',
        sameSite: 'None',
        secure: true,
        session: false,
        expirationDate: 1800000000.5,
        value: 'v1',
        storeId: '0',
      },
      { domain: 'muse.ai', name: 'sid', value: 'v2', sameSite: 'lax', session: true },
    ])
    expect(parseCookieImport(text)).toEqual([
      rec({ name: 'xs', value: 'v1', expirationDate: 1800000000.5 }),
      {
        name: 'sid',
        value: 'v2',
        domain: 'muse.ai',
        hostOnly: true,
        path: '/',
        secure: false,
        httpOnly: false,
        sameSite: 'lax',
        session: true,
      },
    ])
  })

  it('accepts a single JSON object too', () => {
    expect(
      parseCookieImport(JSON.stringify({ name: 'a', value: 'b', domain: 'x.com' })),
    ).toHaveLength(1)
  })

  it('reads Netscape cookies.txt, including #HttpOnly_ lines', () => {
    const text = [
      '# Netscape HTTP Cookie File',
      '',
      '.facebook.com\tTRUE\t/\tTRUE\t1800000000\tc_user\t42',
      '#HttpOnly_.facebook.com\tTRUE\t/\tTRUE\t1800000000\txs\tabc',
      'muse.ai\tFALSE\t/app\tFALSE\t0\tsid\tq',
    ].join('\n')
    expect(parseCookieImport(text)).toEqual([
      rec({ httpOnly: false, sameSite: 'unspecified' }),
      rec({ name: 'xs', value: 'abc', sameSite: 'unspecified' }),
      {
        name: 'sid',
        value: 'q',
        domain: 'muse.ai',
        hostOnly: true,
        path: '/app',
        secure: false,
        httpOnly: false,
        sameSite: 'unspecified',
        session: true,
      },
    ])
  })

  it('rejects text that is neither format, or has too many cookies', () => {
    expect(() => parseCookieImport('')).toThrow(ValidationError)
    expect(() => parseCookieImport('hello world')).toThrow(ValidationError)
    expect(() => parseCookieImport('[{"name":"a"}]')).toThrow(ValidationError)
    const many = Array.from({ length: 5001 }, (_, i) => ({
      name: `a${i}`,
      value: '',
      domain: 'x.com',
    }))
    expect(() => parseCookieImport(JSON.stringify(many))).toThrow(ValidationError)
  })
})

describe('export formats', () => {
  it('round-trips through Netscape and JSON', () => {
    const list = [
      rec(),
      rec({ name: 's', session: true, expirationDate: undefined, httpOnly: false }),
    ]
    const back = parseCookieImport(toNetscape(list)).map((c) => ({
      ...c,
      sameSite: 'no_restriction',
    }))
    expect(back).toEqual(list.map((c) => ({ ...c, sameSite: 'no_restriction' })))
    expect(parseCookieImport(toCookieJson(list))).toEqual(list)
  })
})

describe('filterCookiesBySites', () => {
  it('keeps cookies of any of the sites and their subdomains, once each; null keeps all', () => {
    const list = [rec(), rec({ domain: 'm.facebook.com' }), rec({ domain: '.google.com' })]
    expect(filterCookiesBySites(list, null)).toHaveLength(3)
    expect(filterCookiesBySites(list, []).length).toBe(0)
    expect(filterCookiesBySites(list, ['facebook.com']).map((c) => c.domain)).toEqual([
      '.facebook.com',
      'm.facebook.com',
    ])
    expect(filterCookiesBySites(list, ['facebook.com', 'google.com', 'facebook.com'])).toHaveLength(
      3,
    )
  })
})

describe('siteOfPageUrl', () => {
  it('gives the site of a web page and nothing for other pages', () => {
    expect(siteOfPageUrl('https://m.facebook.com/home')).toBe('facebook.com')
    expect(siteOfPageUrl('about:blank')).toBe('')
    expect(siteOfPageUrl('not a url')).toBe('')
  })
})

describe('export format and filter checks', () => {
  it('accepts the three formats and a short filter', () => {
    expect(validateCookieExportFormat('netscape')).toBe('netscape')
    expect(() => validateCookieExportFormat('xml')).toThrow(ValidationError)
    expect(validateCookieSites(null)).toBeNull()
    expect(validateCookieSites([' Facebook.com ', '.google.com', 'facebook.com'])).toEqual([
      'facebook.com',
      'google.com',
    ])
    expect(validateCookieSites([])).toEqual([])
    expect(() => validateCookieSites('facebook.com')).toThrow(ValidationError)
    expect(() => validateCookieSites(['bad domain'])).toThrow(ValidationError)
    expect(() => validateCookieSites(Array.from({ length: 51 }, (_, i) => `a${i}.com`))).toThrow(
      ValidationError,
    )
  })
})

describe('filterCookiesByText', () => {
  const list = [
    rec({ name: 'c_user', value: '100042' }),
    rec({ name: 'xs', value: 'Abc%3A1' }),
    rec({ name: 'sid', value: 'zz', domain: '.Google.com' }),
  ]
  const names = (q: string) => filterCookiesByText(list, q).map((c) => c.name)
  it('matches the name, the domain and the value, ignoring case and outer spaces', () => {
    expect(names('C_USER')).toEqual(['c_user'])
    expect(names('google')).toEqual(['sid'])
    expect(names(' abc%3a ')).toEqual(['xs'])
    expect(names('nothing')).toEqual([])
  })
  it('treats special characters as plain text and an empty query as no filter', () => {
    expect(names('.*')).toEqual([])
    expect(filterCookiesByText(list, '  ')).toBe(list)
  })
  it('does not match other fields such as the path', () => {
    expect(filterCookiesByText([rec({ path: '/shop' })], 'shop')).toEqual([])
  })
  it('checks the query sent for export', () => {
    expect(validateCookieQuery(undefined)).toBe('')
    expect(validateCookieQuery('xs')).toBe('xs')
    expect(() => validateCookieQuery(7)).toThrow(ValidationError)
    expect(() => validateCookieQuery('a'.repeat(MAX_COOKIE_QUERY + 1))).toThrow(ValidationError)
  })
})
