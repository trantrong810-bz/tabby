// Trang hiện trong tab khi proxy của tài khoản không kết nối được. CHỈ CLAUDE sửa file này.
// Trang dữ liệu (data:) tĩnh, không script; nút "Thử lại" là link về đúng địa chỉ đã lỗi.

const escapeHtml = (s: string): string =>
  s.replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!,
  )

/** Đầu địa chỉ của trang lỗi proxy (để nhận ra và hiện lại địa chỉ gốc trên ô địa chỉ). */
export const PROXY_ERROR_PREFIX = 'data:text/html;charset=utf-8,'

export function proxyErrorPage(url: string, proxyName: string): string {
  const safeUrl = /^https?:\/\//i.test(url) ? url : 'about:blank'
  const html = `<!doctype html><html lang="vi"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>Proxy không kết nối được</title>
<style>
body{margin:0;font:14px/1.5 "Segoe UI",system-ui,sans-serif;color:#1f2328;background:#f6f7f8;display:grid;place-items:center;min-height:100vh}
main{max-width:520px;padding:32px;background:#fff;border:1px solid #d0d7de;border-radius:10px}
h1{font-size:18px;margin:0 0 8px}p{margin:0 0 12px;color:#57606a}
a{display:inline-block;padding:6px 14px;border-radius:6px;background:#1f6f68;color:#fff;text-decoration:none}
.en{margin-top:20px;padding-top:12px;border-top:1px solid #eaeef2;font-size:13px}
code{word-break:break-all}
</style></head><body><main>
<h1>Proxy không kết nối được</h1>
<p>Tài khoản này dùng proxy “${escapeHtml(proxyName)}” nhưng proxy không trả lời hoặc từ chối đăng nhập. Tabby không tải trang bằng mạng thật để không lộ IP của máy.</p>
<p>Kiểm tra proxy trong màn Quản lý proxy, rồi bấm Thử lại.</p>
<p><a href="${escapeHtml(safeUrl)}">Thử lại</a></p>
<p class="en">Proxy connection failed. Tabby did not load <code>${escapeHtml(safeUrl)}</code> over your real network.</p>
</main></body></html>`
  return PROXY_ERROR_PREFIX + encodeURIComponent(html)
}
