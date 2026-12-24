import { beforeEach, describe, expect, it } from 'vitest'
import {
  ACCOUNTS_VIEW_KEY,
  EMPTY_ACCOUNTS_VIEW,
  loadAccountsView,
  saveAccountsView,
  readSessionSelection,
  COLUMN_WIDTHS_KEY,
  loadColumnWidths,
  saveColumnWidths,
  writeSessionSelection,
  resetSessionSelection,
} from './accounts-view-state'

function storage() {
  const map = new Map<string, string>()
  return {
    map,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => void map.set(k, v),
  }
}

describe('accounts screen work state', () => {
  it('starts empty when nothing is saved or the saved value is broken', () => {
    const s = storage()
    expect(loadAccountsView(s)).toEqual(EMPTY_ACCOUNTS_VIEW)
    s.map.set(ACCOUNTS_VIEW_KEY, '{bad')
    expect(loadAccountsView(s)).toEqual(EMPTY_ACCOUNTS_VIEW)
    s.map.set(ACCOUNTS_VIEW_KEY, '"text"')
    expect(loadAccountsView(s)).toEqual(EMPTY_ACCOUNTS_VIEW)
  })

  it('saves and reads back search text, chips, sort and scroll', () => {
    const s = storage()
    const view = {
      text: 'shop',
      statuses: ['open' as const, 'alwaysOn' as const],
      typeIds: [2, 5],
      proxyFlags: ['bad' as const],
      proxyIds: [7],
      has: { cookies: ['no' as const], username: [], notes: ['yes' as const, 'no' as const] },
      sort: { key: 'nickname' as const, dir: 'desc' as const },
      scrollTop: 360,
    }
    saveAccountsView(s, view)
    expect(loadAccountsView(s)).toEqual(view)
  })

  it('keeps sorting by the nickname saved under its old column name', () => {
    const s = storage()
    s.map.set(ACCOUNTS_VIEW_KEY, JSON.stringify({ sort: { key: 'label', dir: 'asc' } }))
    expect(loadAccountsView(s).sort).toEqual({ key: 'nickname', dir: 'asc' })
  })

  it('drops unknown chips, bad ids, unknown sort columns and bad scroll values', () => {
    const s = storage()
    s.map.set(
      ACCOUNTS_VIEW_KEY,
      JSON.stringify({
        text: 7,
        statuses: ['open', 'bogus', 'open'],
        typeIds: [1, -2, 1.5, '3', 4, 4],
        proxyFlags: ['with', 'nope'],
        proxyIds: [3, 'x'],
        has: { cookies: ['yes', 'maybe', 'yes'], username: 'yes', bogus: ['no'] },
        sort: { key: 'bogus', dir: 'asc' },
        scrollTop: -10,
      }),
    )
    expect(loadAccountsView(s)).toEqual({
      text: '',
      statuses: ['open'],
      typeIds: [1, 4],
      proxyFlags: ['with'],
      proxyIds: [3],
      has: { cookies: ['yes'], username: [], notes: [] },
      sort: null,
      scrollTop: 0,
    })
    s.map.set(ACCOUNTS_VIEW_KEY, JSON.stringify({ sort: { key: 'id', dir: 'up' } }))
    expect(loadAccountsView(s).sort).toBeNull()
  })

  it('reads a state saved before the Có / Không có groups existed', () => {
    const s = storage()
    for (const has of [undefined, null, 'x', []]) {
      s.map.set(ACCOUNTS_VIEW_KEY, JSON.stringify({ text: 'shop', has }))
      expect(loadAccountsView(s)).toEqual({ ...EMPTY_ACCOUNTS_VIEW, text: 'shop' })
    }
  })

  it('does not throw when storage fails', () => {
    const bad = {
      getItem: () => {
        throw new Error('x')
      },
      setItem: () => {
        throw new Error('x')
      },
    }
    expect(loadAccountsView(bad)).toEqual(EMPTY_ACCOUNTS_VIEW)
    expect(() => saveAccountsView(bad, EMPTY_ACCOUNTS_VIEW)).not.toThrow()
  })
})

describe('selected rows while the app runs', () => {
  beforeEach(() => resetSessionSelection())
  it('keeps the selection in memory only', () => {
    expect(readSessionSelection()).toEqual({ ids: [], anchor: null })
    writeSessionSelection({ ids: [3, 4], anchor: 4 })
    expect(readSessionSelection()).toEqual({ ids: [3, 4], anchor: 4 })
    resetSessionSelection()
    expect(readSessionSelection()).toEqual({ ids: [], anchor: null })
  })
})

describe('column widths', () => {
  it('saves and reads back widths, dropping unknown columns and bad or extreme values', () => {
    const s = storage()
    expect(loadColumnWidths(s)).toEqual({})
    saveColumnWidths(s, { id: 90, nickname: 240 })
    expect(loadColumnWidths(s)).toEqual({ id: 90, nickname: 240 })
    s.map.set(
      COLUMN_WIDTHS_KEY,
      JSON.stringify({ id: 10, nickname: 5000, notes: 'x', bogus: 100, tags: 120.6 }),
    )
    expect(loadColumnWidths(s)).toEqual({ id: 48, nickname: 800, tags: 121 })
    s.map.set(COLUMN_WIDTHS_KEY, JSON.stringify({ label: 240 }))
    expect(loadColumnWidths(s)).toEqual({ nickname: 240 })
    s.map.set(COLUMN_WIDTHS_KEY, '[1]')
    expect(loadColumnWidths(s)).toEqual({})
  })
})
