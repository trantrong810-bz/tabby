import { describe, expect, it, vi } from 'vitest'
import { NotFoundError } from '../shared/ipc-contract'
import type { CookieRecord, PageSave, SaveSignIn } from '../shared/types'
import { ValidationError } from '../shared/validation'
import { SaveAccount, type SaveAccountDeps, type SavePage } from './save-account'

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
const FB = 'https://www.facebook.com/shop?x=1'
const an = cookie('.facebook.com', 'c_user', 'an')
const muse = cookie('muse.ai', 'sid', 'm')
const unsaved = (typeIds: number[], own = false): PageSave => ({ kind: 'unsaved', typeIds, own })

/** Trình duyệt "Trống" -1, trang 5 đang ở Facebook, đăng nhập "an"; tài khoản #17 là "binh". */
function setup(patch: Partial<SavePage> = {}) {
  const page: SavePage = {
    uid: 'browser',
    url: FB,
    save: unsaved([1]),
    browserTypeId: null,
    others: [],
    proxyId: 4,
    ...patch,
  }
  const jars: Record<string, CookieRecord[]> = {
    browser: [an, muse],
    'uid-17': [cookie('.facebook.com', 'c_user', 'binh')],
    'uid-18': [],
  }
  const types = [
    { id: 1, homeUrl: 'https://www.facebook.com/', identityCookie: 'c_user' },
    { id: 2, homeUrl: 'https://muse.ai/', identityCookie: '' },
  ]
  const accounts = [
    { id: 17, uid: 'uid-17', typeId: 1 },
    { id: 18, uid: 'uid-18', typeId: 2 },
  ]
  const open = new Set<number>()
  const state = { signIn: 'in' as SaveSignIn, suffice: false }
  const log: string[] = []
  const deps = {
    page: vi.fn((browserId: number, pageId: number) =>
      browserId === -1 && pageId === 5 ? page : null,
    ),
    types: () => types,
    accounts: (typeId: number) => accounts.filter((a) => a.typeId === typeId),
    isOpen: (id: number) => open.has(id),
    cookies: vi.fn((uid: string) => Promise.resolve([...(jars[uid] ?? [])])),
    signIn: vi.fn(() => Promise.resolve(state.signIn)),
    cookiesSuffice: vi.fn(() => state.suffice),
    createType: vi.fn((input: { name: string; homeUrl: string }) => {
      log.push('createType')
      const type = { id: 9, homeUrl: input.homeUrl, identityCookie: '' }
      types.push(type)
      return type
    }),
    createAccount: vi.fn<SaveAccountDeps['createAccount']>((typeId) => {
      log.push('createAccount')
      accounts.push({ id: 21, uid: 'uid-21', typeId })
      return 21
    }),
    link: vi.fn(() => {
      log.push('link')
      return Promise.resolve()
    }),
    detach: vi.fn(() => {
      log.push('detach')
      return Promise.resolve()
    }),
    reload: vi.fn(() => void log.push('reload')),
    mirror: vi.fn(() => {
      log.push('mirror')
      return Promise.resolve()
    }),
    move: vi.fn(() => {
      log.push('move')
    }),
  } satisfies SaveAccountDeps
  return { saver: new SaveAccount(deps), deps, page, jars, open, state, log, accounts }
}

describe('SaveAccount.check', () => {
  it('reports the state and changes nothing', async () => {
    const { saver, deps, log, state, jars } = setup()
    state.signIn = 'maybeOut'
    expect(await saver.check(-1, 5, { typeId: 1 })).toEqual({
      signIn: 'maybeOut',
      existing: null,
      move: 'no',
    })
    expect(deps.signIn).toHaveBeenCalledWith(-1, 5, 'https://www.facebook.com/', jars.browser)
    expect(log).toEqual([])
  })

  it('works for a type that does not exist yet, without creating it', async () => {
    const { saver, log, deps } = setup({ save: unsaved([]), url: 'https://mail.test/inbox' })
    const target = { name: 'Thư', homeUrl: 'https://mail.test/' }
    expect(await saver.check(-1, 5, target)).toEqual({ signIn: 'in', existing: null, move: 'no' })
    expect(deps.signIn).toHaveBeenCalledWith(-1, 5, 'https://mail.test/', expect.anything())
    expect(log).toEqual([])
  })

  it('finds the account with the same identity cookie, and whether it is open', async () => {
    const { saver, jars, open } = setup()
    jars['uid-17'] = [an]
    expect((await saver.check(-1, 5, { typeId: 1 })).existing).toEqual({
      accountId: 17,
      open: false,
    })
    open.add(17)
    expect((await saver.check(-1, 5, { typeId: 1 })).existing).toEqual({
      accountId: 17,
      open: true,
    })
  })

  it('compares only the identity cookie of the site, and never an empty one', async () => {
    const { saver, jars } = setup()
    jars['uid-17'] = [cookie('.evil.test', 'c_user', 'an'), cookie('.facebook.com', 'xs', 'an')]
    expect((await saver.check(-1, 5, { typeId: 1 })).existing).toBeNull()
    jars.browser = [cookie('.facebook.com', 'c_user', '')]
    jars['uid-17'] = [cookie('.facebook.com', 'c_user', '')]
    expect((await saver.check(-1, 5, { typeId: 1 })).existing).toBeNull()
  })

  it('ignores accounts whose cookies cannot be read', async () => {
    const { saver, deps, jars } = setup()
    deps.cookies.mockImplementation((uid) =>
      uid === 'uid-17' ? Promise.reject(new Error('x')) : Promise.resolve(jars[uid]!),
    )
    expect((await saver.check(-1, 5, { typeId: 1 })).existing).toBeNull()
  })

  it('does not take the account of this very browser for the same person', async () => {
    // Trình duyệt của #17 vừa đăng nhập người khác: phiên của #17 chính là phiên này.
    const { saver } = setup({ uid: 'uid-17', save: unsaved([1], true), browserTypeId: 1 })
    expect((await saver.check(-1, 5, { typeId: 1 })).existing).toBeNull()
  })

  it.each<[string, Partial<SavePage>, 'no' | 'move']>([
    ['no other tab of the type', { others: ['https://muse.ai/', 'https://mail.test/'] }, 'no'],
    ['another tab of the type', { others: ['https://m.facebook.com/'] }, 'move'],
    ['the browser is of another type', { browserTypeId: 2 }, 'no'],
    ['the browser is of the same type', { browserTypeId: 1, save: unsaved([1], true) }, 'move'],
  ])('moves only when the login is shared: %s', async (_name, patch, expected) => {
    const { saver, state } = setup(patch)
    expect((await saver.check(-1, 5, { typeId: 1 })).move).toBe(expected === 'no' ? 'no' : 'warn')
    state.suffice = true
    expect((await saver.check(-1, 5, { typeId: 1 })).move).toBe(expected === 'no' ? 'no' : 'sure')
  })

  it('refuses what cannot be saved', async () => {
    const { saver } = setup()
    await expect(saver.check(-1, 6, { typeId: 1 })).rejects.toThrow(NotFoundError)
    await expect(saver.check(-1, 5, { typeId: 99 })).rejects.toThrow(NotFoundError)
    // Địa chỉ đã khớp loại 1 thì không lưu thành loại khác.
    await expect(saver.check(-1, 5, { typeId: 2 })).rejects.toThrow(ValidationError)
    for (const save of [{ kind: 'none' }, { kind: 'account', accountId: 17 }] as PageSave[])
      await expect(setup({ save }).saver.check(-1, 5, { typeId: 1 })).rejects.toThrow(
        ValidationError,
      )
  })

  it('lets a page of no known type be saved to any type', async () => {
    const { saver } = setup({ save: unsaved([]), url: 'https://mail.test/' })
    await expect(saver.check(-1, 5, { typeId: 2 })).resolves.toMatchObject({ move: 'no' })
  })
})

describe('SaveAccount.save', () => {
  it('saves in place with the proxy of the browser', async () => {
    const { saver, deps, log } = setup()
    expect(await saver.save(-1, 5, { typeId: 1 }, {})).toEqual({ accountId: 21, moved: false })
    expect(deps.createAccount).toHaveBeenCalledWith(1, 4)
    expect(deps.link).toHaveBeenCalledWith(-1, 5, 1, 21, false)
    expect(log).toEqual(['createAccount', 'link'])
  })

  it('creates the new type first', async () => {
    const { saver, deps, log } = setup({ save: unsaved([]), url: 'https://mail.test/inbox' })
    const target = { name: 'Thư', homeUrl: 'https://mail.test/' }
    await saver.save(-1, 5, target, {})
    expect(deps.createType).toHaveBeenCalledWith(target)
    expect(deps.link).toHaveBeenCalledWith(-1, 5, 9, 21, false)
    expect(log).toEqual(['createType', 'createAccount', 'link'])
  })

  it('updates the existing account without touching its proxy', async () => {
    const { saver, deps, jars, log } = setup()
    jars['uid-17'] = [an]
    expect(await saver.save(-1, 5, { typeId: 1 }, { account: 17 })).toEqual({
      accountId: 17,
      moved: false,
    })
    expect(deps.link).toHaveBeenCalledWith(-1, 5, 1, 17, false)
    expect(log).toEqual(['detach', 'link'])
  })

  it('updates an open account once, then reloads its tabs', async () => {
    const { saver, deps, jars, log, open } = setup()
    jars['uid-17'] = [an]
    open.add(17)
    await saver.save(-1, 5, { typeId: 1 }, { account: 17 })
    expect(deps.link).toHaveBeenCalledWith(-1, 5, 1, 17, true)
    expect(deps.reload).toHaveBeenCalledWith(17)
    expect(log).toEqual(['detach', 'link', 'reload'])
    // Trang phải chuyển: chép, tải lại #17 rồi tới đó.
    const shared = setup({ others: ['https://www.facebook.com/'] })
    shared.jars['uid-17'] = [an]
    shared.open.add(17)
    await shared.saver.save(-1, 5, { typeId: 1 }, { account: 17, move: true })
    expect(shared.log).toEqual(['detach', 'mirror', 'reload', 'move'])
  })

  it('copies only the cookies of the type before moving to the exact address', async () => {
    const { saver, deps, log } = setup({ others: ['https://www.facebook.com/'] })
    expect(await saver.save(-1, 5, { typeId: 1 }, { move: true })).toEqual({
      accountId: 21,
      moved: true,
    })
    expect(deps.mirror).toHaveBeenCalledExactlyOnceWith('uid-21', [an], 'facebook.com')
    expect(deps.move).toHaveBeenCalledExactlyOnceWith(-1, 5, 21, FB)
    expect(log).toEqual(['createAccount', 'mirror', 'move'])
  })

  it('moves an updated account the same way', async () => {
    const { saver, deps, jars, state } = setup({ others: ['https://www.facebook.com/'] })
    state.suffice = true
    jars['uid-17'] = [an]
    await saver.save(-1, 5, { typeId: 1 }, { account: 17 })
    expect(deps.mirror).toHaveBeenCalledWith('uid-17', [an], 'facebook.com')
    expect(deps.move).toHaveBeenCalledWith(-1, 5, 17, FB)
  })

  it('does nothing while a question is open', async () => {
    const out = setup()
    out.state.signIn = 'out'
    await expect(out.saver.save(-1, 5, { typeId: 1 }, { signIn: true })).rejects.toThrow(
      ValidationError,
    )
    const maybe = setup()
    maybe.state.signIn = 'maybeOut'
    await expect(maybe.saver.save(-1, 5, { typeId: 1 }, {})).rejects.toThrow(ValidationError)
    const same = setup()
    same.jars['uid-17'] = [an]
    await expect(same.saver.save(-1, 5, { typeId: 1 }, {})).rejects.toThrow(ValidationError)
    const moving = setup({ others: ['https://www.facebook.com/'] })
    await expect(moving.saver.save(-1, 5, { typeId: 1 }, {})).rejects.toThrow(ValidationError)
    for (const { log } of [out, maybe, same, moving]) expect(log).toEqual([])
  })

  it('saves a page once when pressed twice', async () => {
    const { saver, page, deps } = setup()
    deps.link.mockImplementation(() => {
      page.save = { kind: 'account', accountId: 21 }
      return Promise.resolve()
    })
    const results = await Promise.allSettled([
      saver.save(-1, 5, { typeId: 1 }, {}),
      saver.save(-1, 5, { typeId: 1 }, {}),
    ])
    expect(results.map((r) => r.status)).toEqual(['fulfilled', 'rejected'])
    expect(deps.createAccount).toHaveBeenCalledTimes(1)
  })
})
