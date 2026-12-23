import { describe, expect, it } from 'vitest'
import type { AccountType } from '../../shared/types'
import { openByType, pickerGroups } from './browser-list'
import { makeAccount } from './test-accounts'

const type = (id: number, name: string): AccountType => ({
  id,
  name,
  homeUrl: 'https://example.com/',
  color: null,
  icon: null,
  autoIcon: null,
  iconBg: null,
  sortOrder: id,
  mcpEnabled: false,
  mcpPageControl: false,
  aiNotes: '',
  identityCookie: '',
  updatedAt: '',
})

const accounts = [
  makeAccount(1, { label: 'Shop A' }),
  makeAccount(2, { label: 'Shop B', typeId: 2 }),
  makeAccount(3, { label: 'Đại lý', notes: 'khách sỉ' }),
  makeAccount(4, { label: 'Shop D' }),
]

describe('openByType', () => {
  it('keeps only open accounts, by type, ordered by number', () => {
    const slots: Record<number, number> = { 1: 4, 2: 3, 4: 1 }
    const map = openByType(accounts, (id) => slots[id] ?? null)
    expect([...map].map(([id, list]) => [id, list.map((a) => a.id)])).toEqual([
      [1, [4, 1]],
      [2, [2]],
    ])
  })
})

describe('pickerGroups', () => {
  const types = [type(2, 'Muse'), type(1, 'Facebook'), type(3, 'Trống')]
  const ids = (query: string) =>
    pickerGroups(types, accounts, query).map((g) => [g.type.name, g.accounts.map((a) => a.id)])

  it('groups every account by type in type order, without empty types', () => {
    expect(ids('')).toEqual([
      ['Muse', [2]],
      ['Facebook', [1, 3, 4]],
    ])
  })

  it('searches by id, name, username and notes, ignoring accents', () => {
    expect(ids('dai ly')).toEqual([['Facebook', [3]]])
    expect(ids('khach si')).toEqual([['Facebook', [3]]])
    expect(ids('user2')).toEqual([['Muse', [2]]])
    expect(ids(' 4 ')).toEqual([['Facebook', [4]]])
    expect(ids('#4')).toEqual([['Facebook', [4]]])
    expect(ids('zzz')).toEqual([])
  })
})
