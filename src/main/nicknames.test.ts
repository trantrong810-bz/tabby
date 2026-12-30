import { DatabaseSync } from 'node:sqlite'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { openDatabase } from './db'
import { createRepository } from './repository'
import type { Repository } from '../shared/repository-contract'

const NAMES = ['Cáo', 'Ong', 'Gấu trúc']

describe('automatic nicknames', () => {
  let db: DatabaseSync
  let repo: Repository
  const create = (nickname?: string) =>
    repo.createAccount({ typeId: 1, ...(nickname === undefined ? {} : { nickname }) })

  beforeEach(() => {
    db = openDatabase(':memory:')
    repo = createRepository(db, { nicknames: () => NAMES })
  })
  afterEach(() => db.close())

  it('fills a blank nickname with the suggested animal', () => {
    expect(repo.suggestNickname()).toBe('Cáo')
    expect(repo.suggestNickname()).toBe('Cáo')
    expect(create('').nickname).toBe('Cáo')
    expect(create().nickname).toBe('Ong')
    expect(create('Shop').nickname).toBe('Shop')
    expect(repo.suggestNickname()).toBe('Gấu trúc')
  })

  it('skips a name the user already typed', () => {
    create('cáo')
    expect(create('').nickname).toBe('Ong')
  })

  it('never reuses a filled name, even after renaming or deleting for good', () => {
    const fox = create('')
    repo.updateAccount(fox.id, { nickname: 'Shop' })
    const bee = create('')
    expect(bee.nickname).toBe('Ong')
    repo.removeAccount(bee.id)
    repo.purgeAccounts([bee.id])
    expect(create('').nickname).toBe('Gấu trúc')
    expect(create('').nickname).toBe('Cáo 2')
  })

  it('fills in when an edit clears the nickname, not when it is left out', () => {
    const a = create('Shop')
    expect(repo.updateAccount(a.id, { notes: 'x' }).nickname).toBe('Shop')
    expect(repo.updateAccount(a.id, { nickname: '' }).nickname).toBe('Cáo')
  })

  it('fills old blank accounts once, the trash too', () => {
    const plain = createRepository(db)
    const ids = [1, 2].map(() => plain.createAccount({ typeId: 1 }).id)
    plain.createAccount({ typeId: 1, nickname: 'Shop' })
    plain.removeAccount(ids[1]!)
    expect(repo.fillNicknames()).toBe(2)
    expect(repo.fillNicknames()).toBe(0)
    repo.restoreAccounts([ids[1]!])
    expect(repo.listAccounts().map((a) => a.nickname)).toEqual(['Cáo', 'Ong', 'Shop'])
  })
})
