import type { DatabaseSync } from 'node:sqlite'
import type { HistorySuggestion } from '../shared/types'

/** Số trang nhớ tối đa mỗi tài khoản; quá thì bỏ trang lâu không vào nhất. */
export const MAX_HISTORY_PER_ACCOUNT = 1000
const MAX_URL = 2048
const MAX_TITLE = 300

const isWeb = (url: string): boolean => /^https?:\/\//i.test(url)

/** Escape ký tự đại diện của LIKE (`%`, `_`, `\`) để chữ gõ được so khớp nguyên văn. */
const likeArg = (text: string): string => `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`

/**
 * Lịch sử trang của từng tài khoản (bảng page_history), chỉ dùng để gợi ý ở ô địa chỉ.
 * Ghi khi trang chính điều hướng xong (src/main/tabs.ts báo qua `onVisit`).
 */
export function createPageHistory(db: DatabaseSync, now: () => Date = () => new Date()) {
  const upsert = db.prepare(`
    INSERT INTO page_history (account_id, url, title, visits, last_visit)
    VALUES (?, ?, ?, 1, ?)
    ON CONFLICT (account_id, url) DO UPDATE SET
      visits = visits + 1,
      last_visit = excluded.last_visit,
      title = CASE WHEN excluded.title = '' THEN page_history.title ELSE excluded.title END`)
  const trim = db.prepare(`
    DELETE FROM page_history WHERE account_id = ? AND url NOT IN (
      SELECT url FROM page_history WHERE account_id = ? ORDER BY last_visit DESC LIMIT ?)`)
  const title = db.prepare(
    "UPDATE page_history SET title = ? WHERE account_id = ? AND url = ? AND ? <> ''",
  )
  const find = db.prepare(`
    SELECT url, title FROM page_history
    WHERE account_id = ? AND (url LIKE ? ESCAPE '\\' OR title LIKE ? ESCAPE '\\')
    ORDER BY visits DESC, last_visit DESC LIMIT ?`)

  return {
    record(accountId: number, url: string, pageTitle: string): void {
      if (!isWeb(url) || url.length > MAX_URL) return
      upsert.run(accountId, url, pageTitle.slice(0, MAX_TITLE), now().toISOString())
      trim.run(accountId, accountId, MAX_HISTORY_PER_ACCOUNT)
    },
    setTitle(accountId: number, url: string, pageTitle: string): void {
      const t = pageTitle.slice(0, MAX_TITLE)
      title.run(t, accountId, url, t)
    },
    suggest(accountId: number, text: string, limit = 6): HistorySuggestion[] {
      const q = text.trim()
      if (q.length === 0) return []
      const arg = likeArg(q)
      return find.all(accountId, arg, arg, limit).map((r) => ({
        url: String(r.url),
        title: String(r.title),
      }))
    },
  }
}

export type PageHistory = ReturnType<typeof createPageHistory>
