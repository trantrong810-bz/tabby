import { app, shell } from 'electron'
import electronUpdater from 'electron-updater'
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import type { UpdateState } from '../shared/types'
import type { UpdatesController } from './ipc/types'
import {
  isMsiInstall,
  msiDownloadUrl,
  UpdateController,
  WhatsNewStore,
  type WhatsNewDeps,
} from './updates'

/** Kiểm tra bản mới lúc mở app (sau 10 giây) và mỗi 6 giờ. */
const UPDATE_FIRST_CHECK_MS = 10_000
const UPDATE_INTERVAL_MS = 6 * 60 * 60 * 1000

/**
 * Nối UpdateController với electron-updater. Chỉ bản cài mới kiểm tra (chạy dev không có app-update.yml).
 * Không tự tải; tải xong thì cài khi thoát app, hoặc ngay nếu người dùng bấm "Khởi động lại".
 */
export function setupUpdates(publish: (state: UpdateState) => void): UpdateController {
  const log = (message: string, error?: unknown): void => {
    console.error(`[updates] ${message}`, error ?? '')
  }
  if (!app.isPackaged) {
    return new UpdateController({
      check: () => Promise.resolve(null),
      download: () => Promise.resolve(null),
      quitAndInstall: () => undefined,
      publish: () => undefined,
      log,
    })
  }
  const { autoUpdater } = electronUpdater
  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.logger = {
    info: () => undefined,
    warn: (m: unknown) => log(String(m)),
    error: (m: unknown) => log(String(m)),
  }
  const exeDir = dirname(app.getPath('exe'))
  const msi = isMsiInstall(exeDir, app.getName(), existsSync)
  const updates = new UpdateController({
    check: () => autoUpdater.checkForUpdates(),
    download: () => autoUpdater.downloadUpdate(),
    // Đóng tab trước (như khi đóng cửa sổ) rồi mới thoát để cài.
    quitAndInstall: () => setImmediate(() => autoUpdater.quitAndInstall(false, true)),
    publish,
    log,
    ...(msi
      ? {
          openManualDownload: (version: string) => void shell.openExternal(msiDownloadUrl(version)),
        }
      : {}),
  })
  autoUpdater.on('update-available', (info) => updates.onAvailable(info))
  autoUpdater.on('download-progress', (p) => updates.onProgress(p.percent))
  autoUpdater.on('update-downloaded', (info) => updates.onDownloaded(info))
  autoUpdater.on('error', (error) => updates.onError(error))
  setTimeout(() => void updates.check(), UPDATE_FIRST_CHECK_MS)
  setInterval(() => void updates.check(), UPDATE_INTERVAL_MS).unref()
  return updates
}

/** Cập nhật và "Có gì mới" cho giao diện. */
export function createUpdatesController(deps: {
  updates: UpdateController
  settings: WhatsNewDeps['settings']
  freshInstall: boolean
  setLanguage(lang: 'vi' | 'en'): void
}): UpdatesController {
  const { updates } = deps
  const whatsNew = new WhatsNewStore({
    current: app.getVersion(),
    freshInstall: deps.freshInstall,
    // Bản cài: file đi kèm (extraResources). Chạy dev: file trong repo.
    readNotes: () => {
      const file = app.isPackaged
        ? join(process.resourcesPath, 'RELEASE_NOTES.md')
        : join(app.getAppPath(), 'RELEASE_NOTES.md')
      return existsSync(file) ? readFileSync(file, 'utf8') : null
    },
    settings: deps.settings,
  })
  return {
    state: () => updates.state(),
    download: () => updates.download(),
    install: () => updates.install(),
    whatsNew: () => whatsNew.pending(),
    dismissWhatsNew: () => whatsNew.dismiss(),
    check: async () => {
      await updates.check()
      return updates.state()
    },
    version: () => app.getVersion(),
    setLanguage: (lang) => deps.setLanguage(lang),
  }
}
