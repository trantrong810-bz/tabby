import { describe, expect, it } from 'vitest'
import { articleOf, MAX_READER_URL, readerUrl, type Article } from './page-reader'

const RAW = {
  title: ' Giá vàng ',
  byline: 'An Bình',
  siteName: 'Báo A',
  content: '<p>Nội <b>dung</b></p>',
  length: 900,
  lang: 'vi',
  dir: null,
}
const ARTICLE: Article = {
  title: 'Giá vàng',
  byline: 'An Bình',
  siteName: 'Báo A',
  content: '<p>Nội <b>dung</b></p>',
  lang: 'vi',
  dir: '',
}
const PREFIX = 'data:text/html;charset=utf-8;base64,'
const html = (article: Article, source = 'https://a.vn/x?a=1&b=2', lang: 'vi' | 'en' = 'vi') => {
  const url = readerUrl(article, source, lang)
  expect(url?.startsWith(PREFIX)).toBe(true)
  return Buffer.from(url!.slice(PREFIX.length), 'base64').toString('utf8')
}

describe('articleOf', () => {
  it('keeps the parts the reader shows', () => {
    expect(articleOf(RAW)).toEqual(ARTICLE)
    expect(articleOf({ ...RAW, byline: null, siteName: 5, lang: undefined })).toEqual({
      ...ARTICLE,
      byline: '',
      siteName: '',
      lang: '',
    })
  })

  it('refuses pages without a real article', () => {
    for (const value of [
      null,
      undefined,
      'x',
      {},
      { ...RAW, content: '' },
      { ...RAW, content: 5 },
      { ...RAW, length: 199 },
      { ...RAW, length: '900' },
    ])
      expect(articleOf(value)).toBeNull()
  })
})

describe('readerUrl', () => {
  it('shows title, author, site and text', () => {
    const page = html(ARTICLE)
    expect(page).toContain('<title>Giá vàng</title>')
    expect(page).toMatch(/<h1[^>]*>Giá vàng<\/h1>/)
    expect(page).toContain('An Bình')
    expect(page).toContain('Báo A')
    expect(page).toContain('<p>Nội <b>dung</b></p>')
    expect(page).toContain('<html lang="vi"')
    expect(page).toContain('Mở trang gốc')
    expect(html(ARTICLE, undefined, 'en')).toContain('Open original page')
    expect(page).toContain('href="https://a.vn/x?a=1&amp;b=2"')
  })

  it('runs nothing and loads only pictures', () => {
    const csp = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html(ARTICLE))?.[1]
    expect(csp?.split('; ').sort()).toEqual([
      "base-uri 'none'",
      "default-src 'none'",
      "form-action 'none'",
      'img-src http: https: data:',
      "style-src 'unsafe-inline'",
    ])
    // CSP phải đứng trước mọi thứ lấy từ trang.
    expect(html(ARTICLE).indexOf('Content-Security-Policy')).toBeLessThan(
      html(ARTICLE).indexOf('Giá vàng'),
    )
  })

  it('escapes everything but the article body', () => {
    const page = html({
      ...ARTICLE,
      title: '<img src=x>',
      byline: '<i>b</i>',
      siteName: '"s"',
      lang: '"><script>',
      dir: 'rtl" onload="x',
    })
    expect(page).not.toContain('<img src=x>')
    expect(page).not.toContain('<i>b</i>')
    expect(page).not.toContain('<script>')
    expect(page).not.toContain('onload="x')
    expect(html({ ...ARTICLE, lang: '"' })).toContain('<html lang="vi"')
    expect(html({ ...ARTICLE, dir: 'rtl' })).toContain('dir="rtl"')
  })

  it('leaves out an empty author line and links only to web pages', () => {
    expect(html({ ...ARTICLE, byline: '', siteName: '' })).not.toContain('class="meta"')
    expect(html(ARTICLE, 'javascript:alert(1)')).not.toContain('javascript:')
  })

  it('refuses an article too big for a data URL', () => {
    expect(
      readerUrl({ ...ARTICLE, content: 'x'.repeat(MAX_READER_URL) }, 'https://a.vn', 'vi'),
    ).toBeNull()
  })
})
