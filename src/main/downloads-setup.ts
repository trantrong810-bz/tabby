// Nối danh sách tải với Electron: mọi tab tự lưu vào một thư mục (main/downloads.ts).
import { shell } from 'electron'
import { existsSync, mkdirSync } from 'node:fs'
import type { DatabaseSync } from 'node:sqlite'
import { accountDisplayName } from '../shared/account-name'
import type { Repository } from '../shared/repository-contract'
import type { ListChange } from '../shared/list-change'
import type { DownloadEntry } from '../shared/types'
import { DownloadManager } from './downloads'
import { uidOfPartition } from './partitions'

export function setupDownloads(deps: {
  db: DatabaseSync
  repo: Pick<Repository, 'getAccountByUid'>
  dir: string
  publish(change: ListChange<DownloadEntry>): void
}): DownloadManager {
  return new DownloadManager({
    db: deps.db,
    dir: () => deps.dir,
    ensureDir: (dir) => mkdirSync(dir, { recursive: true }),
    exists: (path) => existsSync(path),
    accountOf: (partition) => {
      const account = deps.repo.getAccountByUid(uidOfPartition(partition))
      return account ? { id: account.id, label: accountDisplayName(account) } : null
    },
    publish: (change) => deps.publish(change),
    openPath: (path) => shell.openPath(path),
    showItemInFolder: (path) => shell.showItemInFolder(path),
    log: (message, error) => console.error(`[downloads] ${message}`, error ?? ''),
  })
}
