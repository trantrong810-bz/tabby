// Trình duyệt "Trống" (main/blank-browsers.ts): nơi lưu, và chờ cookie chép xong trước khi tải trang.
// CHỈ CLAUDE sửa: chuyển phiên đăng nhập giữa các trình duyệt.
import { randomUUID } from 'node:crypto'
import type { Repository } from '../shared/repository-contract'
import { isGoogleSearch } from '../shared/type-match'
import type { CookieRecord } from '../shared/types'
import { BlankBrowsers } from './blank-browsers'
import type { PartitionCleaner } from './ipc/types'
import { partitionFor } from './partitions'

export interface BlankSetupDeps {
  settings: {
    get(key: string): string | null
    set(key: string, value: string): void
    delete(key: string): void
  }
  repo: Pick<Repository, 'listAccountTypes' | 'getAccount'>
  cookies(uid: string): Promise<CookieRecord[]>
  mirror(uid: string, records: CookieRecord[], site: string): Promise<void>
  cleaner: PartitionCleaner
  onChanged(): void
}

export interface BlankSetup {
  blanks: BlankBrowsers
  /** Chờ các lần chép cookie phải xong trước khi tải trang của phiên này. */
  ready(partition: string): Promise<void>
  /** Chỉ chờ lần chép cookie cuối sang tài khoản sắp mở. */
  copied(partition: string): Promise<void>
  /** Đã dựng lại phiên trước: chép nốt cookie của lần chạy trước. Gọi lại thì không làm gì. */
  settle(): void
  /** Vừa mở trình duyệt của tài khoản, trước khi tải trang. */
  opened(accountId: number, resumed: boolean): void
  /** Trình duyệt vừa bị đóng hẳn. */
  closed(browserId: number): void
  /** Lúc khởi động: bỏ trình duyệt rỗng; `keepNewTabs`: giữ tab mới còn ở Google. */
  dropUnused(keepNewTabs: boolean): void
}

export function setupBlanks(deps: BlankSetupDeps): BlankSetup {
  const { settings, repo } = deps
  // Chưa thuộc tài khoản nào, có partition riêng, giữ lại khi tắt app. Cũng nhớ các tab đã lưu thành tài
  // khoản khác ở trình duyệt của tài khoản.
  const blanks = new BlankBrowsers({
    read: () => settings.get('blankBrowsers'),
    write: (value) =>
      value === null ? settings.delete('blankBrowsers') : settings.set('blankBrowsers', value),
    types: () => repo.listAccountTypes(),
    accountUid: (accountId) => repo.getAccount(accountId)?.uid ?? null,
    cookies: (uid) => deps.cookies(uid),
    mirror: (uid, records, site) => deps.mirror(uid, records, site),
    onChanged: () => deps.onChanged(),
    newUid: randomUUID,
  })
  /** Lần chép cookie cuối sang tài khoản sắp mở (theo partition); trang chờ xong mới tải. */
  const lastCopies = new Map<string, Promise<void>>()
  // Lần trước tắt app khi tab đã lưu còn mở mà lần này không mở lại: chép cookie lần cuối trước khi tài
  // khoản nào được tải.
  let finish: () => void = () => undefined
  const settled = new Promise<void>((resolve) => {
    finish = resolve
  })
  let settling = false
  const remove = (id: number, uid: string): void => {
    void blanks.remove(id).then(() => deps.cleaner.clear([uid]))
  }
  return {
    blanks,
    copied: async (partition) => {
      await lastCopies.get(partition)
    },
    ready: async (partition) => {
      await settled
      await lastCopies.get(partition)
    },
    settle: () => {
      if (settling) return
      settling = true
      void blanks.settle().then(finish, finish)
    },
    opened: (id, resumed) => {
      const account = id > 0 ? repo.getAccount(id) : null
      if (!account) return
      void blanks.opened(id, account.typeId, resumed)
      if (blanks.locate(id) === null) return
      // Tài khoản được mở riêng: nhận cookie mới nhất từ trình duyệt đã lưu nó rồi mới tải trang.
      const partition = partitionFor(account.uid)
      const copy = blanks.detach(id).finally(() => lastCopies.delete(partition))
      lastCopies.set(partition, copy)
    },
    closed: (id) => {
      if (id > 0) void blanks.closed(id)
      const record = id < 0 ? blanks.get(id) : null
      if (record) remove(id, record.uid)
    },
    dropUnused: (keepNewTabs) => {
      for (const { id, uid, typeId, pages } of blanks.list())
        // Tab mới chưa dùng (còn ở Google) chỉ mở lại khi tiếp tục như lần trước.
        if (
          pages.length === 0 ||
          (!keepNewTabs && typeId === null && pages.every((page) => isGoogleSearch(page.url)))
        )
          remove(id, uid)
    },
  }
}
