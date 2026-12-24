import { describe, expect, it } from 'vitest'
import {
  ACCOUNT_COLUMN_KEYS,
  DEFAULT_ACCOUNT_COLUMNS,
  MUSE_COLUMN_KEYS,
  columnAppliesTo,
  isAccountColumnKey,
} from './account-columns'

describe('account columns', () => {
  it('has a "type" column, shown by default', () => {
    expect(ACCOUNT_COLUMN_KEYS).toContain('type')
    expect(DEFAULT_ACCOUNT_COLUMNS).toContain('type')
    expect(isAccountColumnKey('type')).toBe(true)
  })

  it('every current column applies to every account type', () => {
    for (const key of ACCOUNT_COLUMN_KEYS) {
      expect(columnAppliesTo(key, true)).toBe(true)
      expect(columnAppliesTo(key, false)).toBe(!MUSE_COLUMN_KEYS.includes(key))
    }
  })
})
