// Tool MCP theo dõi tài khoản Muse: hạn mức, số video, AI báo kết quả tạo video. CHỈ CLAUDE sửa file này.
// Không trả tên đăng nhập hay cookie; chỉ tài khoản muse.ai mà AI được thấy.
import { z } from 'zod'
import { NotFoundError } from '../../shared/ipc-contract'
import { isMuseUrl } from '../../shared/muse'
import type { Account, MuseUsage } from '../../shared/types'
import { id, type ToolDef, type ToolDeps, visibleAccount, visibleScope } from './scope'

/** Số video tối đa trong một lần báo. */
export const MAX_REPORTED = 50

/** Tài khoản Muse AI được thấy; loại khác thì báo rõ. */
function museAccount(d: ToolDeps, accountId: number): Account {
  const account = visibleAccount(d.repo, accountId)
  const type = visibleScope(d.repo).types.find((t) => t.id === account.typeId)
  if (!type || !isMuseUrl(type.homeUrl))
    throw new NotFoundError(`account ${accountId} is not a muse.ai account`)
  return account
}

const agentUsage = (u: MuseUsage) => {
  const q = u.quota
  const left = (used: number | null | undefined): number | null =>
    used === null || used === undefined ? null : Math.max(0, 100 - used)
  const tasksKnown = u.tasksSince !== null || u.tasksDone + u.tasksFailed > 0
  return {
    account_id: u.accountId,
    week_left_percent: left(q?.weekUsed),
    week_resets_on: q?.weekResetsOn ?? null,
    additional_tokens_left: q?.extraLeft ?? null,
    additional_left_percent: left(q?.extraUsed),
    read_at: u.readAt,
    signed_in:
      u.error === 'signedOut' ? false : u.error === null && u.readAt !== null ? true : null,
    ...(u.error === null ? {} : { last_read_error: u.error }),
    videos_today: u.countingSince === null ? null : u.videosToday,
    videos_last_24h: u.countingSince === null ? null : u.videosDay,
    videos_read_failed: u.videosUnread,
    // Chưa đọc Activity mà AI cũng chưa báo gì: không biết, không phải 0.
    tasks_done: tasksKnown ? u.tasksDone : null,
    tasks_failed: tasksKnown ? u.tasksFailed : null,
    tasks_read_failed: u.tasksUnread,
    reading: u.reading,
  }
}

export const MUSE_TOOLS: ToolDef[] = [
  {
    name: 'get_muse_usage',
    description:
      'Saved usage of muse.ai accounts: weekly limit left (%), its reset date, additional tokens left, videos today and in the last 24 hours, tasks done and failed since Tabby started counting (made by the user or by you, from Activity in Muse and your reports). Use it to pick an account that can still generate. null = not known; videos_read_failed or tasks_read_failed: that count is old. read_at says how old the numbers are; refresh_muse_usage reads them again.',
    input: { account_id: id.optional() },
    run: (a, d) => {
      if (a.account_id !== undefined) {
        const account = museAccount(d, a.account_id as number)
        return d.manage.muse
          .list()
          .filter((u) => u.accountId === account.id)
          .map(agentUsage)
      }
      const visible = new Set(visibleScope(d.repo).accounts.map((x) => x.id))
      return d.manage.muse
        .list()
        .filter((u) => visible.has(u.accountId))
        .map(agentUsage)
    },
  },
  {
    name: 'refresh_muse_usage',
    description:
      'Read the usage, videos and tasks of one muse.ai account again, in a hidden page (the tab is not touched). Takes up to a minute, longer if other accounts are waiting.',
    input: { account_id: id },
    run: async (a, d) =>
      agentUsage(await d.manage.muse.readNow(museAccount(d, a.account_id as number).id)),
  },
  {
    name: 'report_muse_result',
    description:
      'Tell Tabby how generating on a muse.ai account ended, once per attempt, right after you know the result: done = videos made, failed = attempts that ended in an error or a refusal. A task that Muse also lists in Activity is not counted twice; your failed reports matter most, because Muse does not mark failed tasks. Tabby then reads the usage again.',
    input: {
      account_id: id,
      done: z.number().int().min(0).max(MAX_REPORTED).optional(),
      failed: z.number().int().min(0).max(MAX_REPORTED).optional(),
    },
    run: (a, d) => {
      const account = museAccount(d, a.account_id as number)
      const done = (a.done as number | undefined) ?? 0
      const failed = (a.failed as number | undefined) ?? 0
      if (done + failed === 0) throw new Error('give done or failed (at least 1)')
      return agentUsage(d.manage.muse.report(account.id, done, failed))
    },
  },
]
