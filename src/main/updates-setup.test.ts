import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => {
  const handlers = new Map<string, (arg: unknown) => void>()
  const autoUpdater = {
    autoDownload: true,
    autoInstallOnAppQuit: false,
    logger: null as unknown,
    checkForUpdates: vi.fn(() => Promise.resolve(null)),
    downloadUpdate: vi.fn(() => Promise.resolve(null)),
    quitAndInstall: vi.fn(),
    on: vi.fn((event: string, fn: (arg: unknown) => void) => {
      handlers.set(event, fn)
    }),
  }
  return {
    handlers,
    autoUpdater,
    app: {
      isPackaged: false,
      getPath: vi.fn(() => '/opt/Tabby/Tabby.exe'),
      getName: vi.fn(() => 'Tabby'),
    },
    shell: { openExternal: vi.fn() },
  }
})

vi.mock('electron', () => ({ app: h.app, shell: h.shell }))
vi.mock('electron-updater', () => ({ default: { autoUpdater: h.autoUpdater } }))

import { setupUpdates } from './updates-setup'

const HOUR_MS = 60 * 60 * 1000

describe('setupUpdates', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.clearAllMocks()
    h.handlers.clear()
    h.autoUpdater.autoDownload = true
    h.autoUpdater.autoInstallOnAppQuit = false
    h.app.isPackaged = false
  })

  afterEach(() => {
    vi.clearAllTimers()
    vi.useRealTimers()
  })

  it('không đóng gói: không bao giờ đụng tới autoUpdater', () => {
    const publish = vi.fn()
    setupUpdates(publish)
    vi.advanceTimersByTime(7 * HOUR_MS)

    expect(h.autoUpdater.checkForUpdates).not.toHaveBeenCalled()
    expect(h.autoUpdater.on).not.toHaveBeenCalled()
    expect(h.autoUpdater.autoDownload).toBe(true)
    expect(h.autoUpdater.autoInstallOnAppQuit).toBe(false)
    expect(publish).not.toHaveBeenCalled()
  })

  it('đóng gói: cấu hình autoUpdater và kiểm tra sau 10 giây, rồi mỗi 6 giờ', () => {
    h.app.isPackaged = true
    setupUpdates(vi.fn())

    expect(h.autoUpdater.autoDownload).toBe(false)
    expect(h.autoUpdater.autoInstallOnAppQuit).toBe(true)

    vi.advanceTimersByTime(9_999)
    expect(h.autoUpdater.checkForUpdates).not.toHaveBeenCalled()

    vi.advanceTimersByTime(1)
    expect(h.autoUpdater.checkForUpdates).toHaveBeenCalledTimes(1)

    // Chu kỳ 6 giờ tính từ lúc mở app (t = 0): lần định kỳ đầu tiên vào đúng 6 giờ.
    vi.advanceTimersByTime(6 * HOUR_MS - 10_000 - 1)
    expect(h.autoUpdater.checkForUpdates).toHaveBeenCalledTimes(1)

    vi.advanceTimersByTime(1)
    expect(h.autoUpdater.checkForUpdates).toHaveBeenCalledTimes(2)

    vi.advanceTimersByTime(6 * HOUR_MS)
    expect(h.autoUpdater.checkForUpdates).toHaveBeenCalledTimes(3)
  })

  it('đóng gói: sự kiện update-available được publish', () => {
    h.app.isPackaged = true
    const publish = vi.fn()
    setupUpdates(publish)

    h.handlers.get('update-available')?.({ version: '9.9.9', releaseNotes: undefined })

    expect(publish).toHaveBeenLastCalledWith(
      expect.objectContaining({ status: 'available', version: '9.9.9' }),
    )
  })
})
