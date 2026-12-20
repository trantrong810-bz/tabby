// Tài khoản muse.ai (ql-tai-khoan phần 4). CHỈ CLAUDE sửa file này: giữ khóa API của tài khoản.
// Khóa tự bắt từ yêu cầu API của chính trang muse.ai sau khi đăng nhập (chủ dự án 2026-12-20:
// "tự động khi đã đăng nhập được tài khoản thành công"), lưu mã hóa bằng Vault, không bao giờ
// gửi sang giao diện, log hay MCP. Chỉ dùng để đọc danh sách video và đếm hạn mức đã dùng.
import type { DatabaseSync } from 'node:sqlite'
import { summarizeVideos, type MuseUsage, type MuseVideoLike } from '../shared/muse-usage'
import type { MuseRow, MuseStatus } from '../shared/types'
import type { Vault } from './vault'

export const MUSE_VIDEOS_URL = 'https://muse.ai/api/files/videos'
const MUSE_API_URLS = ['https://muse.ai/api/*', 'https://*.muse.ai/api/*']
/** Khóa trông như khóa: chữ, số, `._-`, 8–200 ký tự. Khác thì bỏ (không lưu rác hay dữ liệu lạ). */
const KEY_PATTERN = /^[A-Za-z0-9._-]{8,200}$/

const keyAad = (uid: string): string => `account:${uid}:museKey`

/** Trang chủ của loại là muse.ai (hoặc tên miền con). */
export function isMuseHome(homeUrl: string): boolean {
  try {
    const host = new URL(homeUrl).hostname.toLowerCase()
    return host === 'muse.ai' || host.endsWith('.muse.ai')
  } catch {
    return false
  }
}

/** Gọi trong phiên riêng của tài khoản (uid), để đi cùng đường mạng/proxy với tab của nó. */
type FetchLike = (
  url: string,
  init: { headers: Record<string, string> },
  uid: string,
) => Promise<{ status: number; ok: boolean; json(): Promise<unknown> }>

export interface MuseServiceDeps {
  db: DatabaseSync
  vault: Pick<Vault, 'encrypt' | 'decrypt'>
  fetch: FetchLike
  now?: () => Date
}

export class MuseService {
  private readonly now: () => Date

  constructor(private readonly deps: MuseServiceDeps) {
    this.now = deps.now ?? (() => new Date())
  }

  private ensureRow(accountId: number): void {
    this.deps.db.prepare('INSERT OR IGNORE INTO muse_usage (account_id) VALUES (?)').run(accountId)
  }

  /** Lưu khóa bắt được (đã mã hóa). Bỏ qua khóa trông bất thường hoặc trùng khóa đang có. */
  captureKey(accountId: number, uid: string, key: string): void {
    const k = key.trim()
    if (!KEY_PATTERN.test(k)) return
    if (this.revealKey(accountId, uid) === k) return
    this.ensureRow(accountId)
    this.deps.db
      .prepare('UPDATE muse_usage SET api_key_enc = ? WHERE account_id = ?')
      .run(this.deps.vault.encrypt(k, keyAad(uid)), accountId)
  }

  hasKey(accountId: number): boolean {
    const row = this.deps.db
      .prepare('SELECT api_key_enc FROM muse_usage WHERE account_id = ?')
      .get(accountId)
    return typeof row?.api_key_enc === 'string'
  }

  /** Chỉ dùng trong main. null nếu chưa có hoặc không giải mã được. */
  revealKey(accountId: number, uid: string): string | null {
    const row = this.deps.db
      .prepare('SELECT api_key_enc FROM muse_usage WHERE account_id = ?')
      .get(accountId)
    const blob = row?.api_key_enc
    if (typeof blob !== 'string') return null
    try {
      return this.deps.vault.decrypt(blob, keyAad(uid))
    } catch {
      return null
    }
  }

  markOutOfCredit(accountId: number): void {
    this.ensureRow(accountId)
    this.deps.db
      .prepare('UPDATE muse_usage SET out_of_credit_at = ? WHERE account_id = ?')
      .run(this.now().toISOString(), accountId)
  }

  clearOutOfCredit(accountId: number): void {
    this.deps.db
      .prepare('UPDATE muse_usage SET out_of_credit_at = NULL WHERE account_id = ?')
      .run(accountId)
  }

  private setStatus(accountId: number, status: MuseStatus): void {
    this.ensureRow(accountId)
    this.deps.db
      .prepare('UPDATE muse_usage SET status = ? WHERE account_id = ?')
      .run(status, accountId)
  }

  /** Đọc danh sách video bằng khóa đã lưu, tính và lưu hạn mức. Không ném lỗi mạng. */
  async refresh(accountId: number, uid: string): Promise<MuseRow> {
    const key = this.revealKey(accountId, uid)
    if (key === null) {
      this.setStatus(accountId, 'noKey')
      return this.row(accountId)
    }
    try {
      const res = await this.deps.fetch(MUSE_VIDEOS_URL, { headers: { Key: key } }, uid)
      if (res.status === 402) {
        this.markOutOfCredit(accountId)
        this.setStatus(accountId, 'ok')
      } else if (res.status === 401 || res.status === 403) {
        this.setStatus(accountId, 'badKey')
      } else if (!res.ok) {
        this.setStatus(accountId, 'network')
      } else {
        const body = await res.json()
        const videos = Array.isArray(body) ? (body as MuseVideoLike[]) : []
        const usage = summarizeVideos(videos, this.now())
        this.ensureRow(accountId)
        this.deps.db
          .prepare(
            "UPDATE muse_usage SET usage_json = ?, fetched_at = ?, status = 'ok' WHERE account_id = ?",
          )
          .run(JSON.stringify(usage), this.now().toISOString(), accountId)
      }
    } catch {
      this.setStatus(accountId, 'network')
    }
    return this.row(accountId)
  }

  /** Đọc lại nhiều tài khoản, tối đa `limit` cùng lúc (tránh 429 của muse.ai). */
  async refreshMany(
    accounts: { id: number; uid: string }[],
    limit = 3,
  ): Promise<Record<number, MuseRow>> {
    const out: Record<number, MuseRow> = {}
    let next = 0
    const worker = async (): Promise<void> => {
      while (next < accounts.length) {
        const a = accounts[next++]!
        out[a.id] = await this.refresh(a.id, a.uid)
      }
    }
    await Promise.all(Array.from({ length: Math.min(limit, accounts.length) }, worker))
    return out
  }

  private row(accountId: number): MuseRow {
    return this.get([accountId])[accountId]!
  }

  get(accountIds: number[]): Record<number, MuseRow> {
    const out: Record<number, MuseRow> = {}
    const stmt = this.deps.db.prepare(
      'SELECT api_key_enc, usage_json, fetched_at, status, out_of_credit_at FROM muse_usage WHERE account_id = ?',
    )
    for (const id of accountIds) {
      const r = stmt.get(id)
      let usage: MuseUsage | null = null
      if (typeof r?.usage_json === 'string') {
        try {
          usage = JSON.parse(r.usage_json) as MuseUsage
        } catch {
          usage = null
        }
      }
      out[id] = {
        usage,
        fetchedAt: typeof r?.fetched_at === 'string' ? r.fetched_at : null,
        status: (r?.status as MuseStatus | null | undefined) ?? null,
        outOfCreditAt: typeof r?.out_of_credit_at === 'string' ? r.out_of_credit_at : null,
        hasKey: typeof r?.api_key_enc === 'string',
      }
    }
    return out
  }
}

interface WebRequestLike {
  onBeforeSendHeaders(
    filter: { urls: string[] },
    listener: (
      details: { requestHeaders: Record<string, string> },
      callback: (response: object) => void,
    ) => void,
  ): void
  onCompleted(
    filter: { urls: string[] },
    listener: (details: { statusCode: number; method: string }) => void,
  ): void
}

/**
 * Nghe yêu cầu API muse.ai của trang trong phiên một tài khoản: bắt khóa (header `Key`), 402 = hết
 * credit, POST thành công = còn credit. Không đổi yêu cầu. Gọi một lần cho mỗi phiên tài khoản muse.ai.
 */
export function watchMuseSession(
  ses: { webRequest: WebRequestLike },
  deps: { onKey(key: string): void; onOutOfCredit(): void; onCredit(): void },
): void {
  ses.webRequest.onBeforeSendHeaders({ urls: MUSE_API_URLS }, (details, callback) => {
    const headers = details.requestHeaders
    const name = Object.keys(headers).find((h) => h.toLowerCase() === 'key')
    const key = name ? headers[name] : undefined
    if (typeof key === 'string' && key.length > 0) deps.onKey(key)
    callback({})
  })
  ses.webRequest.onCompleted({ urls: MUSE_API_URLS }, (details) => {
    if (details.statusCode === 402) deps.onOutOfCredit()
    else if (details.method === 'POST' && details.statusCode >= 200 && details.statusCode < 300)
      deps.onCredit()
  })
}
