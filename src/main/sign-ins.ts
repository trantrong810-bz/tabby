// Biết tài khoản Facebook, Gmail, YouTube bị đăng xuất, theo cookie đăng nhập. CHỈ CLAUDE sửa file này.
// Chỉ nhìn tên và hạn của cookie; không lưu, không ghi log giá trị. Không mở phiên của tài khoản đang
// đóng (mỗi phiên tốn RAM): tài khoản đóng thì so hạn đã lưu ở lần xem cuối.
import type { DatabaseSync } from 'node:sqlite'
import type { Cookie } from 'electron'

/** Mất cookie đăng nhập thì chờ chừng này rồi xem lại: lúc đăng nhập, trang xóa cookie rồi đặt lại. */
export const SIGN_OUT_CONFIRM_MS = 15_000

export interface SignInRule {
  site: 'facebook' | 'google' | 'youtube'
  /** Trang mà cookie đăng nhập phải được gửi tới. */
  url: string
  /** Mỗi nhóm phải còn ít nhất một cookie. */
  needs: readonly (readonly string[])[]
}

const GOOGLE_SESSION = ['SID', '__Secure-1PSID', '__Secure-3PSID'] as const

/** Cách nhận biết theo trang chủ của loại; null = loại này không theo dõi. */
export function signInRule(homeUrl: string): SignInRule | null {
  let host: string
  try {
    host = new URL(homeUrl).hostname.toLowerCase()
  } catch {
    return null
  }
  const under = (domain: string): boolean => host === domain || host.endsWith(`.${domain}`)
  if (under('facebook.com'))
    return { site: 'facebook', url: 'https://www.facebook.com/', needs: [['c_user'], ['xs']] }
  if (host === 'mail.google.com' || under('gmail.com'))
    return { site: 'google', url: 'https://mail.google.com/', needs: [GOOGLE_SESSION] }
  if (under('youtube.com'))
    return { site: 'youtube', url: 'https://www.youtube.com/', needs: [GOOGLE_SESSION] }
  return null
}

type SeenCookie = Pick<Cookie, 'name' | 'value' | 'expirationDate'>

/**
 * Đang đăng nhập không, và tới khi nào (ms). `until` null = cookie chỉ sống tới khi tắt app, không
 * biết trước hạn.
 */
export function signInState(
  rule: SignInRule,
  cookies: readonly SeenCookie[],
  now: number,
): { signedIn: false } | { signedIn: true; until: number | null } {
  let until = Infinity
  let session = false
  for (const names of rule.needs) {
    const live = cookies.filter(
      (c) =>
        names.includes(c.name) &&
        c.value !== '' &&
        (c.expirationDate === undefined || c.expirationDate * 1000 > now),
    )
    if (live.length === 0) return { signedIn: false }
    if (live.every((c) => c.expirationDate === undefined)) session = true
    else until = Math.min(until, Math.max(...live.map((c) => (c.expirationDate ?? 0) * 1000)))
  }
  return { signedIn: true, until: session ? null : until }
}

export interface SignInsDeps {
  db: DatabaseSync
  /** Tài khoản chưa xóa. `open`: đang có trình duyệt chạy bằng đúng phiên của nó. */
  accounts(): { id: number; uid: string; homeUrl: string; open: boolean }[]
  /** Cookie gửi tới `url` trong phiên của tài khoản. */
  cookies(uid: string, url: string): Promise<readonly SeenCookie[]>
  /** App đang khóa: không xem, không báo. */
  locked(): boolean
  signedIn(accountId: number): void
  signedOut(accountId: number): void
  now?(): number
}

type Tracked = { id: number; uid: string; open: boolean; rule: SignInRule }

export class SignIns {
  private readonly timers = new Map<number, NodeJS.Timeout>()

  constructor(private readonly deps: SignInsDeps) {}

  /** Tài khoản từng thấy đang đăng nhập đúng trang của loại hiện tại: chỉ chúng mới có thể bị báo. */
  known(): Set<number> {
    const sites = new Map(
      this.deps.db
        .prepare('SELECT account_id, site FROM sign_ins')
        .all()
        .map((r) => [Number(r.account_id), String(r.site)]),
    )
    return new Set(
      this.tracked()
        .filter((a) => sites.get(a.id) === a.rule.site)
        .map((a) => a.id),
    )
  }

  /** Cookie của tài khoản vừa đổi. */
  async changed(accountId: number): Promise<void> {
    if ((await this.look(accountId)) !== 'out' || this.timers.has(accountId)) return
    const timer = setTimeout(() => {
      this.timers.delete(accountId)
      void this.look(accountId).then((state) => {
        if (state === 'out') this.deps.signedOut(accountId)
      })
    }, SIGN_OUT_CONFIRM_MS)
    this.timers.set(accountId, timer)
  }

  /** Gọi mỗi phút: xem tài khoản đang mở, so hạn đã lưu của tài khoản đang đóng. */
  tick(): void {
    if (this.deps.locked()) return
    const known = this.known()
    const now = new Date(this.now()).toISOString()
    const expired = new Set(
      this.deps.db
        .prepare('SELECT account_id FROM sign_ins WHERE expires_at IS NOT NULL AND expires_at <= ?')
        .all(now)
        .map((r) => Number(r.account_id)),
    )
    for (const account of this.tracked()) {
      if (account.open) void this.changed(account.id)
      else if (known.has(account.id) && expired.has(account.id)) this.deps.signedOut(account.id)
    }
  }

  stop(): void {
    for (const timer of this.timers.values()) clearTimeout(timer)
    this.timers.clear()
  }

  private now(): number {
    return (this.deps.now ?? Date.now)()
  }

  private tracked(): Tracked[] {
    return this.deps.accounts().flatMap(({ homeUrl, ...account }) => {
      const rule = signInRule(homeUrl)
      return rule ? [{ ...account, rule }] : []
    })
  }

  /** 'out' = từng đăng nhập mà nay cookie không còn; null = không theo dõi, chưa từng đăng nhập, lỗi. */
  private async look(accountId: number): Promise<'in' | 'out' | null> {
    if (this.deps.locked()) return null
    const account = this.tracked().find((a) => a.id === accountId)
    if (!account) return null
    let state: ReturnType<typeof signInState>
    try {
      state = signInState(
        account.rule,
        await this.deps.cookies(account.uid, account.rule.url),
        this.now(),
      )
    } catch {
      return null
    }
    // Trong lúc đọc cookie, tài khoản có thể đã bị xóa hoặc app vừa khóa.
    if (this.deps.locked() || !this.tracked().some((a) => a.id === accountId)) return null
    if (!state.signedIn) return this.known().has(accountId) ? 'out' : null
    this.deps.db
      .prepare(
        `INSERT INTO sign_ins (account_id, site, expires_at) VALUES (?, ?, ?)
         ON CONFLICT(account_id) DO UPDATE SET site = excluded.site, expires_at = excluded.expires_at`,
      )
      .run(
        accountId,
        account.rule.site,
        state.until === null ? null : new Date(state.until).toISOString(),
      )
    this.deps.signedIn(accountId)
    return 'in'
  }
}
