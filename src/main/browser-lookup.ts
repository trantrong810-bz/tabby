// Tra trình duyệt theo id hoặc theo partition: tài khoản (id dương) và trình duyệt "Trống" (id âm).
import { NotFoundError } from '../shared/ipc-contract'
import type { Repository } from '../shared/repository-contract'
import { partitionFor, uidOfPartition } from './partitions'
import { NEW_TAB_URL } from './tabs'

export interface BrowserLookup {
  /** Phiên của trình duyệt; null nếu không có. */
  uid(browserId: number): string | null
  /** Như `uid`, ném NotFoundError nếu không có. */
  uidOf(browserId: number): string
  /** Phiên và trang chủ; null nếu không có, hoặc loại của nó đã xóa. */
  resolve(browserId: number): { uid: string; homeUrl: string } | null
  /** Trình duyệt có partition này. */
  ofPartition(partition: string): { id: number } | null
}

/** Phần của `BlankBrowsers` cần để tra. */
interface Blanks {
  get(id: number): { id: number; uid: string; typeId: number | null } | null
  list(): { id: number; uid: string }[]
}

export function createBrowserLookup(
  repo: Pick<Repository, 'getAccount' | 'getAccountByUid' | 'getAccountType'>,
  blanks: Blanks,
): BrowserLookup {
  const find = (browserId: number): { uid: string; typeId: number | null } | null =>
    browserId < 0 ? blanks.get(browserId) : repo.getAccount(browserId)
  const uid = (browserId: number): string | null => find(browserId)?.uid ?? null
  return {
    uid,
    uidOf(browserId) {
      const found = uid(browserId)
      if (found === null) throw new NotFoundError()
      return found
    },
    resolve(browserId) {
      const found = find(browserId)
      if (!found) return null
      if (found.typeId === null) return { uid: found.uid, homeUrl: NEW_TAB_URL }
      const type = repo.getAccountType(found.typeId)
      return type ? { uid: found.uid, homeUrl: type.homeUrl } : null
    },
    ofPartition: (partition) =>
      repo.getAccountByUid(uidOfPartition(partition)) ??
      blanks.list().find((record) => partitionFor(record.uid) === partition) ??
      null,
  }
}
