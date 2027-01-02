// Cookie để tải video cần đăng nhập (docs/plans/tai-video-dot-2.md): mỗi trang một bộ, mã hóa bằng kho. Giao
// diện và AI chỉ thấy số cookie. CHỈ CLAUDE sửa: cookie là phiên đăng nhập.
import type { DatabaseSync } from 'node:sqlite'
import {
  belongsToSite,
  parseCookieImport,
  toNetscape,
  validateCookieRecord,
} from '../shared/cookies'
import type { CookieRecord } from '../shared/types'
import { ValidationError } from '../shared/validation'
import {
  videoSiteOf,
  type SavedVideoCookies,
  type VideoCookiesResult,
  type VideoCookiesState,
} from '../shared/videos'
import type { Vault } from './vault'

/** Gắn bản mã với đúng trang. */
const aad = (site: string): string => `video-cookies:${site}`

/** Dòng `Cookie: a=1; b=2` không ghi tên miền: coi như của cả trang. */
function parseHeader(text: string, site: string): CookieRecord[] {
  const domain = /^[\d.]+$/.test(site) ? site : `.${site}`
  return text
    .replace(/^cookie:/i, '')
    .split(';')
    .map((part) => part.trim())
    .filter((part) => part !== '')
    .map((part) => {
      const at = part.indexOf('=')
      if (at < 1) throw new ValidationError('text', 'is not a Cookie line')
      const value = part.slice(at + 1)
      return validateCookieRecord({ name: part.slice(0, at), value, domain, secure: true })
    })
}

/** JSON, cookies.txt hoặc dòng `Cookie:`. Ném ValidationError. */
export function parseVideoCookies(text: string, site: string): CookieRecord[] {
  const body = text.trim()
  const header = !/^[[{#]/.test(body) && !/[\t\n]/.test(body) && body.includes('=')
  return header ? parseHeader(body, site) : parseCookieImport(body)
}

export class VideoCookies {
  constructor(
    private readonly db: DatabaseSync,
    private readonly vault: Pick<Vault, 'encrypt' | 'decrypt'>,
  ) {}

  get(site: string): SavedVideoCookies | null {
    const row = this.db
      .prepare('SELECT count, saved_at, ai FROM video_cookies WHERE site = ?')
      .get(site)
    if (!row) return null
    return { count: Number(row.count), savedAt: String(row.saved_at), ai: row.ai === 1 }
  }

  /** Chỉ giữ cookie của trang; trả false nếu không có cái nào. Cookie mới thì AI phải xin phép lại. */
  save(site: string, records: CookieRecord[]): boolean {
    const own = records.filter((r) => belongsToSite(r.domain, site))
    if (site === '' || own.length === 0) return false
    const blob = this.vault.encrypt(toNetscape(own), aad(site))
    this.db
      .prepare(
        `INSERT OR REPLACE INTO video_cookies (site, cookies_enc, count, saved_at, ai)
          VALUES (?, ?, ?, ?, 0)`,
      )
      .run(site, blob, own.length, new Date().toISOString())
    return true
  }

  setAi(site: string, allowed: boolean): void {
    this.db.prepare('UPDATE video_cookies SET ai = ? WHERE site = ?').run(allowed ? 1 : 0, site)
  }

  remove(site: string): void {
    this.db.prepare('DELETE FROM video_cookies WHERE site = ?').run(site)
  }

  /** Nội dung cookies.txt cho yt-dlp; null nếu chưa lưu, hoặc kho đang khóa. */
  read(site: string): string | null {
    const row = this.db.prepare('SELECT cookies_enc FROM video_cookies WHERE site = ?').get(site)
    if (!row) return null
    try {
      return this.vault.decrypt(String(row.cookies_enc), aad(site))
    } catch {
      return null
    }
  }
}

export interface VideoCookiesControllerDeps {
  store: VideoCookies
  /** Tài khoản và trang chủ của loại. */
  accounts(): { id: number; name: string; homeUrl: string }[]
  /** Mọi cookie trong phiên của tài khoản. */
  accountCookies(id: number): Promise<CookieRecord[]>
  /** Hộp chọn file; null nếu hủy. */
  pickFile(): Promise<string | null>
}

export interface VideoCookiesController {
  state(url: string): VideoCookiesState
  saveText(url: string, text: string): VideoCookiesResult
  saveFile(url: string): Promise<VideoCookiesResult | null>
  saveAccount(url: string, accountId: number): Promise<VideoCookiesResult>
  setAi(url: string, allowed: boolean): VideoCookiesState
  remove(url: string): VideoCookiesState
}

/** Đăng nhập Google (Gmail) là đăng nhập YouTube. */
const SIGN_IN_SITES: Readonly<Record<string, string>> = { 'google.com': 'youtube.com' }

export function createVideoCookiesController(
  deps: VideoCookiesControllerDeps,
): VideoCookiesController {
  const { store } = deps
  const accountsOf = (site: string): { id: number; name: string }[] =>
    deps
      .accounts()
      .filter(({ homeUrl }) => {
        const home = videoSiteOf(homeUrl)
        return home === site || SIGN_IN_SITES[home] === site
      })
      .map(({ id, name }) => ({ id, name }))
  const state = (url: string): VideoCookiesState => {
    const site = videoSiteOf(url)
    return { site, saved: store.get(site), accounts: accountsOf(site) }
  }
  const save = (url: string, records: CookieRecord[]): VideoCookiesResult =>
    store.save(videoSiteOf(url), records)
      ? { ok: true, state: state(url) }
      : { ok: false, reason: 'noneForSite' }
  const saveText = (url: string, text: string): VideoCookiesResult => {
    let records: CookieRecord[]
    try {
      records = parseVideoCookies(text, videoSiteOf(url))
    } catch (error) {
      if (error instanceof ValidationError) return { ok: false, reason: 'invalid' }
      throw error
    }
    return save(url, records)
  }
  return {
    state,
    saveText,
    saveFile: async (url) => {
      const text = await deps.pickFile()
      return text === null ? null : saveText(url, text)
    },
    saveAccount: async (url, accountId) => {
      // Chỉ tài khoản đã đưa ra cho trang này.
      if (!accountsOf(videoSiteOf(url)).some((a) => a.id === accountId))
        throw new ValidationError('accountId', 'is not an account of this site')
      return save(url, await deps.accountCookies(accountId))
    },
    setAi: (url, allowed) => {
      store.setAi(videoSiteOf(url), allowed)
      return state(url)
    },
    remove: (url) => {
      store.remove(videoSiteOf(url))
      return state(url)
    },
  }
}
