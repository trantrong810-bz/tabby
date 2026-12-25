import { describe, expect, it, vi } from 'vitest'
import { NotFoundError } from '../shared/ipc-contract'
import type { Account, AccountType, CookieRecord, NewAccount } from '../shared/types'
import {
  createAccountImporter,
  IMPORT_SESSION_TTL_MS,
  type AccountImportDeps,
} from './account-import'

const TYPE: AccountType = {
  id: 1,
  name: 'Facebook',
  homeUrl: 'https://www.facebook.com/',
  color: null,
  icon: null,
  autoIcon: null,
  iconBg: null,
  sortOrder: 1,
  mcpEnabled: false,
  mcpPageControl: false,
  aiNotes: '',
  identityCookie: 'c_user',
  updatedAt: 'x',
}

function account(id: number, over: Partial<Account> = {}): Account {
  return {
    id,
    typeId: 1,
    uid: `uid-${id}`,
    nickname: '',
    username: null,
    notes: '',
    tags: [],
    hasPassword: false,
    hasTotp: false,
    sortOrder: id,
    mcpEnabled: true,
    alwaysOn: false,
    sleepAfterMinutes: null,
    closeAfterMinutes: null,
    proxyId: null,
    createdAt: null,
    updatedAt: 'x',
    ...over,
  }
}

const fb = (user: string): string =>
  `"${JSON.stringify([{ domain: '.facebook.com', name: 'c_user', value: user }]).replace(/"/g, '""')}"`

function setup(existing: Account[] = [], jars: Record<string, CookieRecord[]> = {}) {
  const accounts = [...existing]
  let clock = 1000
  const deps = {
    listTypes: () => [TYPE],
    listAccounts: () => accounts,
    readCookies: vi.fn((uid: string) => Promise.resolve(jars[uid] ?? [])),
    createAccount: vi.fn((input: NewAccount) => {
      const a = account(100 + accounts.length, {
        nickname: input.nickname ?? '',
        username: input.username ?? null,
        notes: input.notes ?? '',
      })
      accounts.push(a)
      return a
    }),
    setPassword: vi.fn(),
    discardAccount: vi.fn(),
    importCookies: vi.fn((_uid: string, records: CookieRecord[]) =>
      Promise.resolve({ imported: records.length, failed: 0 }),
    ),
    readImportFile: vi.fn(() => Promise.resolve<string | null>(null)),
    saveSampleFile: vi.fn<(text: string) => Promise<boolean>>(() => Promise.resolve(true)),
    writeClipboard: vi.fn<(text: string) => Promise<void>>(() => Promise.resolve()),
    copyCookieText: vi.fn<(text: string) => Promise<void>>(() => Promise.resolve()),
    readCookieFile: vi.fn(() => Promise.resolve<CookieRecord[] | null>(null)),
    saveCookieFile: vi.fn(
      async (
        _name: string,
        _format: string,
        read: () => Promise<{ text: string; count: number }>,
      ): Promise<number | null> => (await read()).count,
    ),
    language: () => 'vi' as const,
    newSessionId: vi.fn(() => `s${clock}`),
    changed: vi.fn(),
    now: () => clock,
  } satisfies AccountImportDeps
  const importer = createAccountImporter(deps)
  return { importer, deps, accounts, tick: (ms: number) => (clock += ms) }
}

const TEXT = [
  'Stt,Tên,Loại,Tên đăng nhập,Mật khẩu,Ghi chú,Cookies',
  `1,An,Facebook,an@x.com,s3cret,"dòng 1\ndòng 2",${fb('11')}`,
  '2,,Zalo,u,p,,',
  `3,,Facebook,,,,${fb('42')}`,
].join('\n')

describe('account importer', () => {
  it('previews rows without passwords and marks duplicates of existing accounts', async () => {
    const { importer } = setup([account(7)], {
      'uid-7': [
        {
          name: 'c_user',
          value: '42',
          domain: '.facebook.com',
          hostOnly: false,
          path: '/',
          secure: true,
          httpOnly: false,
          sameSite: 'lax',
          session: true,
        },
      ],
    })
    const preview = await importer.previewText(TEXT)
    expect(JSON.stringify(preview)).not.toContain('s3cret')
    expect(preview.rows.map((r) => r.status)).toEqual(['valid', 'error', 'duplicate'])
    expect(preview.rows[0]).toMatchObject({ hasPassword: true, cookieCount: 1 })
    expect(preview.rows[2]).toMatchObject({ duplicateOfAccount: 7 })
  })

  it('imports a row: creates the account, stores the password, sets cookies, opens no tab', async () => {
    const { importer, deps } = setup()
    const { sessionId } = await importer.previewText(TEXT)
    const result = await importer.importRow(sessionId, 1)
    expect(result).toEqual({ ok: true, accountId: 100, cookiesFailed: 0 })
    expect(deps.createAccount).toHaveBeenCalledWith({
      typeId: 1,
      nickname: 'An',
      username: 'an@x.com',
      notes: 'dòng 1\ndòng 2',
      tags: [],
    })
    expect(deps.setPassword).toHaveBeenCalledWith(100, 's3cret')
    expect(deps.importCookies).toHaveBeenCalledWith('uid-100', [
      expect.objectContaining({ name: 'c_user', value: '11' }),
    ])
    expect(deps.changed).toHaveBeenCalled()
    // Gọi lại cùng dòng không tạo thêm tài khoản.
    expect(await importer.importRow(sessionId, 1)).toEqual(result)
    expect(deps.createAccount).toHaveBeenCalledTimes(1)
  })

  it('refuses error and duplicate rows', async () => {
    const { importer, deps } = setup()
    const { sessionId } = await importer.previewText(TEXT)
    expect(await importer.importRow(sessionId, 2)).toEqual({ ok: false, reason: 'failed' })
    expect(deps.createAccount).not.toHaveBeenCalled()
  })

  it('checks the username again at import time', async () => {
    const { importer, accounts } = setup()
    const { sessionId } = await importer.previewText(TEXT)
    accounts.push(account(9, { username: 'AN@x.com' }))
    expect(await importer.importRow(sessionId, 1)).toEqual({
      ok: false,
      reason: 'duplicate',
      duplicateOfAccount: 9,
    })
  })

  it('removes the new account when the password cannot be stored', async () => {
    const { importer, deps } = setup()
    deps.setPassword.mockImplementation(() => {
      throw new Error('locked')
    })
    const { sessionId } = await importer.previewText(TEXT)
    expect(await importer.importRow(sessionId, 1)).toEqual({ ok: false, reason: 'failed' })
    expect(deps.discardAccount).toHaveBeenCalledWith(100)
    expect(deps.importCookies).not.toHaveBeenCalled()
  })

  it('reports cookies the browser refused', async () => {
    const { importer, deps } = setup()
    deps.importCookies.mockResolvedValue({ imported: 0, failed: 1 })
    const { sessionId } = await importer.previewText(TEXT)
    expect(await importer.importRow(sessionId, 3)).toMatchObject({ ok: true, cookiesFailed: 1 })
  })

  it('gives cookie values only for the asked row', async () => {
    const { importer } = setup()
    const { sessionId } = await importer.previewText(TEXT)
    expect(importer.cookies(sessionId, 3)).toEqual([
      expect.objectContaining({ name: 'c_user', value: '42', domain: '.facebook.com' }),
    ])
    expect(() => importer.cookies(sessionId, 99)).toThrow(NotFoundError)
  })

  it('copies error rows (with the reason) to the clipboard from main', async () => {
    const { importer, deps } = setup()
    const { sessionId } = await importer.previewText(TEXT)
    expect(await importer.copyErrors(sessionId, { 2: 'Loại chưa có' })).toBe(1)
    const text = deps.writeClipboard.mock.calls[0]![0]
    expect(text).toContain('2\t\tZalo\tu\tp\t\t\tLoại chưa có')
  })

  it('forgets a session on discard, on a new preview and after 30 minutes', async () => {
    const { importer, tick } = setup()
    const a = await importer.previewText(TEXT)
    importer.discard(a.sessionId)
    await expect(importer.importRow(a.sessionId, 1)).rejects.toThrow(NotFoundError)
    tick(1)
    const b = await importer.previewText(TEXT)
    tick(1)
    const c = await importer.previewText(TEXT)
    expect(() => importer.cookies(b.sessionId, 1)).toThrow(NotFoundError)
    tick(IMPORT_SESSION_TTL_MS + 1)
    expect(() => importer.cookies(c.sessionId, 1)).toThrow(NotFoundError)
  })

  it('reads a file only through the dialog and saves the sample with every type', async () => {
    const { importer, deps } = setup()
    expect(await importer.previewFile()).toBeNull()
    deps.readImportFile.mockResolvedValue(TEXT)
    expect((await importer.previewFile())?.rows).toHaveLength(3)
    expect(await importer.saveSample()).toBe(true)
    expect(deps.saveSampleFile.mock.calls[0]![0]).toContain('1,,Facebook,,,,')
  })

  describe('cookies of a row', () => {
    const rec = (name: string, value: string, domain = '.facebook.com'): CookieRecord => ({
      name,
      value,
      domain,
      hostOnly: false,
      path: '/',
      secure: true,
      httpOnly: false,
      sameSite: 'lax',
      session: true,
    })
    const cell = (list: unknown[]): string => `"${JSON.stringify(list).replace(/"/g, '""')}"`
    const FILE = [
      `1,,Facebook,,,,${cell([
        { name: 'c_user', value: '11', domain: '.facebook.com' },
        { name: 'bad name', value: 'x', domain: '.facebook.com' },
        { name: 'wd', value: '1', domain: 'face book' },
      ])}`,
      `2,,Facebook,,,,${cell([{ name: 'c_user', value: '22', domain: '.facebook.com' }])}`,
      `3,,Facebook,,,,${cell([{ name: 'c_user', value: '22', domain: '.facebook.com' }])}`,
    ].join('\n')
    const start = async () => {
      const ctx = setup()
      const { sessionId, rows } = await ctx.importer.previewText(FILE)
      return { ...ctx, id: sessionId, rows }
    }

    it('makes the row valid once its bad cookies are gone, and imports what is left', async () => {
      const { importer, deps, id, rows } = await start()
      expect(rows[0]).toMatchObject({ status: 'error', error: 'badCookies', errorDetail: '2' })
      const one = importer.removeCookies(id, 1, [2])
      expect(one.rows[0]).toMatchObject({ status: 'error', errorDetail: '1', cookieCount: 2 })
      const two = importer.saveCookie(id, 1, rec('wd', '1'), 3)
      expect(two.rows[0]).toMatchObject({ status: 'valid', cookieCount: 2 })
      expect(two.rows[0]).not.toHaveProperty('error')
      expect(two.cookies.map((c) => [c.id, c.name])).toEqual([
        [1, 'c_user'],
        [3, 'wd'],
      ])
      expect(await importer.importRow(id, 1)).toMatchObject({ ok: true })
      const sent = deps.importCookies.mock.calls[0]![1]
      expect(sent.map((c) => c.name)).toEqual(['c_user', 'wd'])
      expect(sent[0]).not.toHaveProperty('id')
    })

    it('undoes the last removal in place, once', async () => {
      const { importer, id } = await start()
      importer.removeCookies(id, 1, [1, 2])
      const back = importer.undoRemoveCookies(id, 1)
      expect(back.cookies.map((c) => c.id)).toEqual([1, 2, 3])
      expect(back.rows[0]).toMatchObject({ status: 'error', errorDetail: '2' })
      expect(importer.undoRemoveCookies(id, 1).cookies).toHaveLength(3)
    })

    it('checks duplicates of the whole file again', async () => {
      const { importer, id, rows } = await start()
      expect(rows[2]).toMatchObject({ status: 'duplicate', duplicateOfStt: '2' })
      const free = importer.saveCookie(id, 2, rec('c_user', '33'), 1)
      expect(free.rows.map((r) => r.status)).toEqual(['error', 'valid', 'valid'])
      expect(free.rows[2]).not.toHaveProperty('duplicateOfStt')
    })

    it('never blames a row that is already imported, and no longer lets it be edited', async () => {
      const { importer, id } = await start()
      importer.saveCookie(id, 2, rec('c_user', '33'), 1)
      await importer.importRow(id, 3)
      const edit = importer.saveCookie(id, 2, rec('c_user', '22'), 1)
      expect(edit.rows[1]).toMatchObject({ status: 'duplicate', duplicateOfStt: '3' })
      expect(edit.rows[2]).toMatchObject({ status: 'valid' })
      expect(() => importer.removeCookies(id, 3, [1])).toThrow(/imported/)
    })

    it('adds pasted cookies and replaces the ones with the same name, domain and path', async () => {
      const { importer, deps, id } = await start()
      const res = importer.addCookies(id, 2, [rec('c_user', '99'), rec('xs', 'a'), rec('xs', 'b')])
      expect(res.imported).toBe(2)
      expect(res.cookies.map((c) => c.value)).toEqual(['99', 'b'])
      expect(new Set(res.cookies.map((c) => c.id)).size).toBe(2)
      expect(await importer.addCookiesFile(id, 2)).toBeNull()
      deps.readCookieFile.mockResolvedValue([rec('sb', 'c')])
      expect((await importer.addCookiesFile(id, 2))?.cookies).toHaveLength(3)
    })

    it('needs a login again when every cookie is removed', async () => {
      const { importer, id } = await start()
      expect(importer.removeCookies(id, 2, [1]).rows[1]).toMatchObject({
        status: 'error',
        error: 'missingLogin',
        cookieCount: 0,
      })
    })

    it('exports the picked cookies, bad ones included, and copies edited error rows', async () => {
      const { importer, deps, id } = await start()
      expect(await importer.exportCookiesText(id, 1, [1, 2], 'json')).toBe(2)
      expect(deps.copyCookieText.mock.calls[0]![0]).toContain('bad name')
      expect(await importer.exportCookiesFile(id, 1, [1], 'header')).toBe(1)
      importer.removeCookies(id, 1, [3])
      await importer.copyErrors(id, {})
      const text = deps.writeClipboard.mock.calls[0]![0]
      expect(text).toContain('bad name')
      expect(text).not.toContain('face book')
    })
  })
})
