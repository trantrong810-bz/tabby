import { beforeEach, describe, expect, it, vi } from 'vitest'

const fake = vi.hoisted(() => {
  const listeners = new Map<string, (...args: never[]) => void>()
  const state = { destroyed: false, minimized: false }
  const webContents = {
    send: vi.fn(),
    setWindowOpenHandler: vi.fn(),
    on: vi.fn((name: string, fn: () => void) => listeners.set(`page:${name}`, fn)),
  }
  const win = {
    webContents,
    on: vi.fn((name: string, fn: () => void) => listeners.set(name, fn)),
    isDestroyed: () => state.destroyed,
    isMinimized: () => state.minimized,
    restore: vi.fn(),
    show: vi.fn(),
    focus: vi.fn(),
    loadFile: vi.fn(() => Promise.resolve()),
    loadURL: vi.fn(() => Promise.resolve()),
    getContentSize: () => [900, 600],
  }
  return { listeners, state, webContents, win }
})
vi.mock('electron', () => ({
  BrowserWindow: vi.fn(function () {
    return fake.win
  }),
}))
const { createAppWindow, rendererFile } = await import('./app-window')

describe('app window', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    fake.listeners.clear()
    Object.assign(fake.state, { destroyed: false, minimized: false })
  })

  it('shows itself when ready, except when Windows starts the app', () => {
    createAppWindow('modern', false)
    expect(fake.win.loadFile).toHaveBeenCalledWith(rendererFile)
    fake.listeners.get('ready-to-show')!()
    expect(fake.win.show).toHaveBeenCalledTimes(1)
    fake.listeners.clear()
    createAppWindow('modern', true)
    expect(fake.listeners.has('ready-to-show')).toBe(false)
  })

  it('opens no window and stays on the app page', () => {
    createAppWindow('modern', false)
    const handler = fake.webContents.setWindowOpenHandler.mock.calls[0]![0] as () => unknown
    expect(handler()).toEqual({ action: 'deny' })
    const event = { preventDefault: vi.fn() }
    fake.listeners.get('page:will-navigate')!(event as never, 'https://evil.test/' as never)
    expect(event.preventDefault).toHaveBeenCalledTimes(1)
  })

  it('sends and shows until the window is gone', () => {
    const app = createAppWindow('modern', false)
    app.send('x:changed', 1, 'a')
    expect(fake.webContents.send).toHaveBeenCalledWith('x:changed', 1, 'a')
    fake.state.minimized = true
    app.show()
    expect(fake.win.restore).toHaveBeenCalledTimes(1)
    expect(fake.win.focus).toHaveBeenCalledTimes(1)
    expect(app.area()).toEqual({ x: 0, y: 0, width: 900, height: 600 })
    fake.state.destroyed = true
    app.send('x:changed')
    app.show()
    expect(fake.webContents.send).toHaveBeenCalledTimes(1)
    expect(fake.win.show).toHaveBeenCalledTimes(1)
  })
})
