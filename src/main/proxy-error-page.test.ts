import { describe, expect, it } from 'vitest'
import { PROXY_ERROR_PREFIX, proxyErrorPage } from './proxy-error-page'

describe('proxyErrorPage', () => {
  it('escapes the name and only links back to web addresses', () => {
    const page = decodeURIComponent(
      proxyErrorPage('https://x.vn/?a="<b>"', '<img src=x>').slice(PROXY_ERROR_PREFIX.length),
    )
    expect(page).toContain('&lt;img src=x&gt;')
    expect(page).toContain('href="https://x.vn/?a=&quot;&lt;b&gt;&quot;"')
    expect(page).not.toContain('<script')
    const js = decodeURIComponent(
      proxyErrorPage('javascript:alert(1)', 'p').slice(PROXY_ERROR_PREFIX.length),
    )
    expect(js).not.toContain('javascript:')
  })

  it('follows the app language', () => {
    const read = (lang: 'vi' | 'en') =>
      decodeURIComponent(
        proxyErrorPage('https://x.vn/', 'P', lang).slice(PROXY_ERROR_PREFIX.length),
      )
    const en = read('en')
    expect(en).toContain('<html lang="en">')
    expect(en).toContain('Proxy connection failed')
    expect(en).toContain('Try again')
    expect(en).not.toContain('Thử lại')
    const vi = read('vi')
    expect(vi).toContain('Proxy không kết nối được')
    expect(vi).not.toContain('Try again')
  })
})
