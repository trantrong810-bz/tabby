import { describe, expect, it } from 'vitest'
import { isGoogleSignIn, typeForUrl, typesForUrl } from './type-match'

const types = [
  { id: 1, homeUrl: 'https://www.facebook.com/' },
  { id: 2, homeUrl: 'https://muse.ai/' },
  { id: 3, homeUrl: 'https://business.facebook.com/' },
  { id: 4, homeUrl: 'hỏng' },
]

describe('typeForUrl', () => {
  it('matches the site, including its subdomains', () => {
    expect(typeForUrl(types, 'https://m.facebook.com/me?x=1')?.id).toBe(1)
    expect(typeForUrl(types, 'https://muse.ai/a')?.id).toBe(2)
  })
  it('prefers the given type when several share a site', () => {
    expect(typeForUrl(types, 'https://facebook.com/', 3)?.id).toBe(3)
    expect(typeForUrl(types, 'https://facebook.com/', 2)?.id).toBe(1)
  })
  it.each(['https://notfacebook.com/', 'https://accounts.google.com/', 'data:text/html,x', ''])(
    'finds nothing for %s',
    (url) => expect(typeForUrl(types, url)).toBeNull(),
  )
})

describe('typesForUrl', () => {
  const google = [
    { id: 1, homeUrl: 'https://mail.google.com/' },
    { id: 2, homeUrl: 'https://gemini.google.com/app' },
    { id: 3, homeUrl: 'https://muse.ai/' },
    { id: 4, homeUrl: 'https://muse.ai/shop' },
    { id: 5, homeUrl: 'https://www.facebook.com/' },
  ]
  const ids = (url: string, preferred?: number) =>
    typesForUrl(google, url, preferred).map((t) => t.id)

  it('takes the type with the very same host when types share a site', () => {
    expect(ids('https://mail.google.com/mail/u/0/')).toEqual([1])
    expect(ids('https://gemini.google.com/app/x')).toEqual([2])
    expect(ids('https://gemini.google.com/app/x', 1)).toEqual([2])
    expect(ids('https://facebook.com/')).toEqual([5])
  })
  it('falls back to the site, and lists every match with the preferred one first', () => {
    expect(ids('https://m.facebook.com/')).toEqual([5])
    expect(ids('https://myaccount.google.com/', 2)).toEqual([2, 1])
    expect(ids('https://muse.ai/thread/1')).toEqual([3, 4])
    expect(ids('https://muse.ai/thread/1', 4)).toEqual([4, 3])
  })
  it.each(['https://mail.test/', 'data:text/html,x', 'about:blank', ''])('is empty for %s', (url) =>
    expect(ids(url)).toEqual([]),
  )
})

describe('isGoogleSignIn', () => {
  it('is only the Google sign-in host', () => {
    expect(isGoogleSignIn('https://accounts.google.com/v3/signin')).toBe(true)
    for (const url of ['https://mail.google.com/', 'https://accounts.google.com.test/', ''])
      expect(isGoogleSignIn(url)).toBe(false)
  })
})
