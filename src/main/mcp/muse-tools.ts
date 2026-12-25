// Tool MCP theo dõi tài khoản Muse: hạn mức, video và yêu cầu tạo video hôm nay. CHỈ CLAUDE sửa file này.
// Không trả tên đăng nhập hay cookie; chỉ tài khoản muse.ai mà AI được thấy.
import { z } from 'zod'
import { NotFoundError } from '../../shared/ipc-contract'
import { isMuseUrl } from '../../shared/muse'
import type { Account, MusePart, MuseUsage } from '../../shared/types'
import { id, type ToolDef, type ToolDeps, visibleAccount, visibleScope } from './scope'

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
  // Chưa đọc khung chat lần nào: không biết, không phải 0.
  const known = u.chatsReadAt !== null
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
    videos_today: known ? u.videosToday : null,
    video_seconds_today: known ? u.videoSecondsToday : null,
    ...(known && u.videosWithoutLength > 0 ? { videos_without_length: u.videosWithoutLength } : {}),
    video_requests_today: known ? u.requestsToday : null,
    video_requests_with_video: known ? u.requestsWithVideo : null,
    chats_read_at: u.chatsReadAt,
    ...(u.chatsError === null ? {} : { chats_read_error: u.chatsError }),
    reading: u.reading || u.chatsReading,
  }
}

const PARTS: Record<string, MusePart[]> = {
  all: ['quota', 'chats'],
  quota: ['quota'],
  chats: ['chats'],
}

export const MUSE_TOOLS: ToolDef[] = [
  {
    name: 'get_muse_usage',
    description:
      'Saved usage of muse.ai accounts: weekly limit left (%), its reset date, additional tokens left, and today (since midnight, all chats of the account, made by the user or by you): videos sent by Muse, their total length in seconds (without the videos_without_length ones, whose length could not be read), video requests, and how many requests got a video. Use it to pick an account that can still generate. null = not known. read_at and chats_read_at say how old the numbers are, chats_read_error that the last count failed, or is new but misses some side chats (partial); refresh_muse_usage reads them again.',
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
      'Read one muse.ai account again in a hidden page (the tab is not touched), for example after a generation attempt. part: quota (limits), chats (videos and requests of today) or all (default). Takes up to a minute, longer with many chats or if other accounts are waiting.',
    input: { account_id: id, part: z.enum(['all', 'quota', 'chats']).optional() },
    run: async (a, d) => {
      const account = museAccount(d, a.account_id as number)
      const parts = PARTS[(a.part as string | undefined) ?? 'all']!
      return agentUsage(await d.manage.muse.readNow(account.id, parts))
    },
  },
]
