// Tool MCP đọc nhật ký thêm, sửa, xóa (chuông thông báo). CHỈ CLAUDE sửa file này.
// Chỉ đọc: AI không đánh dấu đã đọc, không gỡ thông báo, để người dùng luôn thấy AI đã làm gì.
import { z } from 'zod'
import { ACTIVITY_MAX_LIMIT, type ActivityItem } from '../../shared/activity'
import { NotFoundError } from '../../shared/ipc-contract'
import { visibleTrash } from './manage-tools'
import { id, type ToolDef, visibleScope } from './scope'

const DEFAULT_LIMIT = 50
const MAX_LIMIT = 200

export const HISTORY_TOOLS: ToolDef[] = [
  {
    name: 'list_activity',
    description:
      'Who (user or ai) added, changed or deleted accounts, proxies and cookies in the last 90 days, newest first. changed lists field names only, cookies is a count: values are never kept. Accounts deleted forever are left out.',
    input: {
      account_id: id.optional().describe('Only this account, its cookies included'),
      by: z.enum(['user', 'ai']).optional(),
      limit: z.number().int().min(1).max(MAX_LIMIT).optional().describe('Default 50'),
    },
    run: (a, d) => {
      const names = new Map(
        [...visibleScope(d.repo).accounts, ...visibleTrash(d).accounts].map((x) => [
          x.id,
          x.nickname,
        ]),
      )
      const accountId = (a.account_id as number | undefined) ?? null
      if (accountId !== null && !names.has(accountId))
        throw new NotFoundError(`account ${accountId} not found`)
      const view = (item: ActivityItem) => {
        const ids =
          item.kind === 'proxy' ? item.targetIds : item.targetIds.filter((x) => names.has(x))
        // Tên lưu lúc đó, hoặc tên hiện tại khi cả nhóm chỉ còn một tài khoản AI được thấy.
        const name = item.name || (item.kind === 'proxy' ? '' : (names.get(ids[0] ?? 0) ?? ''))
        return {
          at: item.at,
          by: item.actor,
          what: item.kind,
          action: item.action,
          ids,
          ...(ids.length === 1 && name !== '' ? { name } : {}),
          ...(item.fields.length > 0 ? { changed: item.fields } : {}),
          ...(item.amount === null ? {} : { cookies: item.amount }),
        }
      }
      return d.history
        .list({ limit: ACTIVITY_MAX_LIMIT, accountId })
        .items.filter((item) => a.by === undefined || item.actor === a.by)
        .map(view)
        .filter((item) => item.ids.length > 0)
        .slice(0, (a.limit as number | undefined) ?? DEFAULT_LIMIT)
    },
  },
]
