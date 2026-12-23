import { describe, expect, it } from 'vitest'
import {
  formatCookies,
  filterCookiesByText,
  siteOfPageUrl,
  parseCookieImport,
  toCookieJson,
  toNetscape,
  validateCookieExportFormat,
  validateCookieIds,
  validateCookieKeys,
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

describe('siteOfPageUrl', () => {
  it('gives the site of a web page and nothing for other pages', () => {
    expect(siteOfPageUrl('https://m.facebook.com/home')).toBe('facebook.com')
    expect(siteOfPageUrl('about:blank')).toBe('')
    expect(siteOfPageUrl('not a url')).toBe('')
  })
})

describe('export checks', () => {
  it('accepts the three formats', () => {
    expect(validateCookieExportFormat('netscape')).toBe('netscape')
    expect(() => validateCookieExportFormat('xml')).toThrow(ValidationError)
  })

  it('accepts a list of cookies to look up, even with names it would not set', () => {
    const key = { name: 'odd name[]', domain: '.x.com', path: '/' }
    expect(validateCookieKeys([{ ...key, value: 'dropped' }])).toEqual([{ ...key, secure: false }])
    for (const bad of [null, [], 'x', [1], [{ name: 'a' }], [{ ...key, name: 'n'.repeat(20000) }]])
      expect(() => validateCookieKeys(bad)).toThrow(ValidationError)
    expect(() => validateCookieKeys(Array.from({ length: 20001 }, () => key))).toThrow(
      ValidationError,
    )
  })

  it('accepts cookie ids of an import row', () => {
    expect(validateCookieIds([1, 3])).toEqual([1, 3])
    for (const bad of [null, [], [0], ['1'], [1.5]])
      expect(() => validateCookieIds(bad)).toThrow(ValidationError)
  })

  it('writes every format from one function', () => {
    const list = [rec()]
    expect(formatCookies(list, 'json')).toBe(toCookieJson(list))
    expect(formatCookies(list, 'netscape')).toBe(toNetscape(list))
    expect(formatCookies(list, 'header')).toMatch(/^Cookie: /)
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
})
