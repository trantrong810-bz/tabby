import { describe, expect, it } from 'vitest'
import { readAccountColumns, writeAccountColumns } from './account-columns'
import { DEFAULT_ACCOUNT_COLUMNS } from '../shared/account-columns'

function store() {
  const map = new Map<string, string>()
  return {
    map,
    get: (k: string) => map.get(k) ?? null,
    set: (k: string, v: string) => void map.set(k, v),
  }
}

describe('account table columns', () => {
  it('uses the defaults when nothing is saved or the value is broken', () => {
    const s = store()
    expect(readAccountColumns(s.get, 1)).toEqual([...DEFAULT_ACCOUNT_COLUMNS])
    s.map.set('accountColumns.1', '{bad')
    expect(readAccountColumns(s.get, 1)).toEqual([...DEFAULT_ACCOUNT_COLUMNS])
    s.map.set('accountColumns.1', '["bogus"]')
    expect(readAccountColumns(s.get, 1)).toEqual([...DEFAULT_ACCOUNT_COLUMNS])
  })

  it('drops unknown keys from a saved list', () => {
    const s = store()
    s.map.set('accountColumns.2', '["memory","bogus","id"]')
    expect(readAccountColumns(s.get, 2)).toEqual(['memory', 'id'])
  })

  it('saves per type and reads back in order', () => {
    const s = store()
    expect(writeAccountColumns(s.set, 3, ['notes', 'id'])).toEqual(['notes', 'id'])
    expect(readAccountColumns(s.get, 3)).toEqual(['notes', 'id'])
    expect(readAccountColumns(s.get, 4)).toEqual([...DEFAULT_ACCOUNT_COLUMNS])
  })
})

describe('cột Muse', () => {
  it('loại muse.ai mặc định có 2 cột Muse; loại khác bỏ cột Muse đã lưu', () => {
    const store = new Map<string, string>()
    const get = (k: string) => store.get(k) ?? null
    expect(readAccountColumns(get, 1, 'https://muse.ai/')).toEqual([
      ...DEFAULT_ACCOUNT_COLUMNS,
      'museUsage',
      'museCredit',
    ])
    store.set('accountColumns.2', JSON.stringify(['id', 'museUsage']))
    expect(readAccountColumns(get, 2, 'https://www.facebook.com/')).toEqual(['id'])
    expect(readAccountColumns(get, 2, 'https://muse.ai/')).toEqual(['id', 'museUsage'])
  })
})
