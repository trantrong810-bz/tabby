import { describe, expect, it, vi } from 'vitest'
import { parseImportRows } from '../shared/account-import'
import type { Account, AccountType } from '../shared/types'
import { createAccountExporter, type AccountExportDeps } from './account-export'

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
  updatedAt: '2026-12-22T00:00:00.000Z',
}

function account(id: number, patch: Partial<Account> = {}): Account {
  return {
    id,
    typeId: 1,
    uid: `uid-${id}`,
    nickname: `Tài khoản ${id}`,
    username: `user${id}@x.vn`,
    notes: '',
    tags: [],
    hasPassword: true,
    hasTotp: false,
    sortOrder: id,
    mcpEnabled: false,
    alwaysOn: false,
    sleepAfterMinutes: null,
    closeAfterMinutes: null,
    proxyId: null,
    createdAt: null,
    updatedAt: '2026-12-22T00:00:00.000Z',
    ...patch,
  }
}

function setup(patch: Partial<AccountExportDeps> = {}) {
  let written: string | null = null
  const readPassword = vi.fn((id: number) => `pw-${id}`)
  const readCookies = vi.fn((uid: string) =>
    Promise.resolve([
      { name: 'c_user', value: uid, domain: '.facebook.com', path: '/', session: true },
      { name: 'SID', value: 'google', domain: '.google.com', path: '/', session: true },
    ]),
  )
  const writeExportFile = vi.fn((text: string) => {
    written = text
    return Promise.resolve(true)
  })
  const deps: AccountExportDeps = {
    listTypes: () => [TYPE],
    listAccounts: () => [account(1), account(2, { hasPassword: false }), account(3)],
    readPassword,
    readCookies,
    verifyPin: (pin: string | null) => Promise.resolve(pin === '123456'),
    retryAfterMs: () => 5000,
    writeExportFile,
    language: () => 'vi',
    ...patch,
  }
  return {
    readPassword,
    readCookies,
    writeExportFile,
    exporter: createAccountExporter(deps),
    file: () => written,
  }
}

describe('createAccountExporter', () => {
  it('does not read anything or open the save dialog on a wrong PIN', async () => {
    const { readPassword, readCookies, writeExportFile, exporter } = setup()
    expect(await exporter.exportFile([1], '000000')).toEqual({
      status: 'wrongPin',
      retryAfterMs: 5000,
    })
    expect(readPassword).not.toHaveBeenCalled()
    expect(readCookies).not.toHaveBeenCalled()
    expect(writeExportFile).not.toHaveBeenCalled()
  })

  it('writes the accounts in the order given, with passwords and site cookies only', async () => {
    const { readPassword, exporter, file } = setup()
    expect(await exporter.exportFile([3, 1, 2, 99], '123456')).toEqual({
      status: 'saved',
      count: 3,
      droppedCookies: 0,
      skippedCookieRows: 0,
    })
    expect(readPassword).not.toHaveBeenCalledWith(2)
    const rows = parseImportRows(file(), [TYPE])
    expect(rows.map((r) => [r.stt, r.nickname, r.username, r.password, r.cookieCount])).toEqual([
      ['1', 'Tài khoản 3', 'user3@x.vn', 'pw-3', 1],
      ['2', 'Tài khoản 1', 'user1@x.vn', 'pw-1', 1],
      ['3', 'Tài khoản 2', 'user2@x.vn', '', 1],
    ])
    expect(rows.every((r) => r.status === 'valid')).toBe(true)
    expect(rows[0]!.records[0]).toMatchObject({ name: 'c_user', value: 'uid-3' })
  })

  it('keeps going when the cookies of one account cannot be read', async () => {
    const { exporter, file } = setup({
      readCookies: () => Promise.reject(new Error('partition gone')),
    })
    expect(await exporter.exportFile([1], '123456')).toMatchObject({ status: 'saved', count: 1 })
    expect(parseImportRows(file(), [TYPE])[0]).toMatchObject({ cookieCount: 0, status: 'valid' })
  })

  it('reports a canceled save dialog', async () => {
    const { exporter } = setup({ writeExportFile: () => Promise.resolve(false) })
    expect(await exporter.exportFile([1], '123456')).toEqual({ status: 'canceled' })
  })
})
