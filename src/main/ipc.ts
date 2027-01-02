// Cửa vào của mọi kênh IPC: kiểm tra người gửi và khóa app ở MỘT chỗ này, rồi mới tới các nhóm kênh trong
// ipc/ (mỗi nhóm tự kiểm tra dữ liệu vào). CHỈ CLAUDE sửa file này và ipc/.
import type { IpcMain, IpcMainInvokeEvent } from 'electron'
import { IPC_WHEN_LOCKED, LockedError } from '../shared/ipc-contract'
import { registerAccounts } from './ipc/accounts'
import { registerAccountFiles } from './ipc/account-files'
import { registerCookies } from './ipc/cookies'
import { registerProxies } from './ipc/proxies'
import { registerVault } from './ipc/vault'
import { registerAi } from './ipc/ai'
import { registerNotices } from './ipc/notices'
import { registerTabs } from './ipc/tabs'
import { registerApp } from './ipc/app'
import { registerVideos } from './ipc/videos'
import type { Handle, IpcDeps } from './ipc/types'

export class UntrustedSenderError extends Error {
  override name = 'UntrustedSenderError'
}

/**
 * Chỉ trang giao diện của app được gọi IPC; trang web trong tab tài khoản (đợt 3) không có preload,
 * nhưng vẫn kiểm tra người gửi để chặn nếu sau này có lỗi cấu hình.
 */
export function registerIpc(ipcMain: Pick<IpcMain, 'handle'>, deps: IpcDeps): void {
  const handle: Handle = (channel, fn) => {
    ipcMain.handle(channel, (event: IpcMainInvokeEvent, ...args: unknown[]) => {
      const url = event.senderFrame?.url
      if (!url || !deps.isTrustedUrl(url))
        throw new UntrustedSenderError(`untrusted sender for ${channel}`)
      // Khóa: chỉ các kênh mở khóa/cập nhật chạy được (giao diện đang hiện màn khóa).
      if (!IPC_WHEN_LOCKED.has(channel) && !deps.security.isUnlocked()) throw new LockedError()
      return deps.activity.asUser(() => fn(...args))
    })
  }

  for (const register of [
    registerAccounts,
    registerAccountFiles,
    registerCookies,
    registerProxies,
    registerVault,
    registerAi,
    registerNotices,
    registerTabs,
    registerApp,
    registerVideos,
  ])
    register(handle, deps)
}
