import { describe, expect, it } from 'vitest'
import type { AccountImportRow } from '../../shared/types'
import {
  EMPTY_IMPORT_FILTER,
  hasImportFilter,
  importStatusOf,
  importTypeKey,
  matchesImportFilter,
  type ImportFilter,
} from './account-import-filter'

function row(patch: Partial<AccountImportRow>): AccountImportRow {
  return {
    index: 1,
    stt: '1',
    nickname: 'Hoa',
    typeName: 'facebook',
    typeId: 1,
    username: 'hoa@example.com',
    hasPassword: true,
    notes: 'Khách VIP',
    cookieCount: 2,
    status: 'valid',
    noDuplicateCheck: false,
    ...patch,
  }
}
const texts = { typeName: 'Facebook', status: 'Hợp lệ' }
const f = (patch: Partial<ImportFilter>): ImportFilter => ({ ...EMPTY_IMPORT_FILTER, ...patch })

describe('importStatusOf', () => {
  it('uses the import result first, then the checked status', () => {
    expect(importStatusOf(row({}), undefined)).toBe('valid')
    expect(importStatusOf(row({}), 'importing')).toBe('valid')
    expect(importStatusOf(row({ status: 'error' }), undefined)).toBe('error')
    expect(importStatusOf(row({ status: 'duplicate' }), undefined)).toBe('duplicate')
    expect(importStatusOf(row({}), { ok: true, accountId: 3, cookiesFailed: 1 })).toBe('imported')
    expect(importStatusOf(row({}), { ok: false, reason: 'failed' })).toBe('failed')
    expect(importStatusOf(row({}), { ok: false, reason: 'duplicate', duplicateOfAccount: 9 })).toBe(
      'duplicate',
    )
  })
})

describe('matchesImportFilter', () => {
  it('matches everything with an empty filter', () => {
    expect(hasImportFilter(EMPTY_IMPORT_FILTER)).toBe(false)
    expect(matchesImportFilter(row({}), undefined, EMPTY_IMPORT_FILTER, texts)).toBe(true)
  })

  it('searches Stt, name, type (file and app spelling), username, notes and status text', () => {
    for (const q of ['1', 'hoa', 'FACEBOOK', 'example', 'khach vip', 'hop le'])
      expect(matchesImportFilter(row({}), undefined, f({ text: q }), texts)).toBe(true)
    expect(
      matchesImportFilter(row({ typeName: 'fb' }), undefined, f({ text: 'faceb' }), texts),
    ).toBe(true)
    expect(matchesImportFilter(row({}), undefined, f({ text: 'zalo' }), texts)).toBe(false)
    expect(
      matchesImportFilter(row({}), undefined, f({ text: 'cookie sai' }), {
        ...texts,
        status: 'Lỗi: 2 cookie sai',
      }),
    ).toBe(true)
  })

  it('ORs chips inside a group and ANDs the groups', () => {
    const errorRow = row({ status: 'error', typeId: null, typeName: 'Zalo', cookieCount: 0 })
    const both = f({ statuses: new Set(['valid', 'error']) })
    expect(matchesImportFilter(row({}), undefined, both, texts)).toBe(true)
    expect(matchesImportFilter(errorRow, undefined, both, texts)).toBe(true)
    const zaloNoCookie = f({ types: new Set([importTypeKey(errorRow)]), cookies: new Set(['no']) })
    expect(matchesImportFilter(errorRow, undefined, zaloNoCookie, texts)).toBe(true)
    expect(matchesImportFilter(row({}), undefined, zaloNoCookie, texts)).toBe(false)
    expect(
      matchesImportFilter(
        row({ hasPassword: false }),
        undefined,
        f({ passwords: new Set(['yes']) }),
        texts,
      ),
    ).toBe(false)
  })
})
