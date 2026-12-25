// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { MAX_IMPORT_COOKIES } from '../../shared/cookies'
import type { CookieRecord } from '../../shared/types'
import { createCookieDraft } from './cookie-draft'
import { createMockApi } from './test-api'
import { cookieItem } from './test-cookies'

const record = (n: number, patch: Partial<CookieRecord> = {}): CookieRecord => {
  const { id, ...rest } = cookieItem(n, patch)
  void id
  return rest
}
const json = (...cookies: CookieRecord[]): string => JSON.stringify(cookies)

describe('createCookieDraft', () => {
  const onCount = vi.fn()
  const setup = () => createCookieDraft(onCount)
  const names = async (d: ReturnType<typeof setup>) => (await d.source.list()).map((c) => c.name)

  beforeEach(() => {
    onCount.mockClear()
    window.api = createMockApi()
  })

  it('imports pasted cookies, a later one with the same key wins', async () => {
    const d = setup()
    expect(await d.source.importText(json(record(1), record(2)))).toEqual({
      imported: 2,
      failed: 0,
    })
    expect(onCount).toHaveBeenLastCalledWith(2)
    const before = await d.source.list()
    await d.source.importText(json(record(1, { value: 'new1' }), record(3)))
    const after = await d.source.list()
    expect(after.map((c) => [c.name, c.value])).toEqual([
      ['c1', 'new1'],
      ['c2', 'v2'],
      ['c3', 'v3'],
    ])
    expect(after[0]?.id).toBe(before[0]?.id)
    expect(onCount).toHaveBeenLastCalledWith(3)
    expect(d.cookies()[0]).toEqual(record(1, { value: 'new1' }))
  })

  it('adds, edits in place and rejects a wrong cookie', async () => {
    const d = setup()
    await d.source.save(record(1), null)
    await d.source.save(record(2), null)
    const [first] = await d.source.list()
    if (!first) throw new Error('no cookie')
    await d.source.save({ ...first, name: 'x' }, first)
    const list = await d.source.list()
    expect(list.map((c) => c.name)).toEqual(['x', 'c2'])
    expect(list[0]?.id).toBe(first.id)
    expect(d.cookies().some((c) => 'id' in c)).toBe(false)
    // Đổi tên trùng cookie khác: chỉ còn một.
    await d.source.save(record(2, { value: 'z' }), list[0] ?? null)
    expect((await d.source.list()).map((c) => [c.id, c.name, c.value])).toEqual([
      [first.id, 'c2', 'z'],
    ])
    await expect(d.source.save(record(9, { name: '' }), null)).rejects.toThrow()
    expect(await names(d)).toEqual(['c2'])
  })

  it('removes and undoes at the same places', async () => {
    const d = setup()
    await expect(d.source.undoRemove()).rejects.toThrow()
    await d.source.importText(json(record(1), record(2), record(3)))
    const list = await d.source.list()
    await d.source.remove([list[0], list[2]].filter((c) => c !== undefined))
    expect(await names(d)).toEqual(['c2'])
    expect(onCount).toHaveBeenLastCalledWith(1)
    await d.source.undoRemove()
    expect(await d.source.list()).toEqual(list)
    expect(onCount).toHaveBeenLastCalledWith(3)
  })

  it('reads a file through main; cancelling changes nothing', async () => {
    const d = setup()
    expect(await d.source.importFile()).toBeNull()
    expect(onCount).not.toHaveBeenCalled()
    vi.mocked(window.api.pickCookieFile).mockResolvedValue([record(1)])
    expect(await d.source.importFile()).toEqual({ imported: 1, failed: 0 })
    expect(await names(d)).toEqual(['c1'])
  })

  it('exports only the given cookies', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
    const d = setup()
    await d.source.importText(json(record(1), record(2)))
    const second = (await d.source.list()).slice(1)
    expect(await d.source.exportText(second, 'header')).toBe(1)
    expect(writeText).toHaveBeenCalledWith('Cookie: c2=v2')
    vi.mocked(window.api.saveCookieRecordsFile).mockResolvedValue(1)
    expect(await d.source.exportFile(second, 'json')).toBe(1)
    expect(window.api.saveCookieRecordsFile).toHaveBeenCalledWith([record(2)], 'json')
  })

  it('keeps the limit on the total', async () => {
    const d = setup()
    const many = Array.from({ length: MAX_IMPORT_COOKIES }, (_, i) => record(i + 1))
    vi.mocked(window.api.pickCookieFile).mockResolvedValue(many)
    await d.source.importFile()
    await expect(d.source.importText(json(record(99_999)))).rejects.toThrow()
    expect(d.cookies()).toHaveLength(MAX_IMPORT_COOKIES)
  })
})
