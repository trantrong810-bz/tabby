import { describe, expect, it, vi } from 'vitest'
import type { CookieRecord } from '../shared/types'
import { cookiesSuffice, readLook, saveSignIn } from './save-sign-in'

const NOW = Date.parse('2026-12-29T08:00:00Z')
const cookie = (domain: string, name: string, patch: Partial<CookieRecord> = {}): CookieRecord => ({
  name,
  value: 'x',
  domain,
  hostOnly: false,
  path: '/',
  secure: true,
  httpOnly: true,
  sameSite: 'lax',
  session: false,
  ...patch,
})
const look = (seen: 'in' | 'maybeOut' | 'unknown') => vi.fn(() => Promise.resolve(seen))

describe('saveSignIn', () => {
  it.each([
    [
      'https://www.facebook.com/',
      [cookie('.facebook.com', 'c_user'), cookie('.facebook.com', 'xs')],
    ],
    ['https://mail.google.com/', [cookie('.google.com', 'SID')]],
    ['https://www.youtube.com/', [cookie('.youtube.com', '__Secure-3PSID')]],
  ])('trusts the cookies alone for %s', async (home, cookies) => {
    const page = look('maybeOut')
    expect(await saveSignIn(home, cookies, NOW, page)).toBe('in')
    expect(await saveSignIn(home, [], NOW, page)).toBe('out')
    expect(page).not.toHaveBeenCalled()
  })

  it('does not count expired cookies or cookies of other sites', async () => {
    const old = { expirationDate: NOW / 1000 - 1 }
    const fb = [cookie('.facebook.com', 'c_user', old), cookie('.facebook.com', 'xs', old)]
    expect(await saveSignIn('https://www.facebook.com/', fb, NOW, look('in'))).toBe('out')
    const google = [cookie('.google.com', 'SID')]
    expect(await saveSignIn('https://www.youtube.com/', google, NOW, look('in'))).toBe('out')
    const stale = [cookie('claude.ai', 'sessionKey', old)]
    expect(await saveSignIn('https://claude.ai/', stale, NOW, look('maybeOut'))).toBe('out')
  })

  it.each([
    ['https://gemini.google.com/app', cookie('.google.com', '__Secure-1PSID')],
    ['https://chatgpt.com/', cookie('.chatgpt.com', '__Secure-next-auth.session-token.0')],
    ['https://claude.ai/', cookie('.claude.ai', 'sessionKey')],
  ])('uses the cookie, then the page, for %s', async (home, session) => {
    expect(await saveSignIn(home, [session], NOW, look('maybeOut'))).toBe('in')
    expect(await saveSignIn(home, [], NOW, look('maybeOut'))).toBe('out')
    // Tên cookie có thể đã đổi: không thấy cookie mà trang cũng không nói gì thì không chặn.
    expect(await saveSignIn(home, [], NOW, look('unknown'))).toBe('unknown')
  })

  it('is sure about Muse, and only suspects other sites', async () => {
    expect(await saveSignIn('https://muse.ai/', [], NOW, look('maybeOut'))).toBe('out')
    expect(await saveSignIn('https://mail.test/', [], NOW, look('maybeOut'))).toBe('maybeOut')
    expect(await saveSignIn('https://mail.test/', [], NOW, look('unknown'))).toBe('unknown')
  })
})

describe('readLook', () => {
  const url = 'https://mail.test/inbox'
  it.each([
    'Log in',
    'Sign in',
    'Đăng nhập',
    'Log in with Google',
    'Đăng nhập bằng Google',
    ' Tạo tài khoản ',
  ])('suspects a page with a button %s', (name) =>
    expect(readLook(url, { password: false, names: ['Trợ giúp', name] })).toBe('maybeOut'),
  )
  it('suspects a password box or a sign-in address', () => {
    expect(readLook(url, { password: true, names: [] })).toBe('maybeOut')
    expect(readLook('https://mail.test/login?x=1', { password: false, names: [] })).toBe('maybeOut')
  })
  it('takes a sign-out button as signed in, even with a password box', () => {
    expect(readLook(url, { password: true, names: ['Đăng xuất'] })).toBe('in')
  })
  it('does not guess from longer texts', () => {
    const names = ['Sign in is not needed here', 'Cách đăng nhập nhanh hơn']
    expect(readLook(url, { password: false, names })).toBe('unknown')
    expect(readLook('', { password: false, names: [] })).toBe('unknown')
  })
})

it('no site has been proven to work with cookies alone yet', () => {
  expect(cookiesSuffice('https://www.facebook.com/')).toBe(false)
})
