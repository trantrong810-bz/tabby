import { createHash } from 'node:crypto'
import { describe, expect, it, vi } from 'vitest'
import type { CookieRecord } from '../shared/types'
import {
  BlankBrowsers,
  type BlankBrowsersDeps,
  type BlankPage,
  type BlankRecord,
} from './blank-browsers'

const cookie = (domain: string, name: string, value: string): CookieRecord => ({
  name,
  value,
  domain,
  hostOnly: false,
  path: '/',
  secure: true,
  httpOnly: true,
  sameSite: 'lax',
  session: false,
})
const page = (id: number, url: string, home = false): BlankPage => ({ id, home, url, title: url })
const sha = (text: string) => createHash('sha256').update(text).digest('hex')
const FB = 'https://www.facebook.com/'
const MUSE = 'https://muse.ai/'

function setup(stored: string | null = null) {
  const store = { value: stored }
  const jar = { cookies: [] as CookieRecord[] }
  const accounts = new Map([
    [17, 'uid-17'],
    [18, 'uid-18'],
    [19, 'uid-19'],
  ])
  const types = [
    { id: 1, homeUrl: FB, identityCookie: 'c_user' },
    { id: 2, homeUrl: MUSE, identityCookie: '' },
  ]
  let n = 0
  const mirror = vi.fn<BlankBrowsersDeps['mirror']>(() => Promise.resolve())
  const write = vi.fn((value: string | null) => {
    store.value = value
  })
  const onChanged = vi.fn()
  const make = () =>
    new BlankBrowsers({
      read: () => store.value,
      write,
      types: () => types,
      accountUid: (id) => accounts.get(id) ?? null,
      cookies: () => Promise.resolve([...jar.cookies]),
      mirror,
      onChanged,
      newUid: () => `blank-${++n}`,
    })
  return { blanks: make(), make, store, jar, accounts, types, mirror, write, onChanged }
}

describe('BlankBrowsers', () => {
  it('creates browsers with new negative ids and forgets removed ones', async () => {
    const { blanks, store } = setup()
    const a = blanks.create(1)
    const b = blanks.create(2)
    expect([a.id, b.id]).toEqual([-1, -2])
    expect(a).toEqual({
      id: -1,
      uid: 'blank-1',
      typeId: 1,
      pages: [],
      activePageId: 0,
      links: [],
      proxyId: null,
    } satisfies BlankRecord)
    expect(blanks.list().map((r) => r.id)).toEqual([-1, -2])
    const done = blanks.remove(-2)
    expect(blanks.get(-2)).toBeNull()
    await done
    // Id không dùng lại trong cùng lần chạy: số đo hay sự kiện đến muộn không trỏ nhầm.
    expect(blanks.create(1).id).toBe(-3)
    await blanks.remove(-1)
    await blanks.remove(-3)
    expect(store.value).toBeNull()
  })

  it('remembers pages across restarts and writes only when something changed', () => {
    const { blanks, make, write } = setup()
    blanks.create(1)
    const pages = [page(4, FB, true), page(7, MUSE)]
    blanks.remember(-1, pages, 7)
    const writes = write.mock.calls.length
    blanks.remember(-1, [...pages], 7)
    // Thuộc tính thừa (loading) không được lưu và không tính là thay đổi.
    blanks.remember(
      -1,
      pages.map((p) => ({ ...p, loading: true })),
      7,
    )
    blanks.remember(-9, pages, 4)
    expect(write).toHaveBeenCalledTimes(writes)
    const again = make()
    expect(again.get(-1)).toMatchObject({ uid: 'blank-1', typeId: 1, pages, activePageId: 7 })
    expect(again.create(2).id).toBe(-2)
  })

  it.each(['', '{', '{}', 'null', '[1, null, {"id": 3}, {"id": -1}]'])(
    'starts empty with unusable stored data %s',
    (stored) => {
      expect(setup(stored).blanks.list()).toEqual([])
    },
  )

  it('marks every page of a saved site, and the page the button was pressed on', async () => {
    const { blanks, accounts } = setup()
    blanks.create(1)
    const pages = [
      page(1, FB, true),
      page(2, 'https://m.facebook.com/x'),
      page(3, MUSE),
      page(4, 'https://accounts.google.com/'),
      page(5, 'https://accounts.google.com/'),
    ]
    blanks.remember(-1, pages, 1)
    expect(blanks.state(-1, pages)).toEqual({
      typeId: 1,
      saved: { 1: null, 2: null, 3: null, 4: null, 5: null },
      proxyId: null,
    })
    await blanks.link(-1, 1, 1, 17)
    // Địa chỉ không thuộc loại nào: chỉ trang đã bấm mới tính là đã lưu.
    await blanks.link(-1, 4, 2, 18)
    expect(blanks.state(-1, pages)?.saved).toEqual({ 1: 17, 2: 17, 3: 18, 4: 18, 5: null })
    accounts.delete(17)
    expect(blanks.state(-1, pages)?.saved).toMatchObject({ 1: null, 2: null, 3: 18 })
    expect(blanks.state(-5, pages)).toBeNull()
  })

  it('finds the page an account was saved from', async () => {
    const { blanks } = setup()
    blanks.create(1)
    const pages = [page(1, FB, true), page(2, 'https://facebook.com/x'), page(3, MUSE)]
    blanks.remember(-1, pages, 1)
    await blanks.link(-1, 2, 1, 17)
    expect(blanks.locate(17)).toEqual({ browserId: -1, pageId: 2 })
    expect(blanks.locate(18)).toBeNull()
    // Trang đã bấm Lưu bị đóng: trang khác cùng loại.
    blanks.remember(-1, [pages[0]!, pages[2]!], 1)
    expect(blanks.locate(17)).toEqual({ browserId: -1, pageId: 1 })
    // Không còn trang nào của loại đó: trang chủ.
    blanks.remember(-1, [page(1, MUSE, true)], 1)
    expect(blanks.locate(17)).toEqual({ browserId: -1, pageId: 1 })
  })

  it('copies only cookies of the type to the saved account, now and on every sync', async () => {
    const { blanks, jar, mirror, make } = setup()
    blanks.create(1)
    const fb = [cookie('.facebook.com', 'c_user', 'an'), cookie('www.facebook.com', 'xs', '1')]
    jar.cookies = [...fb, cookie('muse.ai', 'sid', 'm')]
    await blanks.link(-1, 1, 1, 17)
    expect(mirror).toHaveBeenCalledExactlyOnceWith('uid-17', fb, 'facebook.com')
    expect(blanks.get(-1)?.links).toEqual([
      { accountId: 17, typeId: 1, pageId: 1, identity: sha('an'), syncing: true },
    ])
    await blanks.link(-1, 3, 2, 18)
    mirror.mockClear()
    await blanks.sync(-1)
    expect(mirror.mock.calls.map((c) => [c[0], c[2]])).toEqual([
      ['uid-17', 'facebook.com'],
      ['uid-18', 'muse.ai'],
    ])
    expect(make().get(-1)?.links).toHaveLength(2)
  })

  it('stops when another person signs in, and keeps the login after a sign-out', async () => {
    const { blanks, jar, mirror, onChanged, store } = setup()
    blanks.create(1)
    const pages = [page(1, FB, true)]
    jar.cookies = [cookie('.facebook.com', 'c_user', 'an')]
    await blanks.link(-1, 1, 1, 17)
    mirror.mockClear()
    onChanged.mockClear()
    // Đăng xuất: không chép (sẽ làm tài khoản đã lưu mất đăng nhập), vẫn là đã lưu.
    jar.cookies = [cookie('.facebook.com', 'datr', 'x')]
    await blanks.sync(-1)
    expect(mirror).not.toHaveBeenCalled()
    expect(blanks.state(-1, pages)?.saved).toEqual({ 1: 17 })
    // Vào lại đúng người.
    jar.cookies = [cookie('.facebook.com', 'c_user', 'an')]
    await blanks.sync(-1)
    expect(mirror).toHaveBeenCalledTimes(1)
    expect(onChanged).not.toHaveBeenCalled()
    // Người khác.
    jar.cookies = [cookie('.facebook.com', 'c_user', 'binh')]
    await blanks.sync(-1)
    expect(mirror).toHaveBeenCalledTimes(1)
    expect(onChanged).toHaveBeenCalledTimes(1)
    expect(blanks.state(-1, pages)?.saved).toEqual({ 1: null })
    expect(store.value).not.toContain('"accountId":17')
  })

  it('learns the person when the account was saved before signing in', async () => {
    const { blanks, jar, mirror } = setup()
    blanks.create(1)
    jar.cookies = [cookie('.facebook.com', 'datr', 'x')]
    await blanks.link(-1, 1, 1, 17)
    expect(blanks.get(-1)?.links[0]?.identity).toBeNull()
    expect(mirror).toHaveBeenCalledTimes(1)
    jar.cookies = [cookie('.facebook.com', 'c_user', 'an')]
    await blanks.sync(-1)
    expect(blanks.get(-1)?.links[0]?.identity).toBe(sha('an'))
  })

  it('saving the same type again replaces the old link', async () => {
    const { blanks } = setup()
    blanks.create(1)
    await blanks.link(-1, 1, 1, 17)
    await blanks.link(-1, 1, 1, 19)
    expect(blanks.get(-1)?.links.map((l) => l.accountId)).toEqual([19])
  })

  it('skips deleted accounts and survives cookie errors', async () => {
    const { blanks, accounts, mirror } = setup()
    blanks.create(1)
    await blanks.link(-1, 1, 1, 17)
    await blanks.link(-1, 2, 2, 18)
    accounts.delete(17)
    mirror.mockClear()
    mirror.mockRejectedValueOnce(new Error('disk'))
    await blanks.sync(-1)
    await blanks.sync(-1)
    expect(mirror.mock.calls.map((c) => c[0])).toEqual(['uid-18', 'uid-18'])
    await expect(blanks.sync(-9)).resolves.toBeUndefined()
  })

  it('copies one last time, then stops, when the account gets its own browser', async () => {
    const { blanks, mirror } = setup()
    blanks.create(2)
    await blanks.link(-1, 1, 2, 18)
    mirror.mockClear()
    await blanks.detach(18)
    expect(mirror).toHaveBeenCalledTimes(1)
    await blanks.sync(-1)
    await blanks.detach(18)
    await blanks.detach(17)
    expect(mirror).toHaveBeenCalledTimes(1)
    // Vẫn là đã lưu, nhưng mở tài khoản thì tới trình duyệt riêng của nó.
    expect(blanks.state(-1, [page(1, MUSE, true)])?.saved).toEqual({ 1: 18 })
    expect(blanks.locate(18)).toBeNull()
  })

  it('copies one last time when the browser is closed', async () => {
    const { blanks, mirror, jar } = setup()
    blanks.create(2)
    await blanks.link(-1, 1, 2, 18)
    mirror.mockClear()
    jar.cookies = [cookie('muse.ai', 'sid', 'moi')]
    await blanks.remove(-1)
    expect(mirror).toHaveBeenCalledExactlyOnceWith('uid-18', jar.cookies, 'muse.ai')
  })

  it('runs syncs of one browser one after another', async () => {
    const { blanks, mirror } = setup()
    blanks.create(2)
    await blanks.link(-1, 1, 2, 18)
    mirror.mockClear()
    let release = (): void => undefined
    mirror.mockImplementationOnce(() => new Promise<void>((r) => (release = r)))
    const first = blanks.sync(-1)
    const second = blanks.sync(-1)
    await vi.waitFor(() => expect(mirror).toHaveBeenCalledTimes(1))
    await new Promise((r) => setTimeout(r, 5))
    expect(mirror).toHaveBeenCalledTimes(1)
    release()
    await Promise.all([first, second])
    expect(mirror).toHaveBeenCalledTimes(2)
  })

  it('remembers the proxy of a browser across restarts and writes only real changes', () => {
    const { blanks, make, write } = setup()
    blanks.create(1)
    blanks.create(2)
    write.mockClear()
    expect(blanks.setProxy(-1, 7)).toBe(true)
    expect(blanks.setProxy(-1, 7)).toBe(false)
    expect(blanks.setProxy(-9, 7)).toBe(false)
    expect(write).toHaveBeenCalledTimes(1)
    const again = make()
    expect(again.get(-1)?.proxyId).toBe(7)
    expect(again.get(-2)?.proxyId).toBeNull()
    expect(again.state(-1, [])).toEqual({ typeId: 1, saved: {}, proxyId: 7 })
  })

  it('reads browsers stored before proxies existed as using none, and ignores a bad proxy id', () => {
    const old = { uid: 'x', typeId: 1, pages: [], activePageId: 0, links: [] }
    const { blanks } = setup(
      JSON.stringify([
        { id: -1, ...old },
        { id: -2, ...old, proxyId: 'x' },
        { id: -3, ...old, proxyId: 4 },
      ]),
    )
    expect(blanks.list().map((r) => r.proxyId)).toEqual([null, null, 4])
  })

  it('lists browsers of a proxy and lets them go when it is deleted', () => {
    const { blanks, make, write } = setup()
    for (const proxyId of [7, 8, 7]) blanks.setProxy(blanks.create(1).id, proxyId)
    blanks.create(1)
    expect(blanks.usingProxy(7)).toEqual([-1, -3])
    write.mockClear()
    expect(blanks.dropProxies([99])).toEqual([])
    expect(write).not.toHaveBeenCalled()
    expect(blanks.dropProxies([7, 99])).toEqual([-1, -3])
    expect(write).toHaveBeenCalledTimes(1)
    expect(
      make()
        .list()
        .map((r) => r.proxyId),
    ).toEqual([null, 8, null, null])
  })
})
