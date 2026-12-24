// Trang hiện trong tab khi proxy của tài khoản không kết nối được. CHỈ CLAUDE sửa file này.
// Trang dữ liệu (data:) tĩnh, không script; nút "Thử lại" là link về đúng địa chỉ đã lỗi.

export const escapeHtml = (s: string): string =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  )

/** Đầu địa chỉ của trang lỗi proxy (để nhận ra và hiện lại địa chỉ gốc trên ô địa chỉ). */
export const PROXY_ERROR_PREFIX = 'data:text/html;charset=utf-8,'

const TEXT = {
  vi: {
    title: 'Proxy không kết nối được',
    body: (name: string) =>
      `Tài khoản này dùng proxy “${name}” nhưng proxy không trả lời hoặc từ chối đăng nhập. Tabby không tải trang bằng mạng thật để không lộ IP của máy.`,
    next: 'Kiểm tra proxy trong màn Quản lý proxy, rồi bấm Thử lại.',
    retry: 'Thử lại',
    url: 'Trang chưa tải:',
  },
  en: {
    title: 'Proxy connection failed',
    body: (name: string) =>
      `This account uses the proxy “${name}”, but the proxy did not answer or rejected the sign-in. Tabby did not load the page over your real network, so your IP address stays hidden.`,
    next: 'Check the proxy in Proxy manager, then click Try again.',
    retry: 'Try again',
    url: 'Page not loaded:',
  },
} as const

export interface ErrorPageText {
  lang: 'vi' | 'en'
  title: string
  /** Các đoạn chữ thuần (được escape ở đây). */
  paragraphs: string[]
  retry: string
  urlLabel: string
}

/** Khung chung của mọi trang lỗi trong tab (proxy, không tải được): không script, chỉ link về trang web. */
export function errorPage(url: string, text: ErrorPageText): string {
  const safeUrl = escapeHtml(/^https?:\/\//i.test(url) ? url : 'about:blank')
  const html = `<!doctype html><html lang="${text.lang}"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>${escapeHtml(text.title)}</title>
<style>
body{margin:0;font:14px/1.5 "Segoe UI",system-ui,sans-serif;color:#1f2328;background:#f6f7f8;display:grid;place-items:center;min-height:100vh;padding:16px;box-sizing:border-box}
main{box-sizing:border-box;max-width:520px;padding:32px;background:#fff;border:1px solid #d0d7de;border-radius:10px}
h1{font-size:18px;margin:0 0 8px}p{margin:0 0 12px;color:#57606a}
a{display:inline-block;padding:6px 16px;border-radius:999px;background:#1f4e9c;color:#fff;text-decoration:none}
.url{margin-top:20px;padding-top:12px;border-top:1px solid #eaeef2;font-size:13px}
code{word-break:break-all}
@media (prefers-color-scheme:dark){body{color:#eceef2;background:#14171c}main{background:#1d2129;border-color:#363c48}p{color:#a5adba}a{background:#eceef2;color:#12151a}.url{border-color:#363c48}}
</style></head><body><main>
<h1>${escapeHtml(text.title)}</h1>
${text.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('\n')}
<p><a href="${safeUrl}">${escapeHtml(text.retry)}</a></p>
<p class="url">${escapeHtml(text.urlLabel)} <code>${safeUrl}</code></p>
</main></body></html>`
  return PROXY_ERROR_PREFIX + encodeURIComponent(html)
}

/** Trang lỗi theo ngôn ngữ giao diện (rà soát giao diện đợt 3: trước đây luôn tiếng Việt). */
export function proxyErrorPage(url: string, proxyName: string, lang: 'vi' | 'en' = 'vi'): string {
  const t = TEXT[lang]
  return errorPage(url, {
    lang,
    title: t.title,
    paragraphs: [t.body(proxyName), t.next],
    retry: t.retry,
    urlLabel: t.url,
  })
}
