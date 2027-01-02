// Nối tiện ích Tải video với Electron: mạng, file, clipboard, thông báo. CHỈ CLAUDE sửa: tải và chạy chương
// trình ngoài.
import { clipboard, nativeImage, session, shell, type BrowserWindow } from 'electron'
import { execFile } from 'node:child_process'
import { existsSync, rmSync, statSync } from 'node:fs'
import { mkdir, readdir, rename, rm, statfs, writeFile } from 'node:fs/promises'
import type { DatabaseSync } from 'node:sqlite'
import { join } from 'node:path'
import { promisify } from 'node:util'
import type { ActivityActor, ActivityEntry } from '../shared/activity'
import { validateVideoUrl, type VideoUpdate } from '../shared/videos'
import type { ToastText } from './alert-toast'
import type { DownloadManager } from './downloads'
import type { E2eEnv } from './e2e-env'
import type { VideosController } from './ipc/types'
import type { Toasts } from './toasts'
import { isPublicWebUrl } from './type-icons'
import { limitedFetch } from './type-icons-setup'
import {
  createVideoCookiesController,
  VideoCookies,
  type VideoCookiesControllerDeps,
} from './video-cookies'
import { VideoGuard } from './video-guard'
import { VideoKit } from './video-kit'
import { kitToast, videoToast } from './video-notices'
import { killAllRuns, run } from './video-run'
import { VideoStore } from './video-store'
import { VideoError } from './video-programs'
import { Videos, type VideoReport } from './videos'
import type { Vault } from './vault'

const MAX_COVER_BYTES = 3 * 1024 * 1024
/** Ảnh lớn nhất trên màn rộng 112px, gấp đôi cho màn hình nét; danh sách không giới hạn nên giữ nhỏ. */
const COVER_WIDTH = 224

const exec = promisify(execFile)

/** Windows 10 trở lên có sẵn tar.exe (bsdtar) đọc được zip; Linux (e2e) dùng unzip. */
async function unzip(zip: string, dir: string, signal: AbortSignal): Promise<void> {
  if (process.platform === 'win32') {
    const tar = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe')
    await exec(tar, ['-xf', zip, '-C', dir], { signal, windowsHide: true })
  } else await exec('unzip', ['-q', zip, '-d', dir], { signal })
}

async function coverImage(urls: string[]): Promise<string | null> {
  for (const url of urls) {
    const bytes = await limitedFetch(url, MAX_COVER_BYTES)
    if (!bytes) continue
    const image = nativeImage.createFromBuffer(Buffer.from(bytes))
    if (image.isEmpty()) continue
    const small = image.getSize().width > COVER_WIDTH ? image.resize({ width: COVER_WIDTH }) : image
    return `data:image/jpeg;base64,${small.toJPEG(75).toString('base64')}`
  }
  return null
}

export interface VideosSetupDeps {
  db: DatabaseSync
  vault: Pick<Vault, 'encrypt' | 'decrypt'>
  cookies: Omit<VideoCookiesControllerDeps, 'store'>
  win: BrowserWindow
  env: E2eEnv
  /** Thư mục dữ liệu của bộ công cụ. */
  root: string
  downloadsDir: string
  downloads: DownloadManager
  language(): 'vi' | 'en'
  toasts(): Toasts
  /** App đang khóa bằng PIN: thông báo không ghi tên video. */
  locked(): boolean
  /** Công tắc "Hiện thông báo Windows" ở Cài đặt. */
  toastsOn(): boolean
  record(entry: ActivityEntry): void
  publish(update: VideoUpdate): void
  /** Bấm thông báo Windows. */
  onOpen(): void
}

export interface VideosSetup {
  videos: Videos
  cookies: VideoCookies
  kit: VideoKit
  controller: VideosController
  /** Tải bộ công cụ, xong hay lỗi thì báo; trả true khi dùng được. */
  install(actor: ActivityActor): Promise<boolean>
  stop(): void
}

export function setupVideos(deps: VideosSetupDeps): VideosSetup {
  const { env, root } = deps
  const runRoot = join(root, 'tmp')
  // Nằm trong thư mục tải về để cùng ổ đĩa: chép sang ổ khác mà bị hủy thì để lại video hỏng.
  const partDir = join(deps.downloadsDir, '.dang-tai-video')
  // File dở của lần chạy trước.
  for (const dir of [runRoot, partDir])
    void rm(dir, { recursive: true, force: true }).catch(() => undefined)
  const log = (message: string, error?: unknown): void =>
    console.error(`[videos] ${message}`, error ?? '')
  const local = env.text('TABBY_E2E_VIDEO_LOCAL') === '1'

  const toast = (content: ToastText): void => {
    // Đang nhìn Tabby thì số trên chuông là đủ.
    if (deps.win.isFocused() || !deps.toastsOn()) return
    deps.toasts().show(content, () => deps.onOpen())
  }
  const note = (
    kind: 'video' | 'utility',
    actor: ActivityActor,
    action: 'done' | 'failed',
    items: { id: number; title: string }[],
  ): void => {
    if (items.length === 0) return
    deps.record({
      actor,
      kind,
      action,
      targetIds: items.map((x) => x.id),
      name: items.length === 1 ? items[0]!.title : '',
      typeName: null,
      fields: [],
      amount: null,
    })
  }
  const report = (r: VideoReport): void => {
    note('video', r.actor, 'done', r.done)
    note('video', r.actor, 'failed', r.failed)
    toast(videoToast(r, deps.language(), deps.locked()))
  }

  const kit = new VideoKit({
    root,
    platform: process.platform,
    // Phiên riêng trong bộ nhớ: không có cookie hay đăng nhập của tài khoản nào.
    fetch: (url, signal) =>
      session.fromPartition('tabby-video-kit').fetch(url, { signal, credentials: 'omit' }),
    unzip,
    onChange: () => videos.changed(),
    baseUrl: env.text('TABBY_E2E_VIDEO_KIT_URL'),
    readyDir: env.text('TABBY_E2E_VIDEO_KIT_DIR'),
    log,
  })
  const guard = new VideoGuard({
    allowed: (url) => local || isPublicWebUrl(url),
    ...(local ? { isPublic: () => true } : {}),
    systemProxy: (url) => session.defaultSession.resolveProxy(url),
    log,
  })
  const cookies = new VideoCookies(deps.db, deps.vault)
  const videos = new Videos({
    cookies: (site) => cookies.read(site),
    store: new VideoStore(deps.db),
    kit,
    proxy: () => guard.url(),
    downloads: deps.downloads,
    run,
    allowed: (url) => local || isPublicWebUrl(url),
    image: coverImage,
    freeBytes: async () => {
      try {
        await mkdir(deps.downloadsDir, { recursive: true })
        const disk = await statfs(deps.downloadsDir)
        return disk.bavail * disk.bsize
      } catch {
        return null
      }
    },
    partDir,
    runRoot,
    files: {
      exists: existsSync,
      size: (path) => statSync(path).size,
      makeDir: async (path) => void (await mkdir(path, { recursive: true })),
      removeDir: (path) => rm(path, { recursive: true, force: true, maxRetries: 5 }),
      removeFile: (path) => rm(path, { force: true, maxRetries: 5 }),
      list: (path) => readdir(path),
      move: rename,
      writeSecret: (path, text) => writeFile(path, text, { mode: 0o600 }),
    },
    openPath: (path) => shell.openPath(path),
    showItemInFolder: (path) => shell.showItemInFolder(path),
    publish: (update) => deps.publish(update),
    report,
    log,
  })

  const install = async (actor: ActivityActor): Promise<boolean> => {
    const already = kit.state().status
    const ok = await kit.install()
    // Lần gọi trùng, đã có sẵn hoặc bị hủy thì không báo.
    const state = kit.state().status
    if (already === 'installing' || already === 'ready' || state === 'missing') return ok
    const items = [{ id: 1, title: deps.language() === 'vi' ? 'Tải video' : 'Video downloader' }]
    note('utility', actor, ok ? 'done' : 'failed', items)
    toast(kitToast(ok, deps.language()))
    return ok
  }

  let looking: AbortController | null = null
  const controller: VideosController = {
    state: () => videos.state(),
    installKit: () => void install('user'),
    cancelKit: () => kit.cancel(),
    info: async (url, useCookies) => {
      looking?.abort()
      const current = new AbortController()
      looking = current
      try {
        return { ok: true, info: await videos.info(url, useCookies, current.signal) }
      } catch (error) {
        // Lời của công cụ bên trong chỉ vào log, không hiện cho người dùng (chủ dự án, 2027-01-02).
        if (!(error instanceof VideoError) || error.text !== '') log('info failed', error)
        return { ok: false, error: error instanceof VideoError ? error.code : 'unknown' }
      }
    },
    pasteLink: async () => {
      const text = (await clipboard.readText()).trim()
      if (!/^https?:\/\/\S+$/i.test(text)) return null
      try {
        return validateVideoUrl(text)
      } catch {
        return null
      }
    },
    start: (request) => videos.start(request, 'user'),
    thumbnail: (id) => videos.thumbnail(id),
    playlistThumbnail: (url, useCookies, id) => videos.playlistThumbnail(url, useCookies, id),
    cancel: (id) => videos.cancel(id),
    retry: (id) => videos.retry(id, 'user'),
    remove: (ids) => videos.remove(ids),
    clear: () => videos.clear(),
    open: (id) => videos.open(id),
    showInFolder: (id) => videos.showInFolder(id),
    sites: () => videos.sites(),
    cookies: createVideoCookiesController({ ...deps.cookies, store: cookies }),
  }

  return {
    videos,
    cookies,
    kit,
    controller,
    install,
    stop: () => {
      videos.stop()
      kit.cancel()
      killAllRuns()
      // App thoát ngay sau đây, không chờ việc dọn chạy nền: file cookie không được ở lại trên đĩa.
      try {
        rmSync(runRoot, { recursive: true, force: true, maxRetries: 3 })
      } catch (error) {
        log('cannot remove the temp folder', error)
      }
      guard.close()
    },
  }
}
