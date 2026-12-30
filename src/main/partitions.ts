// Partition, quyền và user agent cho trang web của tài khoản. CHỈ CLAUDE sửa file này.
import type { Session, WebContents } from 'electron'
import {
  firefoxIdentity,
  GOOGLE_SIGNIN_HOSTS,
  rewriteSignInHeaders,
  admitSignIn,
} from './google-signin'

/** Tên partition cố định theo uid của tài khoản (uid không bao giờ đổi). */
export function partitionFor(uid: string): string {
  if (!/^[0-9a-f-]{36}$/i.test(uid)) throw new Error('invalid account uid')
  return `persist:acc-${uid}`
}

/** Ngược lại `partitionFor`; '' nếu không phải partition của tài khoản. */
export function uidOfPartition(partition: string): string {
  return /^persist:acc-([0-9a-f-]{36})$/i.exec(partition)?.[1] ?? ''
}

/**
 * Bỏ "Electron/x" và tên app khỏi user agent để trang thấy như Chrome thường.
 * Không giả mạo gì thêm (ranh giới "ngoài phạm vi" trong CLAUDE.md), trừ trang đăng nhập Google
 * (src/main/google-signin.ts).
 */
export function cleanUserAgent(ua: string, appName: string): string {
  const escaped = appName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return ua
    .replace(/ Electron\/\S+/g, '')
    .replace(new RegExp(` ${escaped}\\/\\S+`, 'gi'), '')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

/**
 * Quyền trang web được dùng mà không hỏi. Mọi quyền khác (camera, micro, vị trí, thông báo,
 * MIDI, USB, HID, serial, đọc clipboard…) bị từ chối ở giai đoạn 1; hỏi người dùng để GĐ 2.
 */
const ALLOWED_PERMISSIONS = new Set(['clipboard-sanitized-write', 'fullscreen', 'pointerLock'])

export function isPermissionAllowed(permission: string): boolean {
  return ALLOWED_PERMISSIONS.has(permission)
}

/** Chỉ trang web http/https được mở hoặc điều hướng tới trong tab và popup. */
export function isWebUrl(url: string): boolean {
  try {
    const { protocol } = new URL(url)
    return protocol === 'https:' || protocol === 'http:'
  } catch {
    return false
  }
}

const configured = new WeakSet<Session>()

/**
 * Cài quyền + user agent cho session của một partition (gọi nhiều lần vẫn chỉ cài một lần).
 * `canGoFullScreen`: trang này có được chiếm cả màn hình không (tab nền thì không).
 */
export function setupAccountSession(
  ses: Session,
  appName: string,
  canGoFullScreen: (wc: WebContents) => boolean = () => true,
): void {
  if (configured.has(ses)) return
  configured.add(ses)
  ses.setPermissionRequestHandler((wc, permission, callback) => {
    callback(
      isPermissionAllowed(permission) && (permission !== 'fullscreen' || canGoFullScreen(wc)),
    )
  })
  ses.setPermissionCheckHandler((_wc, permission) => isPermissionAllowed(permission))
  ses.setDevicePermissionHandler(() => false)
  ses.setUserAgent(cleanUserAgent(ses.getUserAgent(), appName))
  // Trang đăng nhập Google: xưng Firefox (src/main/google-signin.ts).
  const signInUserAgent = firefoxIdentity(process.platform).userAgent
  ses.webRequest.onBeforeSendHeaders(
    { urls: [...GOOGLE_SIGNIN_HOSTS].map((host) => `https://${host}/*`) },
    (details, callback) => {
      const send = (): void =>
        callback({ requestHeaders: rewriteSignInHeaders(details.requestHeaders, signInUserAgent) })
      if (details.resourceType === 'mainFrame') {
        void admitSignIn(details).then((ok) => (ok ? send() : callback({ cancel: true })))
      } else send()
    },
  )
}

/** Phần session của Electron mà việc xóa dữ liệu cần. */
export interface ClearableSession {
  clearStorageData(): Promise<void>
  clearCache(): Promise<void>
  clearAuthCache(): Promise<void>
  /** Thư mục dữ liệu của partition (`Partitions/acc-<uid>`), null nếu partition không lưu đĩa. */
  readonly storagePath: string | null
}

export interface PartitionCleanerDeps {
  fromPartition(partition: string): ClearableSession
  /** Xóa thư mục và mọi thứ bên trong; ném lỗi nếu không xóa được (file đang mở trên Windows). */
  removeDir(path: string): Promise<void>
  log?(message: string, error?: unknown): void
}

/**
 * Xóa dữ liệu trang web (cookie, bộ nhớ trang, cache, đăng nhập) của tài khoản bị xóa vĩnh viễn.
 * Thư mục trên đĩa xóa ngay nếu được; còn sót (Windows giữ file đang mở) thì
 * `sweepOrphanPartitions` dọn ở lần mở app sau.
 */
export function createPartitionCleaner(deps: PartitionCleanerDeps): {
  clear(uids: string[]): Promise<void>
} {
  return {
    async clear(uids) {
      for (const uid of uids) {
        try {
          const ses = deps.fromPartition(partitionFor(uid))
          await ses.clearStorageData()
          await ses.clearCache()
          await ses.clearAuthCache()
          if (ses.storagePath) await deps.removeDir(ses.storagePath).catch(() => undefined)
        } catch (err) {
          deps.log?.(`clear partition failed`, err)
        }
      }
    },
  }
}

const PARTITION_DIR = /^acc-([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i

/**
 * Tên thư mục trong `Partitions/` cần xóa: thư mục tài khoản (`acc-<uid>`) mà uid không còn trong
 * dữ liệu (kể cả Thùng rác). Thư mục khác không đụng tới.
 */
export function orphanPartitionDirs(dirNames: string[], knownUids: Iterable<string>): string[] {
  const known = new Set([...knownUids].map((uid) => uid.toLowerCase()))
  return dirNames.filter((name) => {
    const m = PARTITION_DIR.exec(name)
    return m !== null && !known.has(m[1]!.toLowerCase())
  })
}
