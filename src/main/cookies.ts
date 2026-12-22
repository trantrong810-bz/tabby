// Cookie của tài khoản. Reader (màn Quản lý tài khoản): chỉ đếm, hoặc main tự ghi vào clipboard.
// Editor (hộp Cookie trên tab, chủ dự án duyệt 2026-12-21): giao diện xem, sửa, nhập, xuất được giá
// trị cookie của đúng tài khoản đang mở. Không ghi log giá trị, MCP không có tool cookie.
import type { Cookie, CookiesGetFilter, CookiesSetDetails } from 'electron'
import {
  belongsToSite,
  cookieSiteOf,
  filterCookiesBySites,
  filterCookiesByText,
  toCookieHeader,
  toCookieJson,
  toNetscape,
} from '../shared/cookies'
import type {
  CookieExportFormat,
  CookieFormat,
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
      format: CookieFormat,
    ): Promise<{ text: string; count: number }> {
      if (format === 'json') {
        const list = await siteCookies(uid, homeUrl)
        return { text: toCookieJson(list), count: list.length }
      }
      const list = await deps.fromPartition(partitionFor(uid)).cookies.get({ url: homeUrl })
      return { text: toCookieHeader(list), count: list.length }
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

/** `records`/`key` đã qua validateCookieRecord / validateCookieKey (shared/cookies.ts). */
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
    async remove(uid: string, key: CookieKey): Promise<void> {
      await jar(uid).remove(cookieUrl(key), key.name)
    },
    async importRecords(uid: string, records: CookieRecord[]): Promise<CookieImportResult> {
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
    },
    async exportText(
      uid: string,
      sites: string[] | null,
      format: CookieExportFormat,
      query = '',
    ): Promise<{ text: string; count: number }> {
      const picked = filterCookiesByText(filterCookiesBySites(await list(uid), sites), query)
      const text =
        format === 'json'
          ? toCookieJson(picked)
          : format === 'netscape'
            ? toNetscape(picked)
            : toCookieHeader(picked)
      return { text, count: picked.length }
    },
  }
}
