// Nối theo dõi Muse với Electron: cửa sổ ẩn để đọc trang, nhịp đọc. CHỈ CLAUDE sửa: mở phiên của tài khoản.
import { BrowserWindow, type WebContents } from 'electron'
import type { DatabaseSync } from 'node:sqlite'
import { isMuseUrl } from '../shared/muse'
import type { Repository } from '../shared/repository-contract'
import type { MuseUsage, TabState } from '../shared/types'
import { MuseReader } from './muse-reader'
import { MuseStore } from './muse-store'
import { MuseWatcher, type MuseAccountState } from './muse-watcher'
import { partitionFor } from './partitions'
import { secureWebContents } from './tab-security'
import { createHiddenPageWebPreferences } from './window-options'

/** Nhịp xem có tài khoản Muse nào tới lúc đọc lại (main/muse-watcher.ts). */
const TICK_MS = 30_000
/** Mở app chừng này thì bắt đầu đọc (để cửa sổ và các tab dựng trước). */
const FIRST_MS = 5_000
/** Trang ẩn chỉ cần đủ vẽ để trang tự dựng: ít khung hình cho nhẹ máy. */
const FRAME_RATE = 10

export interface MuseSetupDeps {
  db: DatabaseSync
  repo: Pick<Repository, 'listAccounts' | 'listAccountTypes'>
  tabs(): Pick<TabState, 'id' | 'status'>[]
  /** Trình duyệt đang giữ phiên đăng nhập mới nhất của tài khoản. */
  browserOf(accountId: number): number
  uidOf(browserId: number): string
  /** Cài quyền, tải file, lưu cookie cho phiên; gọi trước khi tạo trang. */
  setupPartition(partition: string): void
  /** Chờ cookie chép xong và áp proxy; ném lỗi thì không đọc. */
  prepare(partition: string, wc: WebContents): Promise<void>
  locked(): boolean
  publish(usage: MuseUsage): void
}

export interface MuseSetup {
  watcher: MuseWatcher
  start(tickMs?: number): void
  /** Thôi hẹn lần đọc mới. */
  stop(): void
  /** Đóng các cửa sổ ẩn đang đọc dở. */
  closePages(): void
}

export function setupMuse(deps: MuseSetupDeps): MuseSetup {
  const { repo } = deps
  const openPages = new Set<() => void>()
  const accounts = (): { id: number; state: MuseAccountState }[] => {
    const muse = new Set(
      repo
        .listAccountTypes()
        .filter((t) => isMuseUrl(t.homeUrl))
        .map((t) => t.id),
    )
    const states = new Map(deps.tabs().map((t) => [t.id, t.status]))
    const names = { active: 'viewing', running: 'running', sleeping: 'sleeping' } as const
    return repo
      .listAccounts()
      .filter((a) => muse.has(a.typeId))
      .map((a) => {
        const status = states.get(deps.browserOf(a.id))
        // Chưa mở, hoặc tab đã đóng để trả RAM.
        const closed = status === undefined || status === 'unloaded'
        return { id: a.id, state: closed ? 'closed' : names[status] }
      })
  }
  const reader = new MuseReader({
    open: async (accountId) => {
      const partition = partitionFor(deps.uidOf(deps.browserOf(accountId)))
      deps.setupPartition(partition)
      // Cửa sổ không bao giờ hiện, vẽ vào bộ nhớ: WebContentsView không gắn vào đâu thì không được vẽ.
      const hidden = new BrowserWindow({
        show: false,
        width: 1280,
        height: 900,
        webPreferences: createHiddenPageWebPreferences(partition),
      })
      const wc = hidden.webContents
      const close = (): void => {
        openPages.delete(close)
        if (!hidden.isDestroyed()) hidden.destroy()
      }
      openPages.add(close)
      try {
        secureWebContents(wc, partition)
        wc.setWindowOpenHandler(() => ({ action: 'deny' }))
        wc.setAudioMuted(true)
        wc.setFrameRate(FRAME_RATE)
        await deps.prepare(partition, wc)
        return { page: wc, close }
      } catch (err) {
        close()
        throw err
      }
    },
  })
  const watcher = new MuseWatcher({
    store: new MuseStore(deps.db),
    accounts,
    locked: () => deps.locked(),
    read: (accountId, ask) => reader.read(accountId, ask),
    publish: (usage) => deps.publish(usage),
  })
  let first: NodeJS.Timeout | undefined
  let timer: NodeJS.Timeout | undefined
  return {
    watcher,
    start: (tickMs) => {
      first = setTimeout(() => watcher.tick(), tickMs ?? FIRST_MS)
      timer = setInterval(() => watcher.tick(), tickMs ?? TICK_MS)
    },
    stop: () => {
      clearTimeout(first)
      clearInterval(timer)
    },
    closePages: () => {
      for (const close of [...openPages]) close()
    },
  }
}
