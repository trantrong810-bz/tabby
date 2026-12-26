import { render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createMockApi } from '../test-api'
import { TabArea } from './TabArea'

let resize: () => void = () => undefined
const disconnect = vi.fn()

beforeEach(() => {
  window.api = createMockApi()
  disconnect.mockClear()
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(cb: () => void) {
        resize = cb
      }
      observe() {}
      disconnect = disconnect
    },
  )
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue({
    left: 260.4,
    top: 88.6,
    width: 1019.5,
    height: 711,
  } as DOMRect)
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('TabArea', () => {
  it('reports its rounded position to main', () => {
    render(<TabArea hidden={false} />)
    expect(screen.getByTestId('tab-area')).toBeTruthy()
    expect(window.api.setTabArea).toHaveBeenLastCalledWith({
      x: 260,
      y: 89,
      width: 1020,
      height: 711,
    })
  })

  it('reports again when resized', () => {
    render(<TabArea hidden={false} />)
    vi.mocked(window.api.setTabArea).mockClear()
    resize()
    expect(window.api.setTabArea).toHaveBeenCalledTimes(1)
  })

  it('hides the page while hidden and on unmount', () => {
    const { rerender, unmount } = render(<TabArea hidden={false} />)
    rerender(<TabArea hidden={true} />)
    expect(window.api.setTabArea).toHaveBeenLastCalledWith(null)
    rerender(<TabArea hidden={false} />)
    unmount()
    expect(window.api.setTabArea).toHaveBeenLastCalledWith(null)
    expect(disconnect).toHaveBeenCalled()
  })
})

/** Hình chiếu của trang đang xem khi bảng chọn hay hộp thoại che trang (docs/plans/trang-phia-sau.md). */
describe('TabArea mirrors the page while it is covered', () => {
  interface Capture {
    stop: ReturnType<typeof vi.fn>
    resolve: () => Promise<void>
    reject: () => Promise<void>
  }
  let captures: Capture[] = []
  let frames: (() => void)[] = []
  const getDisplayMedia = vi.fn()
  const hides = (): number =>
    vi.mocked(window.api.setTabArea).mock.calls.filter(([rect]) => rect === null).length
  const mirror = (): HTMLVideoElement => screen.getByTestId('page-mirror')
  const flush = async (): Promise<void> => {
    for (let i = 0; i < 5; i++) await Promise.resolve()
  }

  beforeEach(() => {
    vi.useFakeTimers()
    captures = []
    frames = []
    getDisplayMedia.mockReset().mockImplementation(
      () =>
        new Promise((resolve, reject) => {
          const stop = vi.fn()
          captures.push({
            stop,
            resolve: () => {
              resolve({ getTracks: () => [{ stop }] })
              return flush()
            },
            reject: () => {
              reject(new Error('NotAllowedError'))
              return flush()
            },
          })
        }),
    )
    vi.stubGlobal('navigator', { ...navigator, mediaDevices: { getDisplayMedia } })
    vi.stubGlobal('devicePixelRatio', 2)
    Object.assign(HTMLVideoElement.prototype, {
      requestVideoFrameCallback: (cb: () => void) => frames.push(cb),
      cancelVideoFrameCallback: () => undefined,
    })
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined)
    let source: unknown = null
    Object.defineProperty(HTMLMediaElement.prototype, 'srcObject', {
      configurable: true,
      get: () => source,
      set: (value: unknown) => {
        source = value
      },
    })
  })

  afterEach(() => {
    vi.useRealTimers()
    Reflect.deleteProperty(HTMLVideoElement.prototype, 'requestVideoFrameCallback')
    Reflect.deleteProperty(HTMLVideoElement.prototype, 'cancelVideoFrameCallback')
    Reflect.deleteProperty(HTMLMediaElement.prototype, 'srcObject')
  })

  const cover = (pageKey = '1:1') => {
    const view = render(<TabArea hidden={false} pageKey={pageKey} />)
    view.rerender(<TabArea hidden={true} pageKey={pageKey} />)
    return view
  }

  it('keeps the page until the first mirrored frame is there', async () => {
    cover()
    expect(getDisplayMedia).toHaveBeenCalledWith({
      audio: false,
      video: { width: 2039, height: 1422, frameRate: 30 },
    })
    await captures[0]!.resolve()
    expect(mirror().srcObject).not.toBeNull()
    expect(hides()).toBe(0)
    frames[0]!()
    expect(hides()).toBe(1)
    vi.advanceTimersByTime(1000)
    expect(hides()).toBe(1)
  })

  it('hides the page anyway when the mirror is refused or slow', async () => {
    const view = cover()
    await captures[0]!.reject()
    expect(hides()).toBe(1)
    view.unmount()

    vi.mocked(window.api.setTabArea).mockClear()
    cover()
    vi.advanceTimersByTime(299)
    expect(hides()).toBe(0)
    vi.advanceTimersByTime(1)
    expect(hides()).toBe(1)
    await captures[1]!.resolve()
    frames[0]!()
    expect(mirror().srcObject).not.toBeNull()
    expect(hides()).toBe(1)
  })

  it('shows the page at once and stops the mirror a moment later', async () => {
    const view = cover()
    await captures[0]!.resolve()
    frames[0]!()
    view.rerender(<TabArea hidden={false} pageKey="1:1" />)
    expect(window.api.setTabArea).toHaveBeenLastCalledWith(expect.objectContaining({ x: 260 }))
    expect(captures[0]!.stop).not.toHaveBeenCalled()
    vi.advanceTimersByTime(200)
    expect(captures[0]!.stop).toHaveBeenCalledTimes(1)
    expect(mirror().srcObject).toBeNull()
  })

  it('drops a mirror that arrives after the page is back', async () => {
    const view = cover()
    view.rerender(<TabArea hidden={false} pageKey="1:1" />)
    vi.advanceTimersByTime(1000)
    await captures[0]!.resolve()
    expect(captures[0]!.stop).toHaveBeenCalled()
    expect(mirror().srcObject).toBeNull()
    expect(hides()).toBe(0)
  })

  it('covering again right away keeps the new mirror', async () => {
    const view = cover()
    await captures[0]!.resolve()
    frames[0]!()
    view.rerender(<TabArea hidden={false} pageKey="1:1" />)
    vi.advanceTimersByTime(50)
    view.rerender(<TabArea hidden={true} pageKey="1:1" />)
    await captures[1]!.resolve()
    vi.advanceTimersByTime(1000)
    expect(captures[0]!.stop).toHaveBeenCalled()
    expect(captures[1]!.stop).not.toHaveBeenCalled()
    expect(mirror().srcObject).not.toBeNull()
  })

  it('mirrors the new page when it changes while covered', async () => {
    const view = cover('1:1')
    await captures[0]!.resolve()
    frames[0]!()
    view.rerender(<TabArea hidden={true} pageKey="2:7" />)
    expect(getDisplayMedia).toHaveBeenCalledTimes(2)
    await captures[1]!.resolve()
    expect(captures[0]!.stop).toHaveBeenCalled()
    expect(captures[1]!.stop).not.toHaveBeenCalled()
    expect(mirror().srcObject).not.toBeNull()
  })

  it('stops a lingering mirror when the area goes away', async () => {
    const view = cover()
    await captures[0]!.resolve()
    view.rerender(<TabArea hidden={false} pageKey="1:1" />)
    view.unmount()
    expect(captures[0]!.stop).toHaveBeenCalledTimes(1)
  })

  it('stops everything on unmount', async () => {
    const view = cover()
    await captures[0]!.resolve()
    view.unmount()
    expect(captures[0]!.stop).toHaveBeenCalled()
    expect(hides()).toBe(1)
    vi.advanceTimersByTime(1000)
    expect(hides()).toBe(1)
  })
})
