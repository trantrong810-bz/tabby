// Chế độ đọc: trang tĩnh chỉ có chữ và ảnh của bài viết (docs/plans/menu-chuot-phai-trong-trang.md, đợt 2).
// Không phụ thuộc Electron; page-menu-setup.ts lấy bài từ trang và mở cửa sổ.

import { escapeHtml } from './proxy-error-page'

/** Bài viết Readability tìm được. `content` là HTML của trang web: không tin. */
export interface Article {
  title: string
  byline: string
  siteName: string
  content: string
  lang: string
  dir: string
}

/** Bài ngắn hơn chừng này ký tự thì coi như không phải bài viết. */
export const MIN_ARTICLE_LENGTH = 200
/** Chromium không mở data URL quá 2 MB. */
export const MAX_READER_URL = 2_000_000

const CSP = [
  "default-src 'none'",
  'img-src http: https: data:',
  "style-src 'unsafe-inline'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

const STYLE = `
:root{color-scheme:light dark}
body{margin:0;font:18px/1.7 "Segoe UI",system-ui,sans-serif;color:#1f2328;background:#fff;overflow-wrap:break-word}
main{max-width:680px;margin:0 auto;padding:40px 24px}
h1{font-size:30px;line-height:1.3}
a{color:#1f4e9c}
.meta,figcaption{color:#57606a}
.meta{font-size:15px}
img,svg,picture{max-width:100%;height:auto;border-radius:4px}
figure{margin:24px 0}
figcaption{font-size:14px;text-align:center}
blockquote{margin:24px 0;padding-left:16px;border-left:4px solid #d0d7de}
pre{overflow-x:auto}
table{display:block;overflow-x:auto;border-collapse:collapse}
th,td{border:1px solid #d0d7de;padding:6px 10px}
@media (prefers-color-scheme:dark){
body{color:#e6e8ec;background:#14171c}
a{color:#8ab4f8}
.meta,figcaption{color:#a5adba}
blockquote,th,td{border-color:#363c48}
}
`

const text = (value: unknown): string => (typeof value === 'string' ? value : '')

/** Kết quả từ trang web (không tin) thành bài viết; null nếu không phải bài viết. */
export function articleOf(value: unknown): Article | null {
  if (typeof value !== 'object' || value === null) return null
  const raw = value as Record<string, unknown>
  const { content, length } = raw
  if (typeof content !== 'string' || !content) return null
  if (typeof length !== 'number' || !(length >= MIN_ARTICLE_LENGTH)) return null
  return {
    title: text(raw.title).trim(),
    byline: text(raw.byline).trim(),
    siteName: text(raw.siteName).trim(),
    content,
    lang: text(raw.lang),
    dir: text(raw.dir),
  }
}

/** Địa chỉ `data:` của trang đọc; null nếu quá lớn. */
export function readerUrl(article: Article, source: string, lang: 'vi' | 'en'): string | null {
  const pageLang = /^[a-z]{2,3}(-[a-z0-9]+)*$/i.test(article.lang) ? article.lang : lang
  const dir = article.dir === 'ltr' || article.dir === 'rtl' ? ` dir="${article.dir}"` : ''
  const title = escapeHtml(article.title)
  const meta = [article.byline, article.siteName].filter(Boolean).join(' · ')
  const label = lang === 'vi' ? 'Mở trang gốc' : 'Open original page'
  const link = /^https?:\/\//i.test(source)
    ? `<p><a href="${escapeHtml(source)}">${label}</a></p>`
    : ''
  const html = `<!doctype html><html lang="${pageLang}"${dir}><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${CSP}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<style>${STYLE}</style></head><body><main>
<h1>${title}</h1>
${meta ? `<p class="meta">${escapeHtml(meta)}</p>` : ''}
<article>${article.content}</article>
${link}
</main></body></html>`
  const url = `data:text/html;charset=utf-8;base64,${Buffer.from(html, 'utf8').toString('base64')}`
  return url.length > MAX_READER_URL ? null : url
}
