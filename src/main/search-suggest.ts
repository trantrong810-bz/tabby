/** Gợi ý tìm kiếm khi gõ ở ô địa chỉ (chủ dự án 2026-12-20, C3): hỏi Google như Chrome. */
export const SUGGEST_URL = 'https://suggestqueries.google.com/complete/search?client=chrome&q='
const MAX_SUGGESTIONS = 6
const TIMEOUT_MS = 2500

type FetchLike = (
  url: string,
  init: { signal: AbortSignal },
) => Promise<{ ok: boolean; json(): Promise<unknown> }>

/**
 * `fetch` là fetch của phiên riêng tài khoản (session.fetch), để yêu cầu đi cùng đường mạng
 * (và proxy sau này) của tài khoản. Lỗi hay quá giờ thì trả mảng rỗng, không ném.
 */
export async function fetchSearchSuggestions(fetch: FetchLike, text: string): Promise<string[]> {
  const q = text.trim()
  if (q.length === 0) return []
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS)
  try {
    const res = await fetch(`${SUGGEST_URL}${encodeURIComponent(q)}`, {
      signal: controller.signal,
    })
    if (!res.ok) return []
    const body = await res.json()
    if (!Array.isArray(body) || !Array.isArray(body[1])) return []
    return (body[1] as unknown[])
      .filter((s): s is string => typeof s === 'string' && s.length > 0 && s.length <= 300)
      .slice(0, MAX_SUGGESTIONS)
  } catch {
    return []
  } finally {
    clearTimeout(timer)
  }
}
