// Icon loại tài khoản (ui-dot-3). CHỈ CLAUDE sửa: tải từ mạng và giải mã ảnh.
// - Favicon tự động: đọc trang chủ (phiên riêng không cookie) tìm <link rel="icon">, rồi /favicon.ico;
//   hoặc lấy URL favicon trang báo khi tab mở (page-favicon-updated).
// - Chỉ tải http(s) tới địa chỉ công khai (không localhost, mạng nội bộ), giới hạn cỡ ở phía tải.
// - Ảnh luôn được giải mã lại thành PNG 64×64 (không bao giờ giữ SVG hay file gốc).

export interface FetchedPage {
  text: string
  /** Địa chỉ cuối cùng sau chuyển hướng. */
  url: string
}

export interface IconFetchDeps {
  /**
   * HTML trang (đã giới hạn cỡ và thời gian); null nếu không đọc được. Trả kèm `url` cuối cùng
   * (sau chuyển hướng) để tìm icon đúng chỗ; chuỗi trơn = không bị chuyển hướng.
   */
  fetchText(url: string): Promise<string | FetchedPage | null>
  /** Nội dung file ảnh (đã giới hạn cỡ và thời gian); null nếu không tải được. */
  fetchBytes(url: string): Promise<Uint8Array | null>
  /** Giải mã ảnh và thu về PNG 64×64 data URL; null nếu không phải ảnh dùng được. */
  toPngDataUrl(bytes: Uint8Array): Promise<string | null> | string | null
}

/** Cỡ tối đa của ảnh icon (tải về hoặc người dùng chọn). */
export const MAX_ICON_BYTES = 512 * 1024
/** Cỡ tối đa của HTML trang chủ khi tìm favicon. */
export const MAX_HTML_BYTES = 1024 * 1024

function isPrivateIPv4(host: string): boolean {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host)
  if (!m) return false
  const [a, b] = [Number(m[1]), Number(m[2])]
  return (
    a === 0 ||
    a === 10 ||
    a === 127 ||
    (a === 169 && b === 254) ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127)
  )
}

/** http(s) tới máy công khai: không localhost, .local, IP nội bộ/loopback/link-local, IPv6 trơn. */
export function isPublicWebUrl(raw: string): boolean {
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return false
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return false
  if (url.username || url.password) return false
  const host = url.hostname.toLowerCase()
  if (host === '' || host === 'localhost' || host.endsWith('.localhost')) return false
  if (host.endsWith('.local') || host.endsWith('.internal')) return false
  if (host.startsWith('[') || host.includes(':')) return false
  return !isPrivateIPv4(host)
}

function attr(tag: string, name: string): string | null {
  const m = new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag)
  if (!m) return null
  return m[2] ?? m[3] ?? m[4] ?? null
}

/** URL icon khai báo trong trang (theo thứ tự), rồi `/favicon.ico`; chỉ địa chỉ công khai, không trùng. */
export function iconCandidates(html: string, pageUrl: string): string[] {
  const out: string[] = []
  const add = (u: string) => {
    if (isPublicWebUrl(u) && !out.includes(u)) out.push(u)
  }
  for (const tag of html.match(/<link\b(?:"[^"]*"|'[^']*'|[^'">])*>/gi) ?? []) {
    const rel = attr(tag, 'rel')?.toLowerCase().split(/\s+/) ?? []
    if (!rel.includes('icon') && !rel.includes('apple-touch-icon')) continue
    const href = attr(tag, 'href')
    if (!href) continue
    try {
      add(new URL(href, pageUrl).toString())
    } catch {
      // href hỏng: bỏ qua
    }
  }
  try {
    add(new URL('/favicon.ico', pageUrl).toString())
  } catch {
    // pageUrl hỏng
  }
  return out
}

function hostOf(raw: string): string {
  try {
    return new URL(raw).hostname.toLowerCase()
  } catch {
    return ''
  }
}

async function firstImage(urls: string[], deps: IconFetchDeps): Promise<string | null> {
  for (const url of urls) {
    try {
      const bytes = await deps.fetchBytes(url)
      if (!bytes || bytes.length === 0) continue
      const png = await deps.toPngDataUrl(bytes)
      if (png) return png
    } catch {
      // thử URL kế
    }
  }
  return null
}

/** Favicon của trang chủ một loại tài khoản; null nếu không lấy được. Không bao giờ ném lỗi. */
export async function faviconFor(homeUrl: string, deps: IconFetchDeps): Promise<string | null> {
  if (!isPublicWebUrl(homeUrl)) return null
  let html = ''
  let finalUrl = homeUrl
  try {
    const page = await deps.fetchText(homeUrl)
    if (typeof page === 'string') html = page
    else if (page) {
      html = page.text
      finalUrl = page.url
    }
  } catch {
    html = ''
  }
  const candidates = iconCandidates(html, finalUrl)
  // Trang chủ chuyển sang máy khác (vd mail.google.com khi chưa đăng nhập sang trang giới thiệu
  // của Google Workspace, icon chữ G): icon của trang đó không phải của trang anh muốn, nên thử
  // /favicon.ico của chính máy trang chủ trước (Gmail có favicon Gmail ở đó).
  if (hostOf(finalUrl) !== hostOf(homeUrl)) {
    try {
      const own = new URL('/favicon.ico', homeUrl).toString()
      return firstImage([own, ...candidates.filter((u) => u !== own)], deps)
    } catch {
      // homeUrl hỏng: đã kiểm ở trên
    }
  }
  return firstImage(candidates, deps)
}

/** Favicon từ URL mà trang trong tab báo (page-favicon-updated); null nếu không dùng được. */
export async function faviconFromPage(urls: string[], deps: IconFetchDeps): Promise<string | null> {
  return firstImage(
    urls.filter((u) => isPublicWebUrl(u)),
    deps,
  )
}
