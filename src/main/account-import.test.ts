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
    label: '',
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
        label: input.label ?? '',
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
      label: 'An',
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
})
