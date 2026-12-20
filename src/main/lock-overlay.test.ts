import { describe, expect, it, vi } from 'vitest'
import { LockOverlay, type LockOverlayView } from './lock-overlay'

function setup(focused = true) {
  const listeners: Record<string, () => void> = {}
  const setBounds = vi.fn()
  const focus = vi.fn()
  const view: LockOverlayView = {
    setBounds,
    focus,
    onBlur: (fn: () => void) => {
      listeners.blur = fn
    },
  }
  const deps = {
    createView: vi.fn(() => view),
    addView: vi.fn(),
    removeView: vi.fn(),
    bounds: vi.fn(() => ({ x: 0, y: 0, width: 1280, height: 800 })),
    windowFocused: vi.fn(() => focused),
  }
  return { view: { setBounds, focus }, deps, listeners, overlay: new LockOverlay(deps) }
}

describe('LockOverlay', () => {
  it('creates the view once, puts it on top, fills the window and takes focus', () => {
    const { overlay, deps, view } = setup()
    overlay.show()
    overlay.hide()
    overlay.show()
    expect(deps.createView).toHaveBeenCalledTimes(1)
    expect(deps.addView).toHaveBeenCalledTimes(2)
    expect(view.setBounds).toHaveBeenLastCalledWith({ x: 0, y: 0, width: 1280, height: 800 })
    expect(view.focus).toHaveBeenCalled()
    expect(overlay.shown).toBe(true)
  })

  it('removes the view when hidden and ignores a second hide', () => {
    const { overlay, deps } = setup()
    overlay.hide()
    expect(deps.removeView).not.toHaveBeenCalled()
    overlay.show()
    overlay.hide()
    overlay.hide()
    expect(deps.removeView).toHaveBeenCalledTimes(1)
    expect(overlay.shown).toBe(false)
  })

  it('raises itself above views added later', () => {
    const { overlay, deps } = setup()
    overlay.raise()
    expect(deps.addView).not.toHaveBeenCalled()
    overlay.show()
    overlay.raise()
    expect(deps.removeView).toHaveBeenCalledTimes(1)
    expect(deps.addView).toHaveBeenCalledTimes(2)
  })

  it('follows the window size only while shown', () => {
    const { overlay, deps, view } = setup()
    overlay.resize()
    expect(view.setBounds).not.toHaveBeenCalled()
    overlay.show()
    deps.bounds.mockReturnValue({ x: 0, y: 0, width: 900, height: 600 })
    overlay.resize()
    expect(view.setBounds).toHaveBeenLastCalledWith({ x: 0, y: 0, width: 900, height: 600 })
  })

  it('takes focus back while shown and the window is focused', () => {
    const { overlay, view, listeners } = setup()
    overlay.show()
    view.focus.mockClear()
    listeners.blur!()
    expect(view.focus).toHaveBeenCalledTimes(1)
    overlay.hide()
    listeners.blur!()
    expect(view.focus).toHaveBeenCalledTimes(1)
  })

  it('does not fight for focus when the window is in the background', () => {
    const { overlay, view, listeners } = setup(false)
    overlay.show()
    expect(view.focus).not.toHaveBeenCalled()
    listeners.blur!()
    expect(view.focus).not.toHaveBeenCalled()
    overlay.windowFocused()
    expect(view.focus).toHaveBeenCalledTimes(1)
    overlay.hide()
    overlay.windowFocused()
    expect(view.focus).toHaveBeenCalledTimes(1)
  })
})
