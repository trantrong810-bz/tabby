// Phiên (session) của các trình duyệt: cài quyền và tải file, cookie ghi xuống đĩa, chép cookie.
// CHỈ CLAUDE sửa: quyền của trang web và cookie đăng nhập.
import { session, type Session, type WebContents } from 'electron'
import type { CookieRecord } from '../shared/types'
import type { BrowserLookup } from './browser-lookup'
import { createCookieFlusher } from './cookie-flush'
import { createCookieEditor, createCookieReader } from './cookies'
import { partitionFor, setupAccountSession } from './partitions'

export interface BrowserSessionsDeps {
  appName: string
  browsers(): Pick<BrowserLookup, 'ofPartition' | 'resolve'>
  canGoFullScreen(wc: WebContents): boolean
  /** Tải file của phiên này vào danh sách tải. */
  attachDownloads(ses: Session, partition: string): void
  /** Cookie của trình duyệt này vừa đổi: chép sang nơi khác cùng giữ tài khoản. */
  syncBlanks(browserId: number): void
  /** Cookie của tài khoản vừa đổi: xem còn đăng nhập không. */
  signInsChanged(accountId: number): void
  publishCount(accountId: number, count: number): void
}

export interface BrowserSessions {
  editor: ReturnType<typeof createCookieEditor>
  reader: ReturnType<typeof createCookieReader>
  /** Cài quyền, tải file, lưu cookie cho phiên của tài khoản; gọi trước khi tạo trang nào của nó. */
  setup(partition: string): void
  /** Phiên này của tài khoản nào (popup, yêu cầu đăng nhập proxy). */
  partitionOf(ses: Session): string | undefined
  /** Chép cookie sang tài khoản không mở. */
  mirror(uid: string, records: CookieRecord[], site: string): Promise<void>
  stop(): void
}

export function createBrowserSessions(deps: BrowserSessionsDeps): BrowserSessions {
  const watched = new WeakSet<Session>()
  const partitions = new WeakMap<Session, string>()
  /** Nghe cookie đổi ở mỗi phiên một lần, kể cả phiên chỉ được mở để nhập hay sửa cookie. */
  const watchCookies = (partition: string): Session => {
    const ses = session.fromPartition(partition)
    if (!watched.has(ses)) {
      watched.add(ses)
      ses.cookies.on('changed', () => flusher.changed(partition))
    }
    return ses
  }
  const editor = createCookieEditor({ fromPartition: watchCookies })
  const reader = createCookieReader({
    fromPartition: (partition) => session.fromPartition(partition),
  })
  // Cookie của tài khoản đang mở: ghi xuống đĩa vài giây sau khi đổi (app tắt đột ngột vẫn còn đăng
  // nhập), rồi báo số cookie mới cho cột Cookie ở màn Quản lý tài khoản.
  const flusher = createCookieFlusher({
    flush: (partition) => session.fromPartition(partition).cookies.flushStore(),
    onFlushed: (partition) => {
      const browser = deps.browsers().ofPartition(partition)
      if (!browser) return
      if (browser.id < 0) {
        deps.syncBlanks(browser.id)
        return
      }
      const home = deps.browsers().resolve(browser.id)
      if (!home) return
      deps.syncBlanks(browser.id)
      deps.signInsChanged(browser.id)
      void reader.count(home.uid, home.homeUrl).then(
        (count) => deps.publishCount(browser.id, count),
        () => undefined,
      )
    },
  })
  return {
    editor,
    reader,
    setup: (partition) => {
      const ses = watchCookies(partition)
      partitions.set(ses, partition)
      setupAccountSession(ses, deps.appName, (wc) => deps.canGoFullScreen(wc))
      deps.attachDownloads(ses, partition)
    },
    partitionOf: (ses) => partitions.get(ses),
    mirror: async (uid, records, site) => {
      await editor.mirror(uid, records, site)
      // Tài khoản không mở nên không có ai nghe cookie đổi: tự hẹn ghi xuống đĩa và đếm lại.
      flusher.changed(partitionFor(uid))
    },
    stop: () => flusher.stop(),
  }
}
