// Xóa dữ liệu trang của tài khoản và trình duyệt "Trống" không còn nữa. CHỈ CLAUDE sửa: xóa phiên đăng nhập.
import { session } from 'electron'
import { existsSync, readdirSync } from 'node:fs'
import { rm } from 'node:fs/promises'
import { join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import type { PartitionCleaner } from './ipc/types'
import { createPartitionCleaner, orphanPartitionDirs } from './partitions'

export function setupPartitionCleaner(): PartitionCleaner {
  return createPartitionCleaner({
    fromPartition: (partition) => session.fromPartition(partition),
    removeDir: (path) => rm(path, { recursive: true, force: true }),
    log: (message, error) => console.error(`[partitions] ${message}`, error ?? ''),
  })
}

/**
 * Xóa thư mục dữ liệu trang của tài khoản đã xóa vĩnh viễn mà lần trước chưa xóa được
 * (Windows giữ file khi session còn mở). Chạy trước khi mở bất kỳ tab nào.
 * Không có tài khoản nào thì bỏ qua, để không xóa nhầm khi file dữ liệu bị mất hay hỏng.
 */
export function sweepOrphanPartitions(
  userData: string,
  db: DatabaseSync,
  blankUids: string[],
): void {
  const accountUids = db
    .prepare('SELECT uid FROM accounts')
    .all()
    .map((row) => String(row.uid))
  if (accountUids.length === 0) return
  const knownUids = [...accountUids, ...blankUids]
  const dir = join(userData, 'Partitions')
  if (!existsSync(dir)) return
  try {
    for (const name of orphanPartitionDirs(readdirSync(dir), knownUids)) {
      void rm(join(dir, name), { recursive: true, force: true }).catch((err: unknown) => {
        console.error('[partitions] sweep failed', err)
      })
    }
  } catch (err) {
    console.error('[partitions] sweep failed', err)
  }
}
