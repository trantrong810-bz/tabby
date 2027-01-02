// Tool MCP về file tải về. CHỈ CLAUDE sửa file này.
import { z } from 'zod'
import { NotFoundError } from '../../shared/ipc-contract'
import type { DownloadEntry } from '../../shared/types'
import { id, requireApproval, type ToolDef, visibleAccount, visibleScope } from './scope'
import { view } from './tool-helpers'

/** Khoảng giữa hai lần xem danh sách tải khi chờ. */
export const DOWNLOAD_POLL_MS = 1000
const DONE_STATES = new Set(['completed', 'cancelled', 'interrupted'])

const publicDownload = (d: DownloadEntry) => ({
  id: d.id,
  account_id: d.accountId,
  file_name: d.fileName,
  path: d.path,
  state: d.state,
  received_bytes: d.receivedBytes,
  total_bytes: d.totalBytes,
  started_at: d.startedAt,
  ended_at: d.endedAt,
})

export const DOWNLOAD_TOOLS: ToolDef[] = [
  {
    name: 'list_downloads',
    description:
      'Files downloaded from the tabs of visible accounts, newest first. Tabby saves every download in Downloads\\Tabby as "<account id>_<file name>".',
    input: { account_id: id.optional(), limit: z.number().int().min(1).max(50).optional() },
    run: (a, d) => {
      if (a.account_id !== undefined) visibleAccount(d.repo, a.account_id as number)
      const visible = new Set(visibleScope(d.repo).accounts.map((x) => x.id))
      return d
        .downloads()
        .filter((x) => x.accountId !== null && visible.has(x.accountId))
        .filter((x) => a.account_id === undefined || x.accountId === a.account_id)
        .slice(0, (a.limit as number | undefined) ?? 20)
        .map(publicDownload)
    },
  },
  {
    name: 'wait_for_download',
    description:
      'Wait until a download of the account finishes (completed, cancelled or interrupted) and return it. after_id: the newest download id you saw before clicking the download button; without it, waits for one started in the last 60 seconds or later. Up to 600 seconds per call.',
    input: {
      account_id: id,
      after_id: z.number().int().min(0).optional(),
      timeout_seconds: z.number().int().min(1).max(600).optional(),
    },
    run: async (a, d) => {
      const accountId = a.account_id as number
      visibleAccount(d.repo, accountId)
      if (d.tabs.has(accountId)) d.activity.report(accountId, view('waitDownload'))
      const now = d.now ?? (() => Date.now())
      const sleep = d.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)))
      const start = now()
      const timeoutMs = ((a.timeout_seconds as number | undefined) ?? 120) * 1000
      const afterId = a.after_id as number | undefined
      for (;;) {
        visibleAccount(d.repo, accountId)
        const first = d
          .downloads()
          .filter((x) => x.accountId === accountId)
          .filter((x) =>
            afterId !== undefined ? x.id > afterId : Date.parse(x.startedAt) >= start - 60_000,
          )
          .sort((x, y) => x.id - y.id)[0]
        const waited = now() - start
        if (first && DONE_STATES.has(first.state)) {
          return { finished: true, waited_ms: waited, download: publicDownload(first) }
        }
        if (waited >= timeoutMs) {
          return {
            finished: false,
            waited_ms: waited,
            download: first ? publicDownload(first) : null,
          }
        }
        await sleep(Math.min(DOWNLOAD_POLL_MS, timeoutMs - waited))
      }
    },
  },
]

export const DOWNLOAD_CONTROL_TOOLS: ToolDef[] = [
  {
    name: 'control_download',
    description:
      'Act on a download from list_downloads: pause, resume, cancel, remove (from the list, the file stays), show_in_folder, or open the file on the computer. Opening a program file (.exe, .msi, .bat...) needs the user to approve in the app.',
    input: {
      download_id: id,
      action: z.enum(['pause', 'resume', 'cancel', 'remove', 'show_in_folder', 'open']),
    },
    run: async (a, d) => {
      const visible = new Set(visibleScope(d.repo).accounts.map((x) => x.id))
      const entry = d
        .downloads()
        .find((x) => x.id === a.download_id && x.accountId !== null && visible.has(x.accountId))
      if (!entry) throw new NotFoundError(`download ${a.download_id as number} not found`)
      const { downloads } = d.manage
      switch (a.action) {
        case 'pause':
          downloads.pause(entry.id)
          break
        case 'resume':
          downloads.resume(entry.id)
          break
        case 'cancel':
          downloads.cancel(entry.id)
          break
        case 'remove':
          downloads.remove([entry.id])
          break
        case 'show_in_folder':
          downloads.showInFolder(entry.id)
          break
        default:
          if (entry.dangerous)
            await requireApproval(d, `Agent muốn mở file chạy được "${entry.fileName}".`)
          await downloads.open(entry.id, entry.dangerous)
      }
      return { download_id: entry.id, done: a.action }
    },
  },
]
