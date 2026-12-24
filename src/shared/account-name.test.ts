import { describe, expect, it } from 'vitest'
import { accountDisplayName, accountShortName } from './account-name'

describe('accountDisplayName', () => {
  it('shows #ID (nickname) - username, leaving out empty parts', () => {
    expect(accountDisplayName({ id: 12, nickname: 'Shop A', username: 'a@x.vn' })).toBe(
      '#12 (Shop A) - a@x.vn',
    )
    expect(accountDisplayName({ id: 12, nickname: '', username: 'a@x.vn' })).toBe('#12 - a@x.vn')
    expect(accountDisplayName({ id: 12, nickname: 'Shop A', username: null })).toBe('#12 (Shop A)')
    expect(accountDisplayName({ id: 12, nickname: '', username: null })).toBe('#12')
  })
})

describe('accountShortName', () => {
  it('drops the username when there is a nickname', () => {
    expect(accountShortName({ id: 6, nickname: 'Thư 6', username: 'a@x.vn' })).toBe('#6 (Thư 6)')
    expect(accountShortName({ id: 6, nickname: '', username: 'a@x.vn' })).toBe('#6 - a@x.vn')
    expect(accountShortName({ id: 6, nickname: '', username: null })).toBe('#6')
  })
})
