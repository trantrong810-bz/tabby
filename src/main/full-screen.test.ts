import { describe, expect, it, vi } from 'vitest'
import { FullScreen } from './full-screen'

function setup() {
  const exitPage = vi.fn()
  const exitWindow = vi.fn()
  const a = { name: 'a' }
  const b = { name: 'b' }
  return {
    full: new FullScreen<{ name: string }>({ exitPage, exitWindow }),
    exitPage,
    exitWindow,
    a,
    b,
  }
}

describe('FullScreen', () => {
  it('keeps the page on screen as current until it leaves', () => {
    const { full, a, b, exitPage } = setup()
    expect(full.current).toBeNull()
    full.entered(a, a)
    full.entered(a, a)
    expect(full.current).toBe(a)
    expect(full.left(b)).toBe(false)
    expect(full.current).toBe(a)
    expect(full.left(a)).toBe(true)
    expect(full.current).toBeNull()
    expect(full.left(a)).toBe(false)
    expect(exitPage).not.toHaveBeenCalled()
  })

  it('sends a page that is not on screen straight back', () => {
    const { full, a, b, exitPage } = setup()
    full.entered(a, a)
    full.entered(b, a)
    expect(exitPage.mock.calls).toEqual([[b]])
    expect(full.current).toBe(a)
    full.left(a)
    full.entered(b, null)
    expect(full.current).toBeNull()
  })

  it('replaces the previous full screen page', () => {
    const { full, a, b, exitPage } = setup()
    full.entered(a, a)
    full.entered(b, b)
    expect(full.current).toBe(b)
    expect(exitPage.mock.calls).toEqual([[a]])
  })

  it('makes the page leave when it is no longer the one on screen', () => {
    const { full, a, b, exitPage } = setup()
    full.keepOnly(null)
    full.entered(a, a)
    full.keepOnly(a)
    expect(exitPage).not.toHaveBeenCalled()
    exitPage.mockImplementation(() => expect(full.current).toBeNull())
    full.keepOnly(b)
    expect(exitPage.mock.calls).toEqual([[a]])
    full.entered(a, a)
    full.keepOnly(null)
    expect(exitPage).toHaveBeenCalledTimes(2)
  })

  it('shrinks the window when the full screen page is closed', () => {
    const { full, a, b, exitPage, exitWindow } = setup()
    full.entered(a, a)
    full.closed(b)
    expect(exitWindow).not.toHaveBeenCalled()
    full.closed(a)
    expect(full.current).toBeNull()
    expect(exitWindow).toHaveBeenCalledTimes(1)
    expect(exitPage).not.toHaveBeenCalled()
  })
})
