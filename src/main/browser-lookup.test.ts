import { describe, expect, it } from 'vitest'
import { NotFoundError } from '../shared/ipc-contract'
import { createBrowserLookup } from './browser-lookup'
import { openDatabase } from './db'
import { partitionFor, uidOfPartition } from './partitions'
import { createRepository } from './repository'
import { NEW_TAB_URL } from './tabs'

const BLANK = '11111111-1111-4111-8111-111111111111'
const NEW_TAB = '22222222-2222-4222-8222-222222222222'

function setup() {
  const repo = createRepository(openDatabase(':memory:'))
  const type = repo.createAccountType({ name: 'T', homeUrl: 'https://t.test/', color: null })
  const account = repo.createAccount({ typeId: type.id, nickname: 'A', username: null })
  const records = [
    { id: -1, uid: BLANK, typeId: type.id },
    { id: -2, uid: NEW_TAB, typeId: null },
  ]
  const lookup = createBrowserLookup(repo, {
    get: (id) => records.find((r) => r.id === id) ?? null,
    list: () => records,
  })
  return { repo, type, account, lookup }
}

describe('repository lookups', () => {
  it('return one record, or null when it is missing or in the trash', () => {
    const { repo, type, account } = setup()
    expect(repo.getAccount(account.id)).toEqual(repo.listAccounts()[0])
    expect(repo.getAccountByUid(account.uid)).toEqual(repo.listAccounts()[0])
    expect(repo.getAccountType(type.id)).toEqual(
      repo.listAccountTypes().find((t) => t.id === type.id),
    )
    expect([repo.getAccount(99), repo.getAccountByUid(''), repo.getAccountType(99)]).toEqual([
      null,
      null,
      null,
    ])
    repo.removeAccountType(type.id)
    expect(repo.getAccount(account.id)).toBeNull()
    expect(repo.getAccountByUid(account.uid)).toBeNull()
    expect(repo.getAccountType(type.id)).toBeNull()
  })
})

describe('uidOfPartition', () => {
  it('reverses partitionFor and rejects anything else', () => {
    expect(uidOfPartition(partitionFor(BLANK))).toBe(BLANK)
    for (const other of ['', 'persist:other', `persist:acc-${BLANK}x`, BLANK])
      expect(uidOfPartition(other)).toBe('')
  })
})

describe('browser lookup', () => {
  it('finds accounts and empty browsers by id', () => {
    const { account, lookup } = setup()
    expect(lookup.uidOf(account.id)).toBe(account.uid)
    expect(lookup.uidOf(-1)).toBe(BLANK)
    expect(lookup.uid(-9)).toBeNull()
    expect(() => lookup.uidOf(99)).toThrow(NotFoundError)
  })

  it('gives the home page of the type, or the new tab page without a type', () => {
    const { repo, type, account, lookup } = setup()
    expect(lookup.resolve(account.id)).toEqual({ uid: account.uid, homeUrl: 'https://t.test/' })
    expect(lookup.resolve(-1)).toEqual({ uid: BLANK, homeUrl: 'https://t.test/' })
    expect(lookup.resolve(-2)).toEqual({ uid: NEW_TAB, homeUrl: NEW_TAB_URL })
    expect(lookup.resolve(99)).toBeNull()
    repo.removeAccountType(type.id)
    expect(lookup.resolve(-1)).toBeNull()
  })

  it('finds the browser of a partition', () => {
    const { account, lookup } = setup()
    expect(lookup.ofPartition(partitionFor(account.uid))?.id).toBe(account.id)
    expect(lookup.ofPartition(partitionFor(NEW_TAB))?.id).toBe(-2)
    expect(lookup.ofPartition('persist:other')).toBeNull()
  })
})
