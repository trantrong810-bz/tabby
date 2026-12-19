import { describe, expect, it } from 'vitest'
import { accountDisplayName } from './account-name'

describe('accountDisplayName', () => {
  it('shows #ID (display name) - username, leaving out empty parts', () => {
    expect(accountDisplayName({ id: 12, label: 'Shop A', username: 'a@x.vn' })).toBe(
      '#12 (Shop A) - a@x.vn',
    )
    expect(accountDisplayName({ id: 12, label: '', username: 'a@x.vn' })).toBe('#12 - a@x.vn')
    expect(accountDisplayName({ id: 12, label: 'Shop A', username: null })).toBe('#12 (Shop A)')
    expect(accountDisplayName({ id: 12, label: '', username: null })).toBe('#12')
  })
})
