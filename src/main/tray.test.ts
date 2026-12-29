import { describe, expect, it, vi } from 'vitest'
import { BackgroundMode, trayMenu, trayNotice } from './tray'

describe('trayMenu', () => {
  it('opens and quits; nothing else when there is nothing to lock or install', () => {
    expect(trayMenu({ canLock: false, updateVersion: null }, 'vi')).toEqual([
      { action: 'open', label: 'Mở Tabby' },
      'separator',
      { action: 'quit', label: 'Thoát' },
    ])
  })

  it('adds locking and installing a downloaded update', () => {
    expect(trayMenu({ canLock: true, updateVersion: '0.68.0' }, 'vi')).toEqual([
      { action: 'open', label: 'Mở Tabby' },
      { action: 'lock', label: 'Khóa' },
      'separator',
      { action: 'update', label: 'Khởi động lại để cập nhật 0.68.0' },
      { action: 'quit', label: 'Thoát' },
    ])
    expect(trayMenu({ canLock: true, updateVersion: '0.68.0' }, 'en')).toEqual([
      { action: 'open', label: 'Open Tabby' },
      { action: 'lock', label: 'Lock' },
      'separator',
      { action: 'update', label: 'Restart to update to 0.68.0' },
      { action: 'quit', label: 'Quit' },
    ])
  })
})

describe('trayNotice', () => {
  it('says where the app went and how to quit', () => {
    expect(trayNotice('hidden', 'vi')).toEqual({
      title: 'Tabby vẫn đang chạy ở khay hệ thống',
      body: 'Các tài khoản vẫn nhận tin nhắn. Muốn thoát hẳn, bấm chuột phải vào icon Tabby ở khay rồi chọn Thoát.',
    })
    expect(trayNotice('hidden', 'en')).toEqual({
      title: 'Tabby is still running in the system tray',
      body: 'Your accounts keep receiving messages. To quit, right-click the Tabby icon in the tray and choose Quit.',
    })
  })

  it('asks for the PIN after Windows starts the app', () => {
    expect(trayNotice('pin', 'vi')).toEqual({
      title: 'Tabby đang chờ mã PIN',
      body: 'Bấm để nhập mã PIN. Các tài khoản chỉ chạy sau khi mở khóa.',
    })
    expect(trayNotice('pin', 'en')).toEqual({
      title: 'Tabby is waiting for your PIN',
      body: 'Click to enter it. Accounts only run after you unlock.',
    })
  })
})

const choice = { startupMode: 'continue' as const, startupAccounts: [3] }

function setup(saved: Record<string, string> = {}, login: boolean | null = false) {
  const store = new Map(Object.entries(saved))
  let enabled = login
  const deps = {
    read: (key: string) => store.get(key) ?? null,
    write: vi.fn((key: string, value: string) => void store.set(key, value)),
    notify: vi.fn(),
    loginItem: {
      get: () => enabled,
      set: vi.fn((next: boolean) => {
        enabled = next
      }),
    },
    startup: { choice: () => choice, setChoice: vi.fn() },
  }
  return { mode: new BackgroundMode(deps), deps, store }
}

describe('BackgroundMode', () => {
  it('goes to the tray by default and does not start with Windows', () => {
    expect(setup().mode.behavior()).toEqual({
      closeToTray: true,
      startWithWindows: false,
      ...choice,
    })
  })

  it('remembers the choice for X', () => {
    const { mode, deps, store } = setup()
    expect(mode.set({ closeToTray: false })).toEqual({
      closeToTray: false,
      startWithWindows: false,
      ...choice,
    })
    expect(store.get('tray.closeToTray')).toBe('0')
    expect(mode.keepOnClose()).toBe(false)
    expect(deps.loginItem.set).not.toHaveBeenCalled()
    expect(mode.set({ closeToTray: true }).closeToTray).toBe(true)
    expect(mode.keepOnClose()).toBe(true)
  })

  it('starts with Windows only where that is possible', () => {
    const real = setup()
    expect(real.mode.set({ startWithWindows: true })).toEqual({
      closeToTray: true,
      startWithWindows: true,
      ...choice,
    })
    expect(real.deps.write).not.toHaveBeenCalled()
    const dev = setup({}, null)
    expect(dev.mode.set({ startWithWindows: true }).startWithWindows).toBeNull()
    expect(dev.deps.loginItem.set).not.toHaveBeenCalled()
  })

  it('passes the startup choice on', () => {
    const { mode, deps } = setup()
    mode.set({ startupMode: 'welcome', startupAccounts: [2] })
    expect(deps.startup.setChoice).toHaveBeenCalledWith({
      startupMode: 'welcome',
      startupAccounts: [2],
    })
  })

  it('explains itself once, the first time it hides', () => {
    const { mode, deps } = setup()
    expect(mode.keepOnClose()).toBe(true)
    expect(mode.keepOnClose()).toBe(true)
    expect(deps.notify).toHaveBeenCalledTimes(1)
    expect(deps.notify).toHaveBeenCalledWith('hidden')
    const later = setup({ 'tray.noticeShown': '1' })
    expect(later.mode.keepOnClose()).toBe(true)
    expect(later.deps.notify).not.toHaveBeenCalled()
  })

  it('lets a real quit through without a notice', () => {
    const { mode, deps } = setup()
    mode.allowQuit()
    expect(mode.keepOnClose()).toBe(false)
    expect(deps.notify).not.toHaveBeenCalled()
  })
})
