import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { openDatabase } from './db'
import { createRepository } from './repository'
import { SIGN_OUT_CONFIRM_MS, SignIns, signInRule, signInState } from './sign-ins'

const NOW = Date.UTC(2026, 11, 25)
const later = NOW / 1000 + 86_400
type C = { name: string; value: string; expirationDate?: number }
const FB: C[] = [
  { name: 'c_user', value: '100', expirationDate: later + 50 },
  { name: 'xs', value: 'v4lue', expirationDate: later },
]

describe('signInRule', () => {
  it('knows Facebook, Gmail and YouTube by the home page only', () => {
    const site = (url: string) => signInRule(url)?.site ?? null
    expect(site('https://www.facebook.com/')).toBe('facebook')
    expect(site('https://business.facebook.com/x')).toBe('facebook')
    expect(site('https://mail.google.com/')).toBe('google')
    expect(site('https://www.gmail.com/')).toBe('google')
    expect(site('https://m.youtube.com/')).toBe('youtube')
    for (const other of [
      'https://notfacebook.com/',
      'https://gemini.google.com/',
      'https://muse.ai/',
      'x',
    ])
      expect(site(other)).toBeNull()
  })
})

describe('signInState', () => {
  const fb = signInRule('https://facebook.com/')!
  const google = signInRule('https://mail.google.com/')!
  it('needs every group and gives the earliest end', () => {
    expect(signInState(fb, FB, NOW)).toEqual({ signedIn: true, until: later * 1000 })
    expect(signInState(fb, FB.slice(0, 1), NOW)).toEqual({ signedIn: false })
    expect(signInState(fb, [FB[0]!, { name: 'xs', value: '' }], NOW)).toEqual({ signedIn: false })
    expect(signInState(fb, FB, later * 1000)).toEqual({ signedIn: false })
  })
  it('accepts any Google session cookie; one without an end has no known end', () => {
    const one = [{ name: '__Secure-3PSID', value: 'x', expirationDate: later }]
    expect(signInState(google, one, NOW)).toMatchObject({ signedIn: true })
    expect(signInState(google, [{ name: 'SID', value: 'x' }], NOW)).toEqual({
      signedIn: true,
      until: null,
    })
    expect(signInState(google, [{ name: 'NID', value: 'x' }], NOW)).toEqual({ signedIn: false })
  })
})

describe('SignIns', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: NOW })
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  function setup() {
    const db = openDatabase(':memory:')
    const repo = createRepository(db)
    const fb = repo.createAccountType({
      name: 'FB2',
      homeUrl: 'https://facebook.com/',
      color: null,
    })
    const yt = repo.createAccountType({ name: 'YT2', homeUrl: 'https://youtube.com/', color: null })
    const a = repo.createAccount({ typeId: fb.id, nickname: 'A' })
    const state = { cookies: FB, open: true, locked: false }
    const deps = {
      db,
      accounts: () =>
        repo.listAccounts().map((x) => ({
          id: x.id,
          uid: x.uid,
          homeUrl: repo.listAccountTypes().find((t) => t.id === x.typeId)!.homeUrl,
          open: state.open,
        })),
      cookies: vi.fn(() => Promise.resolve(state.cookies)),
      locked: () => state.locked,
      signedIn: vi.fn(),
      signedOut: vi.fn(),
    }
    return { db, repo, yt, a, state, deps, signIns: new SignIns(deps) }
  }

  it('reports a sign-out only after the account was seen signed in, and only when it lasts', async () => {
    const { a, state, deps, signIns } = setup()
    state.cookies = []
    await signIns.changed(a.id)
    await vi.advanceTimersByTimeAsync(SIGN_OUT_CONFIRM_MS)
    expect(deps.signedOut).not.toHaveBeenCalled()

    state.cookies = FB
    await signIns.changed(a.id)
    expect(deps.signedIn).toHaveBeenCalledWith(a.id)

    // Đăng nhập lại: cookie mất rồi có lại trong vài giây.
    state.cookies = []
    await signIns.changed(a.id)
    state.cookies = FB
    await vi.advanceTimersByTimeAsync(SIGN_OUT_CONFIRM_MS)
    expect(deps.signedOut).not.toHaveBeenCalled()

    state.cookies = []
    await signIns.changed(a.id)
    await signIns.changed(a.id)
    await vi.advanceTimersByTimeAsync(SIGN_OUT_CONFIRM_MS)
    expect(deps.signedOut).toHaveBeenCalledExactlyOnceWith(a.id)
  })

  it('a closed account is reported when its saved end passes, without opening its session', async () => {
    const { a, state, deps, signIns } = setup()
    await signIns.changed(a.id)
    state.open = false
    deps.cookies.mockClear()
    signIns.tick()
    expect(deps.signedOut).not.toHaveBeenCalled()
    vi.setSystemTime(later * 1000 + 1)
    signIns.tick()
    expect(deps.signedOut).toHaveBeenCalledWith(a.id)
    expect(deps.cookies).not.toHaveBeenCalled()
  })

  it('looks at open accounts on tick, never while locked', async () => {
    const { a, state, deps, signIns } = setup()
    state.locked = true
    signIns.tick()
    await signIns.changed(a.id)
    expect(deps.cookies).not.toHaveBeenCalled()
    state.locked = false
    signIns.tick()
    await vi.advanceTimersByTimeAsync(0)
    expect(signIns.known()).toEqual(new Set([a.id]))
  })

  it('forgets when the account changes to another site or is gone', async () => {
    const { db, repo, yt, a, state, deps, signIns } = setup()
    await signIns.changed(a.id)
    repo.updateAccounts([a.id], { typeId: yt.id })
    expect(signIns.known().size).toBe(0)
    state.cookies = []
    await signIns.changed(a.id)
    await vi.advanceTimersByTimeAsync(SIGN_OUT_CONFIRM_MS)
    expect(deps.signedOut).not.toHaveBeenCalled()
    repo.removeAccounts([a.id])
    repo.purgeAccounts([a.id])
    expect(db.prepare('SELECT COUNT(*) AS n FROM sign_ins').get()!.n).toBe(0)
  })

  it('keeps no cookie value', async () => {
    const { db, a, signIns } = setup()
    await signIns.changed(a.id)
    const rows = JSON.stringify(db.prepare('SELECT * FROM sign_ins').all())
    expect(rows).toContain('facebook')
    expect(rows).not.toContain('v4lue')
  })
})
