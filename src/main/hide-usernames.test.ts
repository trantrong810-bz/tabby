import { describe, expect, it } from 'vitest'
import { HIDDEN_USERNAME as X, usernameHider } from './hide-usernames'

describe('usernameHider', () => {
  const hide = usernameHider(['an@x.vn', ' Lan.Shop ', 'ab', '', 'an@x.vn.com', 'a+b(c)'])

  it('hides usernames in strings at any depth, without changing keys or the input', () => {
    const input = { 'an@x.vn': 1, list: ['Hộp thư - an@x.vn - Gmail', { title: 'LAN.SHOP' }] }
    const copy = structuredClone(input)
    expect(hide(input)).toEqual({
      'an@x.vn': 1,
      list: [`Hộp thư - ${X} - Gmail`, { title: X }],
    })
    expect(input).toEqual(copy)
  })

  it('keeps numbers, booleans, null and undefined', () => {
    expect(hide([1, true, null, undefined])).toEqual([1, true, null, undefined])
  })

  it('hides the URL-encoded form', () => {
    expect(hide('https://x.vn/?u=an%40x.vn&k=1')).toBe(`https://x.vn/?u=${X}&k=1`)
    expect(hide('https://x.vn/?q=to%20an%40x.vn')).toBe(`https://x.vn/?q=to%20${X}`)
  })

  it('matches the longest username first', () => {
    expect(hide('an@x.vn.com')).toBe(X)
  })

  it('leaves longer words and short names alone', () => {
    expect(hide('lan.shopping ab lan.shop2 đlan.shop')).toBe('lan.shopping ab lan.shop2 đlan.shop')
  })

  it('treats special characters literally', () => {
    expect(hide('hi a+b(c)!')).toBe(`hi ${X}!`)
    expect(hide('hi aab(c)!')).toBe('hi aab(c)!')
    expect(usernameHider(['a-b_c.d*e'])('x a-b_c.d*e')).toBe(`x ${X}`)
  })

  it('returns the value as it is when there is nothing to hide', () => {
    const value = { a: 'x' }
    expect(usernameHider(['', 'ab'])(value)).toBe(value)
  })
})
