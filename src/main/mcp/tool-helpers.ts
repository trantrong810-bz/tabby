// Hàm nhỏ dùng chung giữa các file tool MCP. CHỈ CLAUDE sửa file này.
import { z } from 'zod'
import type { AiDoing } from './activity'
import { loadResult, type ToolDeps } from './scope'

export const view = (action: AiDoing['action'], target?: string | null): AiDoing => ({
  kind: 'view',
  action,
  target,
})
export const control = (action: AiDoing['action'], target?: string | null): AiDoing => ({
  kind: 'control',
  action,
  target,
})

export const sleepOf = (d: ToolDeps) =>
  d.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)))

/** Danh sách id trong tham số tool. */
export const idList = z.array(z.number().int().positive()).min(1).max(1000)
/** `wait: false`: không chờ trang tải xong. */
export const wait = z.boolean().optional()

/** Tên cho câu hỏi trên app: vài tên đầu, còn lại ghi số. */
export function nameList(names: string[]): string {
  const shown = names.slice(0, 5).join(', ')
  return names.length > 5 ? `${shown} và ${names.length - 5} mục khác` : shown
}

/** Sửa một phần: chỉ các khóa có trong tham số tool. */
export function pick(
  a: Record<string, unknown>,
  keys: Record<string, string>,
): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [from, to] of Object.entries(keys)) if (a[from] !== undefined) out[to] = a[from]
  return out
}

/** Lùi, tiến, tải lại: chạy xong thì chờ trang tải. */
export async function moved(
  d: ToolDeps,
  a: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  const accountId = a.account_id as number
  if (a.wait === false) return { account_id: accountId }
  return { account_id: accountId, ...(await loadResult(d, accountId)) }
}
