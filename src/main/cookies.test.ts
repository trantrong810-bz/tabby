import { describe, expect, it, vi } from 'vitest'
import type { Cookie } from 'electron'
import {
  belongsToSite,
  cookieSiteOf,
  createCookieReader,
  toCookieHeader,
  toCookieJson,
} from './cookies'

const cookie = (patch: Partial<Cookie>): Cookie => ({
  name: 'a',
  value: '1',
  domain: '.facebook.com',
  hostOnly: false,
  path: '/',
  secure: true,
  httpOnly: true,
  session: false,
  expirationDate: 1800000000,
  sameSite: 'no_restriction',
  ...patch,
})

describe('cookieSiteOf', () => {
  it('finds the site of a home URL', () => {
    expect(cookieSiteOf('https://www.facebook.com/')).toBe('facebook.com')
    expect(cookieSiteOf('https://muse.ai/')).toBe('muse.ai')
    expect(cookieSiteOf('https://shop.example.com.vn/x')).toBe('example.com.vn')
    expect(cookieSiteOf('http://127.0.0.1:3000/')).toBe('127.0.0.1')
    expect(cookieSiteOf('http://localhost/')).toBe('localhost')
  })
})

describe('belongsToSite', () => {
  it('matches the site and its subdomains only', () => {
    expect(belongsToSite('.facebook.com', 'facebook.com')).toBe(true)
    expect(belongsToSite('m.facebook.com', 'facebook.com')).toBe(true)
    expect(belongsToSite('facebook.com', 'facebook.com')).toBe(true)
    expect(belongsToSite('notfacebook.com', 'facebook.com')).toBe(false)
    expect(belongsToSite('.google.com', 'facebook.com')).toBe(false)
  })
})

describe('toCookieJson', () => {
  it('writes the extension format and drops expirationDate for session cookies', () => {
    const parsed = JSON.parse(
      toCookieJson([
        cookie({ name: 'c_user', value: '42' }),
        cookie({ name: 's', session: true, expirationDate: undefined, sameSite: 'unspecified' }),
      ]),
    ) as Array<Record<string, unknown>>
    expect(parsed[0]).toEqual({
      domain: '.facebook.com',
      expirationDate: 1800000000,
      hostOnly: false,
      httpOnly: true,
      name: 'c_user',
      path: '/',
      sameSite: 'no_restriction',
      secure: true,
      session: false,
      value: '42',
    })
    expect(parsed[1]).toMatchObject({ session: true, sameSite: 'unspecified' })
    expect('expirationDate' in parsed[1]!).toBe(false)
  })
})

describe('toCookieHeader', () => {
  it('joins name=value pairs', () => {
    expect(
      toCookieHeader([cookie({ name: 'a', value: '1' }), cookie({ name: 'b', value: '2' })]),
    ).toBe('Cookie: a=1; b=2')
    expect(toCookieHeader([])).toBe('Cookie: ')
  })
})

describe('createCookieReader', () => {
  const all = [
    cookie({ name: 'a', domain: '.facebook.com' }),
    cookie({ name: 'b', domain: 'm.facebook.com' }),
    cookie({ name: 'g', domain: '.google.com' }),
  ]
  const setup = () => {
    const get = vi.fn((filter: { url?: string }) =>
      Promise.resolve(filter.url ? all.slice(0, 1) : all),
    )
    const fromPartition = vi.fn(() => ({ cookies: { get } }))
    return { get, fromPartition, reader: createCookieReader({ fromPartition }) }
  }

  it('counts only cookies of the home site', async () => {
    const { reader, fromPartition } = setup()
    await expect(
      reader.count('11111111-2222-3333-4444-555555555555', 'https://www.facebook.com/'),
    ).resolves.toBe(2)
    expect(fromPartition).toHaveBeenCalledWith('persist:acc-11111111-2222-3333-4444-555555555555')
  })

  it('reads JSON from the whole site and the header for the home URL', async () => {
    const { reader, get } = setup()
    const json = await reader.read(
      '11111111-2222-3333-4444-555555555555',
      'https://www.facebook.com/',
      'json',
    )
    expect(json.count).toBe(2)
    expect(get).toHaveBeenLastCalledWith({})
    const header = await reader.read(
      '11111111-2222-3333-4444-555555555555',
      'https://www.facebook.com/',
      'header',
    )
    expect(header).toEqual({ text: 'Cookie: a=1', count: 1 })
    expect(get).toHaveBeenLastCalledWith({ url: 'https://www.facebook.com/' })
  })
})
