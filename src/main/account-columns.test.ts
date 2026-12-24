import { describe, expect, it } from 'vitest'
import { addProxyColumnOnce, readAccountColumns, writeAccountColumns } from './account-columns'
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
    expect(readAccountColumns(s.get)).toEqual([...DEFAULT_ACCOUNT_COLUMNS])
    s.map.set('accountColumns', '{bad')
    expect(readAccountColumns(s.get)).toEqual([...DEFAULT_ACCOUNT_COLUMNS])
    s.map.set('accountColumns', '["bogus"]')
    expect(readAccountColumns(s.get)).toEqual([...DEFAULT_ACCOUNT_COLUMNS])
  })

  it('drops unknown keys from a saved list', () => {
    const s = store()
    s.map.set('accountColumns', '["memory","bogus","id","id"]')
    expect(readAccountColumns(s.get)).toEqual(['memory', 'id'])
  })

  it('saves one shared set for the whole table and reads it back in order', () => {
    const s = store()
    expect(writeAccountColumns(s.set, ['notes', 'type', 'id'])).toEqual(['notes', 'type', 'id'])
    expect(readAccountColumns(s.get)).toEqual(['notes', 'type', 'id'])
    expect([...s.map.keys()]).toEqual(['accountColumns'])
  })

  it('reads the old name of the nickname column', () => {
    const s = store()
    s.map.set('accountColumns', '["id","label","type","nickname"]')
    expect(readAccountColumns(s.get)).toEqual(['id', 'nickname', 'type'])
  })

  it('ignores the old per-type lists', () => {
    const s = store()
    s.map.set('accountColumns.1', '["notes"]')
    expect(readAccountColumns(s.get)).toEqual([...DEFAULT_ACCOUNT_COLUMNS])
  })
})

describe('addProxyColumnOnce', () => {
  it('inserts the proxy column after the username once', () => {
    const s = store()
    writeAccountColumns(s.set, ['id', 'username', 'status'])
    addProxyColumnOnce(s.get, s.set)
    expect(readAccountColumns(s.get)).toEqual(['id', 'username', 'proxy', 'status'])
    writeAccountColumns(s.set, ['id', 'username'])
    addProxyColumnOnce(s.get, s.set)
    expect(readAccountColumns(s.get)).toEqual(['id', 'username'])
  })

  it('leaves default columns alone', () => {
    const s = store()
    addProxyColumnOnce(s.get, s.set)
    expect(s.map.has('accountColumns')).toBe(false)
    expect(readAccountColumns(s.get)).toContain('proxy')
  })
})
