import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccountImportCookieEdit, CookieRecord } from '../../shared/types'
import { accountCookieSource, importRowCookieSource, type CookieItem } from './cookie-source'
import { createMockApi } from './test-api'
import { cookieItem } from './test-cookies'

const record = (item: CookieItem): CookieRecord => {
  const copy: Partial<CookieItem> = { ...item }
  delete copy.id
  return copy as CookieRecord
}
const key = (item: CookieItem) => ({
  name: item.name,
  domain: item.domain,
  path: item.path,
  secure: item.secure,
})
const a = record(cookieItem(1, { name: 'a' }))
const b = record(cookieItem(1, { name: 'b' }))

beforeEach(() => {
  window.api = createMockApi()
})

describe('accountCookieSource', () => {
  it('keeps the id of a cookie across reloads, also after it was renamed', async () => {
    const source = accountCookieSource(7)
    vi.mocked(window.api.listCookies).mockResolvedValueOnce([a, b])
    const first = await source.list()
    expect(new Set(first.map((c) => c.id)).size).toBe(2)
    vi.mocked(window.api.listCookies).mockResolvedValueOnce([b])
    expect(await source.list()).toEqual([first[1]])
    const renamed = { ...b, name: 'z' }
    await source.save(renamed, first[1]!)
    expect(window.api.saveCookie).toHaveBeenCalledWith(7, renamed, key(first[1]!))
    vi.mocked(window.api.listCookies).mockResolvedValueOnce([renamed])
    expect((await source.list())[0]!.id).toBe(first[1]!.id)
    await source.save(a, null)
    expect(window.api.saveCookie).toHaveBeenLastCalledWith(7, a, null)
  })

  it('removes, undoes, imports and exports through the account channels', async () => {
    const source = accountCookieSource(7)
    const list = [cookieItem(1), cookieItem(2)]
    await source.remove(list)
    expect(window.api.removeCookies).toHaveBeenCalledWith(7, list.map(key))
    await source.undoRemove()
    expect(window.api.undoRemoveCookies).toHaveBeenCalledWith(7)
    vi.mocked(window.api.importCookiesText).mockResolvedValue({ imported: 2, failed: 1 })
    expect(await source.importText('x')).toEqual({ imported: 2, failed: 1 })
    expect(await source.importFile()).toBeNull()
    vi.mocked(window.api.exportCookiesText).mockResolvedValue(2)
    expect(await source.exportText(list, 'json')).toBe(2)
    expect(window.api.exportCookiesText).toHaveBeenCalledWith(7, list.map(key), 'json')
    await source.exportFile(list, 'netscape')
    expect(window.api.exportCookiesFile).toHaveBeenCalledWith(7, list.map(key), 'netscape')
  })

  it('fails the undo when some cookie could not be put back', async () => {
    const source = accountCookieSource(7)
    vi.mocked(window.api.undoRemoveCookies).mockResolvedValue({ imported: 1, failed: 1 })
    await expect(source.undoRemove()).rejects.toThrow()
    vi.mocked(window.api.undoRemoveCookies).mockResolvedValue({ imported: 0, failed: 0 })
    await expect(source.undoRemove()).rejects.toThrow()
  })
})

describe('importRowCookieSource', () => {
  it('sends every change to the import session and hands back the checked rows', async () => {
    const rows = [{ index: 3 }] as unknown as AccountImportCookieEdit['rows']
    const edit = { cookies: [], rows }
    const onRows = vi.fn()
    const source = importRowCookieSource('s1', 3, onRows)
    const item = cookieItem(5)
    vi.mocked(window.api.getAccountImportCookies).mockResolvedValue([item])
    expect(await source.list()).toEqual([item])
    expect(onRows).not.toHaveBeenCalled()

    vi.mocked(window.api.saveAccountImportCookie).mockResolvedValue(edit)
    await source.save(a, item)
    expect(window.api.saveAccountImportCookie).toHaveBeenCalledWith('s1', 3, a, 5)
    await source.save(a, null)
    expect(window.api.saveAccountImportCookie).toHaveBeenLastCalledWith('s1', 3, a, null)
    vi.mocked(window.api.removeAccountImportCookies).mockResolvedValue(edit)
    await source.remove([item, cookieItem(6)])
    expect(window.api.removeAccountImportCookies).toHaveBeenCalledWith('s1', 3, [5, 6])
    vi.mocked(window.api.undoRemoveAccountImportCookies).mockResolvedValue(edit)
    await source.undoRemove()
    vi.mocked(window.api.importAccountImportCookiesText).mockResolvedValue({ ...edit, imported: 4 })
    expect(await source.importText('x')).toEqual({ imported: 4, failed: 0 })
    expect(onRows).toHaveBeenCalledTimes(5)
    expect(onRows).toHaveBeenCalledWith(rows)
    expect(await source.importFile()).toBeNull()
    expect(onRows).toHaveBeenCalledTimes(5)
    vi.mocked(window.api.exportAccountImportCookiesText).mockResolvedValue(1)
    expect(await source.exportText([item], 'header')).toBe(1)
    expect(window.api.exportAccountImportCookiesText).toHaveBeenCalledWith('s1', 3, [5], 'header')
    expect(await source.exportFile([item], 'json')).toBeNull()
    expect(window.api.exportAccountImportCookiesFile).toHaveBeenCalledWith('s1', 3, [5], 'json')
  })
})
