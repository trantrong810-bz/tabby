// Đăng nhập Google trong tab (quyết định 2026-12-21, U1). Google chặn đăng nhập ở trình duyệt nhúng
// ("This browser or app may not be secure") vì Electron không xưng là "Google Chrome". Riêng trang
// đăng nhập Google, Tabby xưng là Google Chrome cùng phiên bản lõi: header Sec-CH-UA và
// navigator.userAgentData. Đây là ngoại lệ duy nhất của "không giả dấu vân tay" (CLAUDE.md).
// CHỈ CLAUDE sửa file này.
import type { WebContents } from 'electron'

/** Trang đăng nhập Google. */
export const GOOGLE_SIGNIN_HOSTS: ReadonlySet<string> = new Set(['accounts.google.com'])

export function isGoogleSignInUrl(url: string): boolean {
  try {
    const parsed = new URL(url)
    return parsed.protocol === 'https:' && GOOGLE_SIGNIN_HOSTS.has(parsed.hostname.toLowerCase())
  } catch {
    return false
  }
}

export interface Brand {
  brand: string
  version: string
}

const GREASE: Brand = { brand: 'Not_A Brand', version: '24' }

/** Danh sách nhãn như Chrome thật: bản rút gọn (số chính) và bản đầy đủ. */
export function chromeBrands(chromeVersion: string): { brands: Brand[]; fullVersionList: Brand[] } {
  const major = chromeVersion.split('.')[0] ?? chromeVersion
  return {
    brands: [
      { brand: 'Google Chrome', version: major },
      { brand: 'Chromium', version: major },
      GREASE,
    ],
    fullVersionList: [
      { brand: 'Google Chrome', version: chromeVersion },
      { brand: 'Chromium', version: chromeVersion },
      { brand: GREASE.brand, version: '24.0.0.0' },
    ],
  }
}

/** Giá trị header kiểu Sec-CH-UA: `"Google Chrome";v="142", "Chromium";v="142", ...`. */
export function formatBrands(brands: Brand[]): string {
  return brands.map((b) => `"${b.brand}";v="${b.version}"`).join(', ')
}

const PLATFORMS: Record<string, { platform: string; platformVersion: string }> = {
  win32: { platform: 'Windows', platformVersion: '15.0.0' },
  darwin: { platform: 'macOS', platformVersion: '14.0.0' },
  linux: { platform: 'Linux', platformVersion: '' },
}

/** userAgentMetadata cho Emulation.setUserAgentOverride (CDP). */
export function chromeUserAgentMetadata(chromeVersion: string, osPlatform: string) {
  const { brands, fullVersionList } = chromeBrands(chromeVersion)
  const os = PLATFORMS[osPlatform] ?? PLATFORMS.win32!
  return {
    brands,
    fullVersionList,
    fullVersion: chromeVersion,
    platform: os.platform,
    platformVersion: os.platformVersion,
    architecture: 'x86',
    model: '',
    mobile: false,
    bitness: '64',
    wow64: false,
  }
}

/**
 * Sửa header gửi tới trang đăng nhập Google (session.webRequest.onBeforeSendHeaders): thay
 * Sec-CH-UA (và bản đầy đủ nếu trang đã xin) bằng nhãn Google Chrome. Header khác giữ nguyên.
 */
export function rewriteSignInHeaders(
  headers: Record<string, string>,
  chromeVersion: string,
): Record<string, string> {
  const { brands, fullVersionList } = chromeBrands(chromeVersion)
  const out: Record<string, string> = {}
  let hasUa = false
  for (const [name, value] of Object.entries(headers)) {
    const lower = name.toLowerCase()
    if (lower === 'sec-ch-ua') {
      out[name] = formatBrands(brands)
      hasUa = true
    } else if (lower === 'sec-ch-ua-full-version-list') {
      out[name] = formatBrands(fullVersionList)
    } else {
      out[name] = value
    }
  }
  if (!hasUa) out['sec-ch-ua'] = formatBrands(brands)
  return out
}

type DebuggerLike = Pick<
  WebContents['debugger'],
  'isAttached' | 'attach' | 'detach' | 'sendCommand'
>

/** Phần webContents mà guardGoogleSignIn dùng (để test được bằng đối tượng giả). */
export interface SignInTarget {
  debugger: DebuggerLike
  isDestroyed(): boolean
  getUserAgent(): string
  on(
    event: 'did-start-navigation',
    listener: (details: { url: string; isMainFrame: boolean }) => void,
  ): unknown
}

export interface SignInGuardOptions {
  chromeVersion: string
  osPlatform: string
  log?: (message: string, error: unknown) => void
}

/**
 * Theo dõi điều hướng của trang: vào trang đăng nhập Google thì bật nhãn Google Chrome cho cả
 * navigator.userAgentData (CDP Emulation.setUserAgentOverride), rời đi thì gỡ (detach debugger xóa
 * mọi giả lập). Lỗi chỉ ghi log: tệ nhất là Google vẫn chặn như trước.
 */
export function guardGoogleSignIn(wc: SignInTarget, options: SignInGuardOptions): void {
  const log = options.log ?? (() => undefined)
  let applied = false
  wc.on('did-start-navigation', (details) => {
    if (!details.isMainFrame || wc.isDestroyed()) return
    const signIn = isGoogleSignInUrl(details.url)
    const dbg = wc.debugger
    if (signIn && !applied) {
      try {
        if (!dbg.isAttached()) dbg.attach('1.3')
        applied = true
        dbg
          .sendCommand('Emulation.setUserAgentOverride', {
            userAgent: wc.getUserAgent(),
            userAgentMetadata: chromeUserAgentMetadata(options.chromeVersion, options.osPlatform),
          })
          .catch((error: unknown) => log('google sign-in override failed', error))
      } catch (error) {
        log('google sign-in override failed', error)
      }
    } else if (!signIn && applied) {
      applied = false
      try {
        if (dbg.isAttached()) dbg.detach()
      } catch (error) {
        log('google sign-in override removal failed', error)
      }
    }
  })
}
