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
    const netscape = await reader.read(
      '11111111-2222-3333-4444-555555555555',
      'https://www.facebook.com/',
      'netscape',
    )
    expect(netscape.count).toBe(2)
    expect(netscape.text).toContain('# Netscape HTTP Cookie File')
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

  const key = (name: string, domain = '.facebook.com') => ({
    name,
    domain,
    path: '/',
    secure: true,
  })

  it('removes only cookies that are still there, and puts them back exactly', async () => {
    const { editor, remove, set } = setup([
      cookie({ name: 'a', value: 'has, comma', secure: false, path: '/p' }),
      cookie({ name: 'b' }),
    ])
    // Cờ secure giao diện gửi không quyết định địa chỉ xóa: lấy theo cookie thật.
    await expect(editor.remove(uid, [{ ...key('a'), path: '/p' }, key('gone')])).resolves.toBe(1)
    expect(remove).toHaveBeenCalledTimes(1)
    expect(remove).toHaveBeenCalledWith('http://facebook.com/p', 'a')
    await expect(editor.undoRemove('99999999-2222-3333-4444-555555555555')).resolves.toEqual({
      imported: 0,
      failed: 0,
    })
    await expect(editor.undoRemove(uid)).resolves.toEqual({ imported: 1, failed: 0 })
    expect(set).toHaveBeenCalledWith(
      expect.objectContaining({ name: 'a', value: 'has, comma', path: '/p' }),
    )
    // Chỉ hoàn tác một lần.
    await expect(editor.undoRemove(uid)).resolves.toEqual({ imported: 0, failed: 0 })
  })

  it('keeps no removed cookie after the app is locked', async () => {
    const { editor, set } = setup([cookie({ name: 'a' })])
    await editor.remove(uid, [key('a')])
    editor.forgetRemoved()
    await editor.undoRemove(uid)
    expect(set).not.toHaveBeenCalled()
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

  it('exports exactly the given cookies in each format', async () => {
    const { editor } = setup([
      cookie({ name: 'a', value: '1', domain: '.facebook.com' }),
      cookie({ name: 'g', value: '2', domain: '.google.com' }),
    ])
    expect(await editor.exportText(uid, [key('a'), key('gone')], 'header')).toEqual({
      text: 'Cookie: a=1',
      count: 1,
    })
    const net = await editor.exportText(uid, [key('a'), key('g', '.google.com')], 'netscape')
    expect(net.count).toBe(2)
    expect(net.text).toContain('#HttpOnly_.facebook.com\tTRUE\t/\tTRUE\t1800000000\ta\t1')
    const json = await editor.exportText(uid, [key('g', '.google.com')], 'json')
    expect((JSON.parse(json.text) as unknown[]).length).toBe(1)
  })

  it('mirrors one site: sets what differs, removes what is gone, leaves other sites alone', async () => {
    const same = cookie({ name: 'same', domain: '.facebook.com' })
    const { editor, set, remove } = setup([
      same,
      cookie({ name: 'old', domain: '.facebook.com' }),
      cookie({ name: 'gone', domain: '.facebook.com' }),
      cookie({ name: 'keep', domain: '.google.com' }),
    ])
    const records = (await editor.list(uid)).filter((c) => ['same', 'old'].includes(c.name))
    const old = records.find((c) => c.name === 'old')!
    await editor.mirror(
      uid,
      [
        records.find((c) => c.name === 'same')!,
        { ...old, value: 'new' },
        { ...old, domain: '.x.com' },
      ],
      'facebook.com',
    )
    expect(set).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ name: 'old', value: 'new', domain: '.facebook.com' }),
    )
    expect(remove).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('facebook.com'), 'gone')
  })
})
