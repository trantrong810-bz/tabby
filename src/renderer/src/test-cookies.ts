import type { CookieItem } from './cookie-source'

/** Cookie mẫu cho test. */
export function cookieItem(id: number, patch: Partial<CookieItem> = {}): CookieItem {
  return {
    id,
    name: `c${id}`,
    value: `v${id}`,
    domain: '.facebook.com',
    hostOnly: false,
    path: '/',
    secure: true,
    httpOnly: false,
    sameSite: 'unspecified',
    session: true,
    ...patch,
  }
}
