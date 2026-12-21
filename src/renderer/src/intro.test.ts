import { describe, expect, it } from 'vitest'
import { INTRO_SEEN_KEY, takeFirstLaunch } from './intro'

describe('takeFirstLaunch', () => {
  it('is true once, then remembers', () => {
    localStorage.removeItem(INTRO_SEEN_KEY)
    expect(takeFirstLaunch(localStorage)).toBe(true)
    expect(localStorage.getItem(INTRO_SEEN_KEY)).toBe('1')
    expect(takeFirstLaunch(localStorage)).toBe(false)
  })

  it('is false when storage fails', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked')
      },
    } as unknown as Storage
    expect(takeFirstLaunch(broken)).toBe(false)
  })
})
