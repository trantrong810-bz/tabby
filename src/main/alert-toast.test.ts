import { describe, expect, it } from 'vitest'
import type { AlertItem } from '../shared/alerts'
import { alertToast } from './alert-toast'

const now = new Date(2026, 11, 25, 9, 0)
const item = (patch: Partial<AlertItem>): AlertItem => ({
  kind: 'proxyDown',
  targetId: 2,
  name: 'HN-02',
  typeName: null,
  since: now.toISOString(),
  accounts: 4,
  expiresOn: null,
  ...patch,
})
const expiry = (expiresOn: string, patch: Partial<AlertItem> = {}) =>
  item({ kind: 'proxyExpiry', name: 'SG-01', accounts: 2, expiresOn, ...patch })
const out = (patch: Partial<AlertItem> = {}) =>
  item({
    kind: 'signedOut',
    targetId: 12,
    name: 'Shop giày',
    typeName: 'Facebook',
    accounts: 0,
    ...patch,
  })

describe('alertToast', () => {
  it('says which proxy is down and what it blocks', () => {
    expect(alertToast([item({})], 'vi', now)).toEqual({
      title: 'Proxy HN-02 bị lỗi',
      body: '4 tài khoản đang bị chặn. Bấm để xem.',
    })
    expect(alertToast([item({ accounts: 1 })], 'en', now)).toEqual({
      title: 'Proxy HN-02 is down',
      body: '1 account is blocked. Click to view.',
    })
    expect(alertToast([item({})], 'en', now).body).toBe('4 accounts are blocked. Click to view.')
    expect(alertToast([item({ accounts: 0 })], 'vi', now).body).toBe('Bấm để xem.')
    expect(alertToast([item({ accounts: 0 })], 'en', now).body).toBe('Click to view.')
  })

  it('says how long a proxy has left', () => {
    const title = (date: string, lang: 'vi' | 'en') => alertToast([expiry(date)], lang, now).title
    expect(title('2026-12-28', 'vi')).toBe('Proxy SG-01 còn 3 ngày hết hạn')
    expect(title('2026-12-26', 'vi')).toBe('Proxy SG-01 hết hạn ngày mai')
    expect(title('2026-12-25', 'vi')).toBe('Proxy SG-01 hết hạn hôm nay')
    expect(title('2026-12-24', 'vi')).toBe('Proxy SG-01 đã hết hạn')
    expect(title('2026-12-28', 'en')).toBe('Proxy SG-01 expires in 3 days')
    expect(title('2026-12-26', 'en')).toBe('Proxy SG-01 expires tomorrow')
    expect(title('2026-12-25', 'en')).toBe('Proxy SG-01 expires today')
    expect(title('2026-12-24', 'en')).toBe('Proxy SG-01 has expired')
    expect(alertToast([expiry('2026-12-28')], 'vi', now).body).toBe(
      '2 tài khoản đang dùng. Bấm để xem.',
    )
    expect(alertToast([expiry('2026-12-28', { accounts: 1 })], 'en', now).body).toBe(
      '1 account uses it. Click to view.',
    )
    expect(alertToast([expiry('2026-12-28')], 'en', now).body).toBe(
      '2 accounts use it. Click to view.',
    )
  })

  it('names the account that was signed out, never its username', () => {
    expect(alertToast([out()], 'vi', now)).toEqual({
      title: 'Facebook #12 (Shop giày) đã bị đăng xuất',
      body: 'Bấm để mở và đăng nhập lại.',
    })
    expect(alertToast([out({ name: '', typeName: null })], 'en', now)).toEqual({
      title: '#12 was signed out',
      body: 'Click to open it and sign in again.',
    })
  })

  it('puts several into one, three lines at most', () => {
    const many = [item({}), out(), expiry('2026-12-26'), out({ targetId: 13, name: '' })]
    expect(alertToast(many, 'vi', now)).toEqual({
      title: '4 việc cần xử lý',
      body: 'Proxy HN-02 bị lỗi\nFacebook #12 (Shop giày) đã bị đăng xuất\nvà 2 việc khác',
    })
    expect(alertToast(many.slice(0, 3), 'en', now)).toEqual({
      title: '3 things need attention',
      body: 'Proxy HN-02 is down\nFacebook #12 (Shop giày) was signed out\nProxy SG-01 expires tomorrow',
    })
    expect(alertToast(many, 'en', now).body.split('\n')[2]).toBe('and 2 more')
  })
})
