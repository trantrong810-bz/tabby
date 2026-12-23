import { describe, expect, it } from 'vitest'
import { typeForUrl } from './type-match'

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
