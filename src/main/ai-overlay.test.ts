import { describe, expect, it } from 'vitest'
import type { Rect } from '../shared/types'
import { AiOverlay, type AiOverlayInput, layoutAiOverlay, PANEL_RAISE } from './ai-overlay'

const input: AiOverlayInput = {
  window: { width: 1280, height: 760 },
  page: { x: 300, y: 80, width: 980, height: 680 },
  mark: 'control',
  panel: true,
  raised: false,
  rounded: false,
  pillSize: { width: 401, height: 40 },
  panelSize: { width: 272, height: 190 },
  panelOffset: { x: 0, y: 0 },
}

describe('layoutAiOverlay', () => {
  it('frames the page, puts the pill at the top middle and the panel in the corner', () => {
    expect(layoutAiOverlay(input)).toEqual({
      top: { x: 300, y: 80, width: 980, height: 3 },
      bottom: { x: 300, y: 757, width: 980, height: 3 },
      left: { x: 300, y: 83, width: 3, height: 674 },
      right: { x: 1277, y: 83, width: 3, height: 674 },
      pill: { x: 590, y: 80, width: 401, height: 40 },
      panel: { x: 1008, y: 570, width: 272, height: 190 },
    })
  })

  it('draws one frame under a rounded page instead of four strips', () => {
    const control = layoutAiOverlay({ ...input, rounded: true })
    expect(control.frame).toEqual({ x: 297, y: 77, width: 986, height: 686 })
    expect(Object.keys(control).sort()).toEqual(['frame', 'panel', 'pill'])
    expect(layoutAiOverlay({ ...input, rounded: true, mark: 'view' }).frame).toEqual({
      x: 298,
      y: 78,
      width: 984,
      height: 684,
    })
    expect(layoutAiOverlay({ ...input, rounded: true, mark: 'stopped' }).frame).toBeUndefined()
    expect(layoutAiOverlay(input).frame).toBeUndefined()
  })

  it('uses a thinner frame for view only, and only the pill when stopped', () => {
    const view = layoutAiOverlay({ ...input, mark: 'view' })
    expect(view.top!.height).toBe(2)
    expect(view.left).toEqual({ x: 300, y: 82, width: 2, height: 676 })
    expect(Object.keys(layoutAiOverlay({ ...input, mark: 'stopped' })).sort()).toEqual([
      'panel',
      'pill',
    ])
  })

  it('shows only the panel when the AI is elsewhere or the page is hidden', () => {
    expect(Object.keys(layoutAiOverlay({ ...input, mark: null }))).toEqual(['panel'])
    expect(Object.keys(layoutAiOverlay({ ...input, page: null }))).toEqual(['panel'])
    expect(layoutAiOverlay({ ...input, page: null, panel: false })).toEqual({})
  })

  it('lifts the panel above a bottom bar and never makes the pill wider than the page', () => {
    expect(layoutAiOverlay({ ...input, raised: true }).panel!.y).toBe(570 - PANEL_RAISE)
    const narrow = layoutAiOverlay({ ...input, page: { ...input.page!, width: 300 } })
    expect(narrow.pill).toEqual({ x: 300, y: 80, width: 300, height: 40 })
  })

  it('keeps the panel inside the window', () => {
    const at = (x: number, y: number, window = input.window) =>
      layoutAiOverlay({ ...input, window, panelOffset: { x, y } }).panel
    expect(at(-100, -50)).toMatchObject({ x: 908, y: 520 })
    expect(at(-9999, -9999)).toMatchObject({ x: 0, y: 0 })
    expect(at(50, 50)).toMatchObject({ x: 1008, y: 570 })
    expect(at(0, 0, { width: 200, height: 100 })).toMatchObject({ x: 0, y: 0 })
  })
})

function setup() {
  const stack: string[] = []
  const calls: string[] = []
  const rects = new Map<string, Rect>()
  const overlay = new AiOverlay({
    add: (l) => {
      stack.push(l)
      calls.push(`add ${l}`)
    },
    remove: (l) => {
      stack.splice(stack.indexOf(l), 1)
      calls.push(`remove ${l}`)
    },
    setBounds: (l, r) => {
      rects.set(l, r)
      calls.push(`bounds ${l}`)
    },
  })
  overlay.setSize('pill', input.pillSize)
  overlay.setSize('panel', input.panelSize)
  return { overlay, stack, calls, rects }
}

const { window, page, mark, panel, raised } = input
const shown = { window, page, mark, panel, raised }

describe('AiOverlay', () => {
  it('shows nothing until the AI works', () => {
    const { overlay, calls } = setup()
    overlay.update({ window })
    overlay.raise()
    expect(calls).toEqual([])
  })

  it('adds the layers in order, then changes only what moved', () => {
    const { overlay, stack, calls } = setup()
    overlay.update(shown)
    expect(stack).toEqual(['top', 'bottom', 'left', 'right', 'pill', 'panel'])
    calls.length = 0
    overlay.update(shown)
    expect(calls).toEqual([])
    overlay.setSize('panel', { width: 272, height: 100 })
    expect(calls).toEqual(['bounds panel'])
  })

  it('removes what is no longer needed and adds it back under the panel', () => {
    const { overlay, stack, calls } = setup()
    overlay.update(shown)
    overlay.update({ page: null })
    expect(stack).toEqual(['panel'])
    calls.length = 0
    overlay.update({ page, mark: 'view' })
    expect(stack).toEqual(['top', 'bottom', 'left', 'right', 'pill', 'panel'])
    overlay.update({ mark: null, panel: false })
    expect(stack).toEqual([])
  })

  it('raises every visible layer in order', () => {
    const { overlay, stack, calls } = setup()
    overlay.update({ ...shown, mark: 'stopped' })
    stack.push('web page')
    calls.length = 0
    overlay.raise()
    expect(stack).toEqual(['web page', 'pill', 'panel'])
    expect(calls.some((c) => c.startsWith('bounds'))).toBe(false)
  })

  it('drags the panel and follows the pointer back right after hitting an edge', () => {
    const { overlay, rects } = setup()
    overlay.update(shown)
    overlay.movePanel(-100, -20)
    expect(rects.get('panel')).toMatchObject({ x: 908, y: 550 })
    overlay.movePanel(5000, 5000)
    overlay.movePanel(-10, -10)
    expect(rects.get('panel')).toMatchObject({ x: 998, y: 560 })
  })
})
