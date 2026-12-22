import { describe, expect, it } from 'vitest'
import { placeFloating } from './floating'

const bounds = { left: 0, top: 0, right: 1000, bottom: 600 }
const size = { width: 200, height: 180 }

describe('placeFloating', () => {
  it('opens below the anchor, aligned to its right edge', () => {
    const anchor = { left: 300, right: 330, top: 100, bottom: 130 }
    expect(placeFloating(anchor, size, bounds, 'end')).toEqual({ left: 130, top: 132 })
  })

  it('flips above near the bottom edge', () => {
    const anchor = { left: 300, right: 330, top: 560, bottom: 590 }
    expect(placeFloating(anchor, size, bounds, 'end').top).toBe(378)
  })

  it('stays inside the bounds on both sides', () => {
    expect(
      placeFloating({ left: 990, right: 990, top: 10, bottom: 10 }, size, bounds, 'start').left,
    ).toBe(796)
    expect(
      placeFloating({ left: 5, right: 20, top: 10, bottom: 10 }, size, bounds, 'end').left,
    ).toBe(4)
  })

  it('pins to the top when the menu is taller than the space', () => {
    const tall = { width: 200, height: 700 }
    expect(
      placeFloating({ left: 5, right: 20, top: 300, bottom: 320 }, tall, bounds, 'end').top,
    ).toBe(4)
  })
})
