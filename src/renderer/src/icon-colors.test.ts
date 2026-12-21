import { describe, expect, it } from 'vitest'
import { ICON_BG_COLORS, inkContrast, isTooLightForInk } from './icon-colors'

describe('icon background colors', () => {
  it('keep the near-white stroke readable on every preset', () => {
    for (const c of ICON_BG_COLORS) expect(inkContrast(c.value)).toBeGreaterThanOrEqual(4.5)
  })

  it('flags light custom colors', () => {
    expect(isTooLightForInk('#f2cc60')).toBe(true)
    expect(isTooLightForInk('#ffffff')).toBe(true)
    expect(isTooLightForInk('#1f2328')).toBe(false)
  })
})
