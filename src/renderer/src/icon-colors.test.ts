import { describe, expect, it } from 'vitest'
import { ICON_BG_COLORS, MIN_TILE_CONTRAST, contrast, tileTones } from './icon-colors'

describe('icon tile tones (Teams-style)', () => {
  it('pairs a light tint with a dark shade of the same color, and the reverse for dark areas', () => {
    const t = tileTones('#d13438')
    expect(t.lightBg).toBe('#f1c2c3')
    expect(t.lightFg).toBe('#691a1c')
    expect(t.darkBg).toBe('#5e1719')
    expect(t.darkFg).toBe('#edaeaf')
  })

  it('keeps the stroke readable on every color, presets and extremes alike', () => {
    const all = [...ICON_BG_COLORS.map((c) => c.value), '#ffffff', '#000000', '#aaff00', '#fde300']
    for (const hex of all) {
      const t = tileTones(hex)
      expect(contrast(t.lightFg, t.lightBg)).toBeGreaterThanOrEqual(MIN_TILE_CONTRAST)
      expect(contrast(t.darkFg, t.darkBg)).toBeGreaterThanOrEqual(MIN_TILE_CONTRAST)
    }
  })
})
