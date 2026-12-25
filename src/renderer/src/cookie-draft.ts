// Cookie của tài khoản sắp tạo (hộp Thêm tài khoản): giữ trong bộ nhớ, chỉ ghi vào tài khoản khi bấm Lưu.
import {
  MAX_IMPORT_COOKIES,
  cookieId,
  formatCookies,
  parseCookieImport,
  validateCookieRecord,
} from '../../shared/cookies'
import type { CookieImportResult, CookieRecord } from '../../shared/types'
import type { CookieItem, CookieSource } from './cookie-source'

export interface CookieDraft {
  source: CookieSource
  /** Bản ghi để nhập vào tài khoản. */
  cookies(): CookieRecord[]
}

interface RemovedItem {
  index: number
  item: CookieItem
}

const toRecord = (item: CookieItem): CookieRecord => {
  const record: CookieRecord = {
    name: item.name,
    value: item.value,
    domain: item.domain,
    hostOnly: item.hostOnly,
    path: item.path,
    secure: item.secure,
    httpOnly: item.httpOnly,
    sameSite: item.sameSite,
    session: item.session,
  }
  if (item.expirationDate !== undefined) record.expirationDate = item.expirationDate
  return record
}

const mergeRecords = (
  base: readonly CookieItem[],
  records: readonly CookieRecord[],
  startId: number,
): { items: CookieItem[]; nextId: number } => {
  const merged = base.slice()
  const indexByKey = new Map<string, number>()
  merged.forEach((item, index) => indexByKey.set(cookieId(item), index))
  let nextId = startId
  for (const record of records) {
    const key = cookieId(record)
    const existingIndex = indexByKey.get(key)
    if (existingIndex !== undefined) {
      const existing = merged[existingIndex]
      if (existing !== undefined) merged[existingIndex] = { ...record, id: existing.id }
      continue
    }
    indexByKey.set(key, merged.length)
    merged.push({ ...record, id: nextId })
    nextId += 1
  }
  return { items: merged, nextId }
}

/** Chạy ngay, trả promise (lỗi thành promise bị từ chối) như các nguồn cookie khác. */
const settle = <T>(run: () => T): Promise<T> =>
  new Promise((resolve) => {
    resolve(run())
  })

export function createCookieDraft(onCount: (count: number) => void): CookieDraft {
  let items: CookieItem[] = []
  let nextId = 1
  const removedStack: RemovedItem[][] = []

  const importRecords = (records: readonly CookieRecord[]): CookieImportResult => {
    if (records.length > MAX_IMPORT_COOKIES) throw new Error('too many cookies')
    const merged = mergeRecords(items, records, nextId)
    if (merged.items.length > MAX_IMPORT_COOKIES) throw new Error('too many cookies')
    items = merged.items
    nextId = merged.nextId
    onCount(items.length)
    return { imported: records.length, failed: 0 }
  }

  const source: CookieSource = {
    list: () => settle(() => items.map((item) => ({ ...item }))),
    save: (cookie, original) =>
      settle(() => {
        const record = validateCookieRecord(cookie)
        const key = cookieId(record)
        if (original === null) {
          const merged = mergeRecords(items, [record], nextId)
          items = merged.items
          nextId = merged.nextId
        } else {
          const index = items.findIndex((item) => item.id === original.id)
          if (index === -1) {
            const merged = mergeRecords(items, [record], nextId)
            items = merged.items
            nextId = merged.nextId
          } else {
            const current = items[index]
            if (current === undefined) throw new Error('cookie is missing')
            const id = current.id
            items = items
              .map((item, i) => (i === index ? { ...record, id } : item))
              .filter((item) => item.id === id || cookieId(item) !== key)
          }
        }
        onCount(items.length)
      }),
    remove: (toRemove) =>
      settle(() => {
        const ids = new Set(toRemove.map((item) => item.id))
        const removed: RemovedItem[] = []
        const remaining: CookieItem[] = []
        items.forEach((item, index) => {
          if (ids.has(item.id)) removed.push({ index, item })
          else remaining.push(item)
        })
        if (removed.length === 0) return
        removedStack.push(removed)
        items = remaining
        onCount(items.length)
      }),
    undoRemove: () =>
      settle(() => {
        const batch = removedStack.pop()
        if (batch === undefined) throw new Error('nothing to undo')
        const next = items.slice()
        const keys = new Set(next.map((item) => cookieId(item)))
        let restored = 0
        for (const { index, item } of batch) {
          const key = cookieId(item)
          if (keys.has(key)) continue
          next.splice(Math.min(index, next.length), 0, item)
          keys.add(key)
          restored += 1
        }
        if (restored === 0) return
        items = next
        onCount(items.length)
      }),
    importText: (text) => settle(() => importRecords(parseCookieImport(text))),
    async importFile() {
      const records = await window.api.pickCookieFile()
      if (records === null) return null
      return importRecords(records)
    },
    async exportText(toExport, format) {
      const records = toExport.map(toRecord)
      await navigator.clipboard.writeText(formatCookies(records, format))
      return records.length
    },
    async exportFile(toExport, format) {
      const records = toExport.map(toRecord)
      return window.api.saveCookieRecordsFile(records, format)
    },
  }

  return {
    source,
    cookies: () => items.map(toRecord),
  }
}
