// Cookie của tài khoản. Reader (màn Quản lý tài khoản): chỉ đếm, hoặc main tự ghi vào clipboard.
// Editor (hộp Cookie trên tab, chủ dự án duyệt 2026-12-21): giao diện xem, sửa, nhập, xuất được giá
// trị cookie của đúng tài khoản đang mở. Không ghi log giá trị, MCP không có tool cookie.
import type { Cookie, CookiesGetFilter, CookiesSetDetails } from 'electron'
import { belongsToSite, cookieSiteOf, cookieId, formatCookies } from '../shared/cookies'
import type {
  CookieExportFormat,
  CookieImportResult,
  CookieKey,
  CookieRecord,
  CookieSameSite,
} from '../shared/types'
import { partitionFor } from './partitions'

export { belongsToSite, cookieSiteOf, toCookieHeader, toCookieJson } from '../shared/cookies'

export interface CookieReaderDeps {
  fromPartition(partition: string): {
    cookies: { get(filter: CookiesGetFilter): Promise<Cookie[]> }
  }
}

export function createCookieReader(deps: CookieReaderDeps) {
  const siteCookies = async (uid: string, homeUrl: string): Promise<Cookie[]> => {
    const site = cookieSiteOf(homeUrl)
    const all = await deps.fromPartition(partitionFor(uid)).cookies.get({})
    return all.filter((c) => belongsToSite(c.domain ?? '', site))
  }
  return {
    async count(uid: string, homeUrl: string): Promise<number> {
      return (await siteCookies(uid, homeUrl)).length
    },
    async read(
      uid: string,
      homeUrl: string,
      format: CookieExportFormat,
    ): Promise<{ text: string; count: number }> {
      // Dạng header là đúng những cookie trình duyệt gửi tới trang chủ.
      const list =
        format === 'header'
          ? await deps.fromPartition(partitionFor(uid)).cookies.get({ url: homeUrl })
          : await siteCookies(uid, homeUrl)
      return { text: formatCookies(list, format), count: list.length }
    },
  }
}

export interface CookieEditorDeps {
  fromPartition(partition: string): {
    cookies: {
      get(filter: CookiesGetFilter): Promise<Cookie[]>
      set(details: CookiesSetDetails): Promise<void>
      remove(url: string, name: string): Promise<void>
    }
  }
}

const SAME_SITES: readonly CookieSameSite[] = ['unspecified', 'no_restriction', 'lax', 'strict']

function toRecord(c: Cookie): CookieRecord {
  const domain = c.domain ?? ''
  const session = c.session ?? c.expirationDate === undefined
  const out: CookieRecord = {
    name: c.name,
    value: c.value,
    domain,
    hostOnly: c.hostOnly ?? !domain.startsWith('.'),
    path: c.path ?? '/',
    secure: c.secure ?? false,
    httpOnly: c.httpOnly ?? false,
    sameSite: SAME_SITES.includes(c.sameSite) ? c.sameSite : 'unspecified',
    session,
  }
  if (!session && c.expirationDate !== undefined) out.expirationDate = c.expirationDate
  return out
}

/** Địa chỉ dùng để đặt/xóa cookie: giao thức theo cờ Secure, tên miền bỏ dấu chấm đầu. */
function cookieUrl(c: { domain: string; path: string; secure: boolean }): string {
  return `${c.secure ? 'https' : 'http'}://${c.domain.replace(/^\./, '')}${c.path}`
}

/** `records`, `keys` đã qua kiểm tra ở shared/cookies.ts. */
export function createCookieEditor(deps: CookieEditorDeps) {
  const jar = (uid: string) => deps.fromPartition(partitionFor(uid)).cookies
  const list = async (uid: string): Promise<CookieRecord[]> =>
    (await jar(uid).get({}))
      .map(toRecord)
      .sort(
        (a, b) =>
          a.domain.replace(/^\./, '').localeCompare(b.domain.replace(/^\./, '')) ||
          a.name.localeCompare(b.name) ||
          a.path.localeCompare(b.path),
      )
  const set = (uid: string, r: CookieRecord): Promise<void> => {
    const details: CookiesSetDetails = {
      url: cookieUrl(r),
      name: r.name,
      value: r.value,
      ...(r.hostOnly ? {} : { domain: r.domain }),
      path: r.path,
      secure: r.secure,
      httpOnly: r.httpOnly,
      sameSite: r.sameSite,
      ...(r.session || r.expirationDate === undefined ? {} : { expirationDate: r.expirationDate }),
    }
    return jar(uid).set(details)
  }
  const setAll = async (uid: string, records: CookieRecord[]): Promise<CookieImportResult> => {
    let imported = 0
    let failed = 0
    for (const r of records) {
      try {
        await set(uid, r)
        imported++
      } catch {
        failed++
      }
    }
    return { imported, failed }
  }
  /** Các cookie `keys` đang có trong phiên, đúng thứ tự giao diện gửi. */
  const pick = async (uid: string, keys: CookieKey[]): Promise<CookieRecord[]> => {
    const byId = new Map((await list(uid)).map((c) => [cookieId(c), c]))
    return keys.flatMap((key) => byId.get(cookieId(key)) ?? [])
  }
  let removed: { uid: string; records: CookieRecord[] } | null = null
  return {
    list,
    /** `original` = cookie trước khi sửa; đổi tên/tên miền/đường dẫn thì xóa cookie cũ. */
    async save(uid: string, record: CookieRecord, original: CookieKey | null): Promise<void> {
      if (
        original &&
        (original.name !== record.name ||
          original.domain !== record.domain ||
          original.path !== record.path)
      )
        await jar(uid).remove(cookieUrl(original), original.name)
      await set(uid, record)
    },
    /** Xóa các cookie `keys` còn trong phiên, giữ bản gốc để hoàn tác; trả số cookie đã xóa. */
    async remove(uid: string, keys: CookieKey[]): Promise<number> {
      const found = await pick(uid, keys)
      for (const c of found) await jar(uid).remove(cookieUrl(c), c.name)
      if (found.length > 0) removed = { uid, records: found }
      return found.length
    },
    /** Đặt lại cookie của lần xóa gần nhất, nếu lần đó là của tài khoản này. */
    async undoRemove(uid: string): Promise<CookieImportResult> {
      if (removed?.uid !== uid) return { imported: 0, failed: 0 }
      const { records } = removed
      removed = null
      return setAll(uid, records)
    },
    /** Khóa app: không giữ giá trị cookie đã xóa trong bộ nhớ nữa. */
    forgetRemoved(): void {
      removed = null
    },
    importRecords: setAll,
    /**
     * Làm cookie của `site` trong phiên này giống hệt `records` (tài khoản lưu từ trình duyệt "Trống"
     * nhận đăng nhập mới): đặt cookie khác đi, xóa cookie không còn. Cookie ngoài `site` không đụng tới.
     */
    async mirror(uid: string, records: CookieRecord[], site: string): Promise<void> {
      const wanted = new Map(
        records.filter((r) => belongsToSite(r.domain, site)).map((r) => [cookieId(r), r]),
      )
      const own = (await list(uid)).filter((c) => belongsToSite(c.domain, site))
      const now = new Map(own.map((c) => [cookieId(c), JSON.stringify(c)]))
      for (const c of own) if (!wanted.has(cookieId(c))) await jar(uid).remove(cookieUrl(c), c.name)
      await setAll(
        uid,
        [...wanted].filter(([id, r]) => now.get(id) !== JSON.stringify(r)).map(([, r]) => r),
      )
    },
    async exportText(
      uid: string,
      keys: CookieKey[],
      format: CookieExportFormat,
    ): Promise<{ text: string; count: number }> {
      const picked = await pick(uid, keys)
      return { text: formatCookies(picked, format), count: picked.length }
    },
  }
}
