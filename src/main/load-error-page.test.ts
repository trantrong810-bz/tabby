import { describe, expect, it } from 'vitest'
import { loadErrorPage } from './load-error-page'
import { PROXY_ERROR_PREFIX } from './proxy-error-page'

const read = (url: string, code: number, lang: 'vi' | 'en' = 'vi'): string =>
  decodeURIComponent(loadErrorPage(url, code, lang)!.slice(PROXY_ERROR_PREFIX.length))

describe('loadErrorPage', () => {
  it('says why and links back to the same address', () => {
    const page = read('http://127.0.0.1:9/a?b="<i>"', -102)
    expect(page).toContain('không trả lời')
    expect(page).toContain('href="http://127.0.0.1:9/a?b=&quot;&lt;i&gt;&quot;"')
    expect(page).toContain('Thử lại')
    expect(page).not.toContain('<script')
    expect(read('https://khong-co.vn/', -105)).toContain('Không tìm thấy địa chỉ')
    expect(read('https://x.vn/', -106)).toContain('mất mạng')
    expect(read('https://x.vn/', -202)).toContain('Chứng chỉ')
    expect(read('https://x.vn/', -379)).toContain('-379')
  })

  it('follows the app language', () => {
    const page = read('https://x.vn/', -106, 'en')
    expect(page).toContain('<html lang="en">')
    expect(page).toContain('Try again')
    expect(page).not.toContain('Thử lại')
  })

  it('ignores cancelled loads and addresses that are not web pages', () => {
    expect(loadErrorPage('https://x.vn/', -3, 'vi')).toBeNull()
    expect(loadErrorPage('about:blank', -105, 'vi')).toBeNull()
    expect(loadErrorPage('data:text/html,x', -300, 'vi')).toBeNull()
  })
})
