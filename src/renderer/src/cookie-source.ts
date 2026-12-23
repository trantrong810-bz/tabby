// Nguồn dữ liệu của hộp Cookie (docs/plans/hop-cookie-chon-dong.md): cùng một hộp dùng cho cookie của
// tài khoản và cookie của một dòng sắp nhập.
import type {
  AccountImportRow,
  CookieExportFormat,
  CookieImportResult,
  CookieKey,
  CookieRecord,
} from '../../shared/types'

/** Một hàng trong hộp Cookie. */
export interface CookieItem extends CookieRecord {
  /** Không đổi trong lúc hộp mở (kể cả sau khi tải lại danh sách), để giữ hàng đang chọn. */
  id: number
  /** Lý do cookie sai, dạng `trường: lý do` của main; chỉ có ở dòng sắp nhập. */
  error?: string
}

export interface CookieSource {
  list(): Promise<CookieItem[]>
  /** `original` null = thêm mới. */
  save(cookie: CookieRecord, original: CookieItem | null): Promise<void>
  remove(items: readonly CookieItem[]): Promise<void>
  /** Hoàn tác lần xóa gần nhất; ném lỗi nếu có cookie không đặt lại được. */
  undoRemove(): Promise<void>
  importText(text: string): Promise<CookieImportResult>
  /** null = người dùng hủy hộp chọn file. */
  importFile(): Promise<CookieImportResult | null>
  /** Trả số cookie đã chép. */
  exportText(items: readonly CookieItem[], format: CookieExportFormat): Promise<number>
  /** null = người dùng hủy hộp lưu file. */
  exportFile(items: readonly CookieItem[], format: CookieExportFormat): Promise<number | null>
}

const cookieKey = (c: CookieKey): CookieKey => ({
  name: c.name,
  domain: c.domain,
  path: c.path,
  secure: c.secure,
})

/** Khóa giữ id hàng giữa các lần tải: tên + tên miền + đường dẫn. */
const idKey = (c: { name: string; domain: string; path: string }): string =>
  JSON.stringify([c.name, c.domain, c.path])

export function accountCookieSource(accountId: number): CookieSource {
  const ids = new Map<string, number>()
  let nextId = 1

  const idOf = (cookie: { name: string; domain: string; path: string }): number => {
    const key = idKey(cookie)
    let id = ids.get(key)
    if (id === undefined) {
      id = nextId
      nextId += 1
      ids.set(key, id)
    }
    return id
  }

  return {
    async list() {
      const cookies = await window.api.listCookies(accountId)
      return cookies.map((cookie) => ({ ...cookie, id: idOf(cookie) }))
    },
    async save(cookie, original) {
      const originalKey = original === null ? null : cookieKey(original)
      await window.api.saveCookie(accountId, cookie, originalKey)
      if (original !== null) {
        const oldKey = idKey(original)
        const newKey = idKey(cookie)
        if (newKey !== oldKey) {
          const id = ids.get(oldKey) ?? original.id
          ids.set(newKey, id)
          ids.delete(oldKey)
        }
      }
    },
    async remove(items) {
      await window.api.removeCookies(accountId, items.map(cookieKey))
    },
    async undoRemove() {
      const result = await window.api.undoRemoveCookies(accountId)
      if (result.failed > 0 || result.imported === 0) throw new Error('undo remove failed')
    },
    importText(text) {
      return window.api.importCookiesText(accountId, text)
    },
    importFile() {
      return window.api.importCookiesFile(accountId)
    },
    exportText(items, format) {
      return window.api.exportCookiesText(accountId, items.map(cookieKey), format)
    },
    exportFile(items, format) {
      return window.api.exportCookiesFile(accountId, items.map(cookieKey), format)
    },
  }
}

export function importRowCookieSource(
  sessionId: string,
  index: number,
  onRows: (rows: AccountImportRow[]) => void,
): CookieSource {
  const idsOf = (items: readonly CookieItem[]): number[] => items.map((item) => item.id)

  return {
    list() {
      return window.api.getAccountImportCookies(sessionId, index)
    },
    async save(cookie, original) {
      const edit = await window.api.saveAccountImportCookie(
        sessionId,
        index,
        cookie,
        original === null ? null : original.id,
      )
      onRows(edit.rows)
    },
    async remove(items) {
      const edit = await window.api.removeAccountImportCookies(sessionId, index, idsOf(items))
      onRows(edit.rows)
    },
    async undoRemove() {
      const edit = await window.api.undoRemoveAccountImportCookies(sessionId, index)
      onRows(edit.rows)
    },
    async importText(text) {
      const result = await window.api.importAccountImportCookiesText(sessionId, index, text)
      onRows(result.rows)
      return { imported: result.imported, failed: 0 }
    },
    async importFile() {
      const result = await window.api.importAccountImportCookiesFile(sessionId, index)
      if (result === null) return null
      onRows(result.rows)
      return { imported: result.imported, failed: 0 }
    },
    exportText(items, format) {
      return window.api.exportAccountImportCookiesText(sessionId, index, idsOf(items), format)
    },
    exportFile(items, format) {
      return window.api.exportAccountImportCookiesFile(sessionId, index, idsOf(items), format)
    },
  }
}
