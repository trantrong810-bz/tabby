import { describe, expect, it } from 'vitest'
import { placeTooltip } from './Tooltip'

const view = { width: 1000 }
const size = { width: 200, height: 30 }

describe('placeTooltip', () => {
  it('sits above the middle of its anchor, the arrow in the middle', () => {
    const anchor = { left: 490, right: 510, top: 300, bottom: 320 }
    expect(placeTooltip(anchor, size, view)).toEqual({
      left: 400,
      top: 262,
      side: 'above',
      arrow: 100,
    })
  })

  it('goes below when there is no room above', () => {
    const anchor = { left: 490, right: 510, top: 20, bottom: 40 }
    expect(placeTooltip(anchor, size, view)).toMatchObject({ top: 48, side: 'below' })
  })

  it('stays in the window, the arrow still on its anchor', () => {
    const right = { left: 960, right: 980, top: 300, bottom: 320 }
    expect(placeTooltip(right, size, view)).toMatchObject({ left: 796, arrow: 174 })
    const left = { left: 0, right: 10, top: 300, bottom: 320 }
    expect(placeTooltip(left, size, view)).toMatchObject({ left: 4, arrow: 12 })
  })
})
