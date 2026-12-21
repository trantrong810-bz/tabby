// Đăng nhập Google trong tab. Google chặn đăng nhập ở trình duyệt nhúng ("This browser or app may
// not be secure"). U1 (0.31.1, xưng Google Chrome qua Sec-CH-UA) không qua được, nên theo quyết
// định 2026-12-21 (U2): riêng trang đăng nhập Google, Tabby xưng là **Firefox**: header User-Agent,
// bỏ các header Sec-CH-UA*, navigator.userAgent/platform và bỏ navigator.userAgentData (Firefox
// không có). Rời trang thì gỡ. Đây là ngoại lệ duy nhất của "không giả dấu vân tay" (CLAUDE.md).
// CHỈ CLAUDE sửa file này.
import { acquireDebugger, releaseDebugger, type DebuggerLike } from './debugger-lease'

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

// Firefox ra bản mới mỗi 4 tuần; bản 146 ra ngày 2025-12-09. Tính bản theo ngày để không cũ dần,
// lùi một bản cho chắc (người dùng thật thường chậm một bản).
const FIREFOX_BASE = { version: 146, date: Date.UTC(2025, 11, 9) }
const FIREFOX_CYCLE_MS = 28 * 24 * 60 * 60 * 1000

export function firefoxVersion(now: number = Date.now()): number {
  const cycles = Math.floor((now - FIREFOX_BASE.date) / FIREFOX_CYCLE_MS)
  return Math.max(FIREFOX_BASE.version, FIREFOX_BASE.version + cycles - 1)
}

const FIREFOX_OS: Record<string, { ua: string; platform: string }> = {
  win32: { ua: 'Windows NT 10.0; Win64; x64', platform: 'Win32' },
  darwin: { ua: 'Macintosh; Intel Mac OS X 10.15', platform: 'MacIntel' },
  linux: { ua: 'X11; Linux x86_64', platform: 'Linux x86_64' },
}

/** User agent và navigator.platform của Firefox trên hệ điều hành đang chạy. */
export function firefoxIdentity(
  osPlatform: string,
  now?: number,
): { userAgent: string; platform: string } {
  const os = FIREFOX_OS[osPlatform] ?? FIREFOX_OS.win32!
  const v = `${firefoxVersion(now)}.0`
  return {
    userAgent: `Mozilla/5.0 (${os.ua}; rv:${v}) Gecko/20100101 Firefox/${v}`,
    platform: os.platform,
  }
}

/**
 * Sửa header gửi tới trang đăng nhập Google (session.webRequest.onBeforeSendHeaders): User-Agent
 * thành Firefox và bỏ mọi header Sec-CH-UA* (Firefox không gửi). Header khác giữ nguyên.
 */
export function rewriteSignInHeaders(
  headers: Record<string, string>,
  userAgent: string,
): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [name, value] of Object.entries(headers)) {
    const lower = name.toLowerCase()
    if (lower.startsWith('sec-ch-ua') || lower === 'user-agent') continue
    out[name] = value
  }
  out['User-Agent'] = userAgent
  return out
}

/** Chạy trước mọi script của trang: bỏ navigator.userAgentData như Firefox. */
export const HIDE_UA_DATA_SCRIPT =
  'try{delete Navigator.prototype.userAgentData}catch(e){}' +
  "try{Object.defineProperty(navigator,'userAgentData',{get:()=>undefined,configurable:true})}catch(e){}"

/** Phần webContents mà guardGoogleSignIn dùng (để test được bằng đối tượng giả). */
export interface SignInTarget {
  debugger: DebuggerLike
  isDestroyed(): boolean
  getURL(): string
  reload(): void
  on(
    event: 'did-start-navigation',
    listener: (details: { url: string; isMainFrame: boolean }) => void,
  ): unknown
}

export interface SignInGuardOptions {
  osPlatform: string
  log?: (message: string, error: unknown) => void
}

/**
 * Theo dõi điều hướng của trang: vào trang đăng nhập Google thì xưng Firefox trong trang (CDP:
 * Emulation.setUserAgentOverride không kèm userAgentMetadata, script bỏ navigator.userAgentData),
 * rời đi thì gỡ. Header gửi đi do `rewriteSignInHeaders` lo. Popup mở thẳng vào trang đăng nhập
 * (đã bắt đầu tải trước khi gắn) thì gắn rồi tải lại. Lỗi chỉ ghi log: tệ nhất là Google vẫn chặn.
 */
export function guardGoogleSignIn(wc: SignInTarget, options: SignInGuardOptions): void {
  const log = options.log ?? (() => undefined)
  const identity = firefoxIdentity(options.osPlatform)
  let applied = false
  let scriptId: string | null = null
  const dbg = wc.debugger

  const apply = (): boolean => {
    try {
      acquireDebugger(dbg)
    } catch (error) {
      log('google sign-in override failed', error)
      return false
    }
    applied = true
    dbg
      .sendCommand('Emulation.setUserAgentOverride', {
        userAgent: identity.userAgent,
        platform: identity.platform,
      })
      .catch((error: unknown) => log('google sign-in override failed', error))
    dbg
      .sendCommand('Page.addScriptToEvaluateOnNewDocument', { source: HIDE_UA_DATA_SCRIPT })
      .then((result: unknown) => {
        const id = (result as { identifier?: unknown } | undefined)?.identifier
        if (typeof id === 'string') scriptId = id
      })
      .catch((error: unknown) => log('google sign-in override failed', error))
    return true
  }

  const remove = (): void => {
    applied = false
    try {
      // Debugger có thể còn được phần khác giữ (AI thao tác trên trang): gỡ giả lập trước khi trả.
      if (dbg.isAttached()) {
        const ignore = (): void => undefined
        dbg.sendCommand('Emulation.setUserAgentOverride', { userAgent: '' }).catch(ignore)
        if (scriptId !== null) {
          dbg
            .sendCommand('Page.removeScriptToEvaluateOnNewDocument', { identifier: scriptId })
            .catch(ignore)
        }
      }
      scriptId = null
      releaseDebugger(dbg)
    } catch (error) {
      log('google sign-in override removal failed', error)
    }
  }

  wc.on('did-start-navigation', (details) => {
    if (!details.isMainFrame || wc.isDestroyed()) return
    const signIn = isGoogleSignInUrl(details.url)
    if (signIn && !applied) apply()
    else if (!signIn && applied) remove()
  })

  if (!wc.isDestroyed() && isGoogleSignInUrl(wc.getURL()) && apply()) {
    try {
      wc.reload()
    } catch (error) {
      log('google sign-in reload failed', error)
    }
  }
}
