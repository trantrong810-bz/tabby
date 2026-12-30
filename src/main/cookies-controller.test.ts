import { describe, expect, it, vi } from 'vitest'
import { NotFoundError } from '../shared/ipc-contract'
import type { CookieRecord } from '../shared/types'
import { createCookiesController, type CookiesControllerDeps } from './cookies-controller'

const COOKIE = { name: 'a', value: '1', domain: '.t.test', path: '/' } as CookieRecord
const text = { text: 'a=1', count: 1 }

function setup() {
  const saved: { name: string; content: string }[] = []
  const state = { picked: null as string | null, canceled: false }
  const reader = { count: vi.fn(), read: vi.fn().mockResolvedValue(text) }
  const editor = {
    list: vi.fn().mockResolvedValue([COOKIE]),
    save: vi.fn(),
    remove: vi.fn(),
    undoRemove: vi.fn(),
    importRecords: vi.fn().mockResolvedValue({ imported: 1 }),
    exportText: vi.fn().mockResolvedValue(text),
  }
  const copy = vi.fn()
  const readText = vi.fn(() => Promise.resolve(state.picked))
  const uid = (id: number) => (id === 1 ? 'u1' : id === -1 ? 'blank' : null)
  const uidOf = (id: number) => {
    const found = uid(id)
    if (found === null) throw new NotFoundError()
    return found
  }
  const cookies = createCookiesController({
    repo: {
      getAccountType: (id: number) => (id === 1 ? { id, homeUrl: 'https://t.test/' } : null),
      listAccounts: () => [
        { id: 1, uid: 'u1' },
        { id: 2, uid: 'u2' },
      ],
    },
    browsers: {
      uid,
      uidOf,
      resolve: (id: number) =>
        uid(id) === null ? null : { uid: uidOf(id), homeUrl: 'https://t.test/' },
      ofPartition: () => null,
    },
    reader,
    editor,
    files: {
      readText,
      saveText: async (name: string, _filter: unknown, content: () => string | Promise<string>) => {
        if (state.canceled) return null
        saved.push({ name, content: await content() })
        return `/docs/${name}`
      },
    },
    copy,
  } as unknown as CookiesControllerDeps)
  return { cookies, reader, editor, copy, saved, state, readText }
}

describe('cookies controller', () => {
  it('counts every account of the type, 0 when one cannot be read', async () => {
    const { cookies, reader } = setup()
    reader.count.mockResolvedValueOnce(4).mockRejectedValueOnce(new Error('busy'))
    expect(await cookies.counts(1)).toEqual({ 1: 4, 2: 0 })
    await expect(cookies.counts(9)).rejects.toThrow(NotFoundError)
  })

  it('copies the cookies of the home page, only for accounts', async () => {
    const { cookies, reader, copy } = setup()
    expect(await cookies.copy(1, 'json')).toBe(1)
    expect(reader.read).toHaveBeenCalledWith('u1', 'https://t.test/', 'json')
    expect(copy).toHaveBeenCalledWith('a=1')
    for (const id of [-1, 9]) await expect(cookies.copy(id, 'json')).rejects.toThrow(NotFoundError)
    await expect(cookies.copyToFile(-1, 'json')).rejects.toThrow(NotFoundError)
  })

  it('reads cookies only after a place to save is chosen', async () => {
    const { cookies, reader, editor, saved, state } = setup()
    expect(await cookies.copyToFile(1, 'netscape')).toBe(1)
    expect(await cookies.exportFile(-1, [], 'json')).toBe(1)
    expect(saved).toEqual([
      { name: 'tabby-cookies-1.txt', content: 'a=1' },
      { name: 'tabby-cookies--1.json', content: 'a=1' },
    ])
    state.canceled = true
    reader.read.mockClear()
    editor.exportText.mockClear()
    expect(await cookies.copyToFile(1, 'json')).toBeNull()
    expect(await cookies.exportFile(1, [], 'json')).toBeNull()
    expect(reader.read).not.toHaveBeenCalled()
    expect(editor.exportText).not.toHaveBeenCalled()
  })

  it('imports a file into an existing browser, nothing when canceled', async () => {
    const { cookies, editor, state, readText } = setup()
    expect(await cookies.importFile(1)).toBeNull()
    state.picked = JSON.stringify([COOKIE])
    expect(await cookies.importFile(-1)).toEqual({ imported: 1 })
    expect(editor.importRecords).toHaveBeenCalledWith('blank', [
      expect.objectContaining({ name: 'a', value: '1' }),
    ])
    expect(readText).toHaveBeenLastCalledWith(expect.anything(), 2)
    readText.mockClear()
    await expect(cookies.importFile(9)).rejects.toThrow(NotFoundError)
    expect(readText).not.toHaveBeenCalled()
  })

  it('refuses unknown browsers everywhere', async () => {
    const { cookies } = setup()
    for (const run of [
      () => cookies.list(9),
      () => cookies.save(9, COOKIE, null),
      () => cookies.remove(9, []),
      () => cookies.undoRemove(9),
      () => cookies.importRecords(9, []),
      () => cookies.exportText(9, [], 'json'),
      () => cookies.exportFile(9, [], 'json'),
    ])
      await expect(run()).rejects.toThrow(NotFoundError)
  })
})
