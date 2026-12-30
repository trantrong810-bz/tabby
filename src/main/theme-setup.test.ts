import { describe, expect, it, vi } from 'vitest'
import { IPC_EVENTS } from '../shared/ipc-contract'

vi.mock('electron', () => ({
  nativeTheme: { shouldUseDarkColors: false, themeSource: 'system', on: vi.fn() },
}))
const { setupTheme } = await import('./theme-setup')

describe('setupTheme', () => {
  it('recolors the window and tells its pages, but not once the app is quitting', () => {
    const setup = setupTheme({ get: () => null, set: vi.fn() })
    const send = vi.fn()
    const view = { webContents: { isDestroyed: () => false, send } }
    const state = { quitting: false }
    const setBackgroundColor = vi.fn()
    setup.attach({
      win: {
        isDestroyed: () => false,
        setTitleBarOverlay: vi.fn(),
        setBackgroundColor,
        webContents: view.webContents,
      } as never,
      pages: () => [view as never],
      quitting: () => state.quitting,
    })
    setup.theme.set('dark')
    expect(setBackgroundColor).toHaveBeenCalledTimes(1)
    expect(send.mock.calls).toEqual(
      Array(2).fill([IPC_EVENTS.themeChanged, { choice: 'dark', theme: 'dark' }]),
    )
    state.quitting = true
    setup.theme.set('light')
    expect(send).toHaveBeenCalledTimes(2)
  })
})
