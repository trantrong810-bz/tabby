import { describe, expect, it } from 'vitest'
import type { AccountType } from '../../shared/types'
import { browserRows, openBrowsers, pickerGroups } from './browser-list'
import { makeAccount, makeTab } from './test-accounts'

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
  makeAccount(1, { nickname: 'Shop A' }),
  makeAccount(2, { nickname: 'Shop B', typeId: 2 }),
  makeAccount(3, { nickname: 'Đại lý', notes: 'khách sỉ' }),
  makeAccount(4, { nickname: 'Shop D' }),
]

describe('browserRows', () => {
  it('lists every open browser of every type by number, without closed accounts', () => {
    const slots: Record<number, number> = { 1: 10, 2: 2, 4: 1 }
    const blanks = [
      makeTab(-2, { slot: 11, blank: { typeId: 1, proxyId: null } }),
      makeTab(-1, { slot: 3, blank: { typeId: 2, proxyId: null } }),
    ]
    const rows = browserRows(accounts, blanks, (id) => slots[id] ?? null)
    expect(rows.map((r) => [r.kind, r.key, r.slot])).toEqual([
      ['account', 'a4', 1],
      ['account', 'a2', 2],
      ['blank', 'a-1', 3],
      ['account', 'a1', 10],
      ['blank', 'a-2', 11],
    ])
    expect(rows[2]).toMatchObject({ tab: blanks[1] })
    expect(rows[1]).toMatchObject({ account: accounts[1] })
  })
})

describe('several accounts in one browser', () => {
  const pages = (...ids: number[]) =>
    ids.map((id, i) => ({ id, home: i === 0, url: '', title: '', loading: false }))
  const snapshot = {
    tabs: [
      makeTab(1, { slot: 2, pages: pages(1, 2) }),
      makeTab(3, { slot: 1, pages: pages(3) }),
      makeTab(-1, { slot: 2, pages: pages(4), blank: { typeId: 1, proxyId: null } }),
      makeTab(2, { slot: 2, pages: pages(5) }),
    ],
    activeId: 1,
    pageOrder: [5, 1, 4, 2, 3],
  }
  const browsers = openBrowsers(snapshot)

  it('groups open accounts by browser, tabs in strip order', () => {
    expect(browsers.map((b) => [b.slot, b.strip.map((s) => s.page.id), b.ids])).toEqual([
      [2, [5, 1, 4, 2], [2, 1, -1]],
      [1, [3], [3]],
    ])
  })

  it('adds a row for the browser above its accounts, also when a filter hides some', () => {
    const slots: Record<number, number> = { 1: 2, 2: 2, 3: 1 }
    const slotFor = (id: number) => slots[id] ?? null
    const rows = browserRows(accounts, [snapshot.tabs[2]!], slotFor, browsers)
    expect(rows.map((r) => [r.kind, r.key, 'child' in r && r.child])).toEqual([
      ['account', 'a3', false],
      ['browser', 'a-1000000002', false],
      ['account', 'a2', true],
      ['account', 'a1', true],
      ['blank', 'a-1', true],
    ])
    expect(browserRows([accounts[0]!], [], slotFor, browsers).map((r) => r.kind)).toEqual([
      'browser',
      'account',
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
