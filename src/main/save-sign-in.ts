// Trang sắp lưu đã đăng nhập chưa (ô 10 của flow, docs/design/luu-tai-khoan). CHỈ CLAUDE sửa file này.
// Chỉ nhìn tên, hạn cookie và chữ trên nút; không lưu, không ghi log giá trị cookie hay chữ của trang.
import type { WebContents } from 'electron'
import { belongsToSite } from '../shared/cookies'
import { isMuseUrl } from '../shared/muse'
import { typeSite } from '../shared/type-match'
import type { CookieRecord, SaveSignIn } from '../shared/types'
import { signInRule, signInState } from './sign-ins'

/** Nhìn trang: có ô mật khẩu, nút đăng nhập hay nút đăng xuất. */
export interface PageLook {
  password: boolean
  /** Chữ của các nút và liên kết đang hiện. */
  names: string[]
}

/** Cookie đăng nhập của các trang chưa có trong cảnh báo đăng xuất. Thiếu cookie thì còn nhìn trang. */
const SESSION_COOKIES: Record<string, RegExp> = {
  'gemini.google.com': /^(SID|__Secure-[13]PSID)$/,
  'chatgpt.com': /^__Secure-next-auth\.session-token(\.\d+)?$/,
  'claude.ai': /^sessionKey$/,
}

const SIGN_OUT = /^(log ?out|sign ?out|đăng xuất)$/i
const SIGN_IN =
  /^(log ?in|sign ?in|log in or sign up|create (an )?account|đăng nhập|tạo tài khoản)( (with|bằng|qua) .{1,30})?$/i
const SIGN_IN_PATH = /\/(login|signin|sign-in|log-in)(\/|$)/i

export function readLook(url: string, look: PageLook): 'in' | 'maybeOut' | 'unknown' {
  const names = look.names.map((name) => name.trim())
  if (names.some((name) => SIGN_OUT.test(name))) return 'in'
  let path = ''
  try {
    path = new URL(url).pathname
  } catch {
    // Không đọc được địa chỉ: chỉ nhìn trang.
  }
  if (look.password || SIGN_IN_PATH.test(path) || names.some((name) => SIGN_IN.test(name)))
    return 'maybeOut'
  return 'unknown'
}

/**
 * `homeUrl`: trang chủ của loại sẽ lưu. Facebook, Gmail, YouTube: cookie quyết định. Muse, Gemini,
 * ChatGPT, Claude: có cookie là đã đăng nhập, không thì nhìn trang. Trang khác: chỉ dám nói "có vẻ".
 */
export async function saveSignIn(
  homeUrl: string,
  cookies: readonly CookieRecord[],
  now: number,
  look: () => Promise<'in' | 'maybeOut' | 'unknown'>,
): Promise<SaveSignIn> {
  const site = typeSite({ homeUrl })
  const own = cookies.filter((c) => site !== null && belongsToSite(c.domain, site))
  const rule = signInRule(homeUrl)
  if (rule) return signInState(rule, own, now).signedIn ? 'in' : 'out'
  const host = new URL(homeUrl).hostname.toLowerCase().replace(/^www\./, '')
  const session = SESSION_COOKIES[host]
  const live = (c: CookieRecord): boolean =>
    c.value !== '' && (c.expirationDate === undefined || c.expirationDate * 1000 > now)
  if (session && own.some((c) => session.test(c.name) && live(c))) return 'in'
  const seen = await look()
  return seen === 'maybeOut' && (session !== undefined || isMuseUrl(homeUrl)) ? 'out' : seen
}

/** Isolated world của việc nhìn trang: trang không sửa được hàm ta dùng. */
const LOOK_WORLD = 1002
const LOOK_SCRIPT = `(() => {
  const shown = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 &&
    getComputedStyle(e).visibility !== 'hidden' }
  const names = []
  for (const e of document.querySelectorAll('button,a,[role=button],[role=menuitem],input[type=submit]')) {
    if (names.length >= 300) break
    const name = (e.getAttribute('aria-label') || e.value || e.innerText || '').trim().slice(0, 80)
    if (name && shown(e)) names.push(name)
  }
  return { password: [...document.querySelectorAll('input[type=password]')].some(shown), names }
})()`
const LOOK_TIMEOUT_MS = 3000

/** Trang không trả lời (đang ngủ, treo) thì coi như không có dấu hiệu gì. */
export async function lookAtPage(wc: WebContents): Promise<'in' | 'maybeOut' | 'unknown'> {
  let timer: NodeJS.Timeout | undefined
  try {
    const look: unknown = await Promise.race([
      wc.executeJavaScriptInIsolatedWorld(LOOK_WORLD, [{ code: LOOK_SCRIPT }]),
      new Promise((resolve) => {
        timer = setTimeout(() => resolve(null), LOOK_TIMEOUT_MS)
      }),
    ])
    if (typeof look !== 'object' || look === null) return 'unknown'
    const { password, names } = look as Partial<Record<keyof PageLook, unknown>>
    return readLook(wc.getURL(), {
      password: password === true,
      names: Array.isArray(names) ? names.filter((n) => typeof n === 'string') : [],
    })
  } catch {
    return 'unknown'
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Tên miền đã thử trên trang thật: chỉ chép cookie sang phiên mới là vẫn đăng nhập. Trang khác thì
 * app cảnh báo trước khi chuyển (ô 17). Chưa thử trang nào nên còn trống (docs/to-do.md).
 */
const COOKIE_ONLY_SITES: readonly string[] = []

export function cookiesSuffice(homeUrl: string): boolean {
  const site = typeSite({ homeUrl })
  return site !== null && COOKIE_ONLY_SITES.includes(site)
}
