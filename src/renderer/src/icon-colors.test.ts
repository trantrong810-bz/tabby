import { describe, expect, it } from 'vitest'
import { ICON_BG_COLORS, MIN_INK_CONTRAST, darkenForInk, inkContrast } from './icon-colors'

describe('icon background colors', () => {
  it('keep the near-white stroke readable on every preset', () => {
    for (const c of ICON_BG_COLORS) expect(inkContrast(c.value)).toBeGreaterThanOrEqual(4.5)
  })

  it('darkens light custom colors until the stroke is readable, keeping dark ones', () => {
    for (const light of ['#f2cc60', '#ffffff', '#f4a3c8', '#aaff00']) {
      const dark = darkenForInk(light)
      expect(inkContrast(dark)).toBeGreaterThanOrEqual(MIN_INK_CONTRAST)
      expect(inkContrast(dark)).toBeLessThan(MIN_INK_CONTRAST + 0.6)
    }
    // Giữ sắc màu: vàng vẫn là vàng (đỏ > lục > lam).
    const n = Number.parseInt(darkenForInk('#f2cc60').slice(1), 16)
    expect((n >> 16) & 255).toBeGreaterThan((n >> 8) & 255)
    expect((n >> 8) & 255).toBeGreaterThan(n & 255)
    expect(darkenForInk('#1F2328')).toBe('#1f2328')
    for (const c of ICON_BG_COLORS) expect(darkenForInk(c.value)).toBe(c.value)
  })
})
