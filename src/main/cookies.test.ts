import { describe, expect, it, vi } from 'vitest'
import type { Cookie } from 'electron'
import {
  belongsToSite,
  cookieSiteOf,
  createCookieEditor,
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

describe('createCookieEditor', () => {
  const uid = '11111111-2222-3333-4444-555555555555'
  const setup = (existing: Cookie[] = []) => {
    const get = vi.fn(() => Promise.resolve(existing))
    const set = vi.fn(() => Promise.resolve())
    const remove = vi.fn(() => Promise.resolve())
    const fromPartition = vi.fn(() => ({ cookies: { get, set, remove } }))
    return { get, set, remove, fromPartition, editor: createCookieEditor({ fromPartition }) }
  }

  it('lists every cookie of the account, sorted by domain then name, with defaults filled', async () => {
    const { editor, fromPartition } = setup([
      cookie({ name: 'z', domain: '.google.com' }),
      cookie({ name: 'b', domain: '.facebook.com' }),
      { name: 'a', value: 'v', domain: 'facebook.com' } as Cookie,
    ])
    const list = await editor.list(uid)
    expect(fromPartition).toHaveBeenCalledWith(`persist:acc-${uid}`)
    expect(list.map((c) => `${c.domain} ${c.name}`)).toEqual([
      'facebook.com a',
      '.facebook.com b',
      '.google.com z',
    ])
    expect(list[0]).toEqual({
      name: 'a',
      value: 'v',
      domain: 'facebook.com',
      hostOnly: true,
      path: '/',
      secure: false,
      httpOnly: false,
      sameSite: 'unspecified',
      session: true,
    })
  })

  it('saves a cookie with the right URL, and keeps host-only cookies host-only', async () => {
    const { editor, set } = setup()
    await editor.save(
      uid,
      {
        name: 'xs',
        value: '1',
        domain: '.facebook.com',
        hostOnly: false,
        path: '/a',
        secure: true,
        httpOnly: true,
        sameSite: 'no_restriction',
        session: false,
        expirationDate: 1800000000,
      },
      null,
    )
    expect(set).toHaveBeenLastCalledWith({
      url: 'https://facebook.com/a',
      name: 'xs',
      value: '1',
      domain: '.facebook.com',
      path: '/a',
      secure: true,
      httpOnly: true,
      sameSite: 'no_restriction',
      expirationDate: 1800000000,
    })
    await editor.save(
      uid,
      {
        name: 'sid',
        value: '2',
        domain: 'muse.ai',
        hostOnly: true,
        path: '/',
        secure: false,
        httpOnly: false,
        sameSite: 'lax',
        session: true,
      },
      null,
    )
    expect(set).toHaveBeenLastCalledWith({
      url: 'http://muse.ai/',
      name: 'sid',
      value: '2',
      path: '/',
      secure: false,
      httpOnly: false,
      sameSite: 'lax',
    })
  })

  it('removes the old cookie when the name, domain or path was changed', async () => {
    const { editor, remove, set } = setup()
    const record = {
      name: 'new',
      value: '1',
      domain: 'x.com',
      hostOnly: true,
      path: '/',
      secure: true,
      httpOnly: false,
      sameSite: 'lax' as const,
      session: true,
    }
    await editor.save(uid, record, { name: 'new', domain: 'x.com', path: '/', secure: true })
    expect(remove).not.toHaveBeenCalled()
    await editor.save(uid, record, { name: 'old', domain: 'x.com', path: '/', secure: true })
    expect(remove).toHaveBeenCalledWith('https://x.com/', 'old')
    expect(set).toHaveBeenCalledTimes(2)
  })

  it('removes a cookie', async () => {
    const { editor, remove } = setup()
    await editor.remove(uid, { name: 'a', domain: '.x.com', path: '/p', secure: false })
    expect(remove).toHaveBeenCalledWith('http://x.com/p', 'a')
  })

  it('imports cookies and counts the ones the browser refused', async () => {
    const { editor, set } = setup()
    set.mockRejectedValueOnce(new Error('refused'))
    const base = {
      value: '1',
      domain: 'x.com',
      hostOnly: true,
      path: '/',
      secure: false,
      httpOnly: false,
      sameSite: 'lax' as const,
      session: true,
    }
    await expect(
      editor.importRecords(uid, [
        { ...base, name: 'a' },
        { ...base, name: 'b' },
      ]),
    ).resolves.toEqual({ imported: 1, failed: 1 })
  })

  it('exports the filtered cookies in each format', async () => {
    const { editor } = setup([
      cookie({ name: 'a', value: '1', domain: '.facebook.com' }),
      cookie({ name: 'g', value: '2', domain: '.google.com' }),
    ])
    const header = await editor.exportText(uid, ['facebook.com'], 'header')
    expect(header).toEqual({ text: 'Cookie: a=1', count: 1 })
    const net = await editor.exportText(uid, null, 'netscape')
    expect(net.count).toBe(2)
    expect(net.text).toContain('#HttpOnly_.facebook.com\tTRUE\t/\tTRUE\t1800000000\ta\t1')
    const json = await editor.exportText(uid, ['google.com'], 'json')
    expect((JSON.parse(json.text) as unknown[]).length).toBe(1)
  })

  it('exports only the cookies that match both the picked pages and the search text', async () => {
    const { editor } = setup([
      cookie({ name: 'a', value: 'Token1', domain: '.facebook.com' }),
      cookie({ name: 'b', value: 'x', domain: '.facebook.com' }),
      cookie({ name: 'a', value: 'token2', domain: '.google.com' }),
    ])
    const one = await editor.exportText(uid, ['facebook.com'], 'header', 'token')
    expect(one).toEqual({ text: 'Cookie: a=Token1', count: 1 })
    expect((await editor.exportText(uid, null, 'json', 'token')).count).toBe(2)
    expect((await editor.exportText(uid, null, 'json', 'nothing')).count).toBe(0)
  })
})
