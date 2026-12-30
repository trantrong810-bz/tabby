import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { UpdateState } from '../shared/types'
import { setupTray, STARTUP_FLAG, type TraySetupDeps } from './tray-setup'

interface MenuItem {
  type?: string
  label?: string
  click?: () => void
}

const mock = vi.hoisted(() => {
  const handlers = (): Record<string, () => void> => ({})
  return {
    app: {
      isPackaged: false,
      handlers: handlers(),
      on(event: string, handler: () => void) {
        this.handlers[event] = handler
      },
      quit: vi.fn(),
      getLoginItemSettings: vi.fn(),
      setLoginItemSettings: vi.fn(),
    },
    trayHandlers: handlers(),
    menu: [] as unknown[],
  }
})

vi.mock('electron', () => ({
  app: mock.app,
  nativeImage: { createFromPath: (path: string) => path },
  Menu: { buildFromTemplate: (template: unknown[]) => template },
  Tray: class {
    setToolTip(): void {}
    on(event: string, handler: () => void): void {
      mock.trayHandlers[event] = handler
    }
    popUpContextMenu(menu: unknown[]): void {
      mock.menu = menu
    }
  },
}))

function setup(options: { canLock?: boolean; update?: UpdateState } = {}) {
  const winHandlers: Record<string, () => void> = {}
  const store = new Map<string, string>()
  const flush = vi.fn()
  const show = vi.fn<(content: unknown, onClick: () => void) => void>()
  const deps = {
    win: { on: (event: string, handler: () => void) => (winHandlers[event] = handler) },
    icon: 'icon.ico',
    settings: {
      get: (key: string) => store.get(key) ?? null,
      set: (key: string, value: string) => void store.set(key, value),
    },
    startup: {
      choice: () => ({ startupMode: 'continue', startupAccountIds: [] }),
      setChoice: vi.fn(),
      flush,
    },
    toasts: { show },
    language: () => 'en' as const,
    showWindow: vi.fn(),
    canLock: () => options.canLock ?? false,
    lock: vi.fn(),
    updates: { state: () => options.update ?? { status: 'idle' }, install: vi.fn() },
  }
  const result = setupTray(deps as unknown as TraySetupDeps)
  return { ...result, deps, winHandlers, flush, show }
}

function openMenu(): MenuItem[] {
  mock.trayHandlers['right-click']!()
  return mock.menu as MenuItem[]
}

const labels = (): (string | undefined)[] => openMenu().map((i) => i.label ?? i.type)

describe('setupTray', () => {
  beforeEach(() => {
    mock.app.isPackaged = false
    mock.app.handlers = {}
    mock.app.quit.mockReset()
    mock.app.getLoginItemSettings.mockReset()
    mock.trayHandlers = {}
    mock.menu = []
  })

  it('bấm chuột trái thì hiện cửa sổ', () => {
    const { deps } = setup()
    mock.trayHandlers['click']!()
    expect(deps.showWindow).toHaveBeenCalledOnce()
  })

  it('menu chỉ có Khóa khi khóa được, cập nhật khi đã tải xong', () => {
    setup()
    expect(labels()).toEqual(['Open Tabby', 'separator', 'Quit'])
    setup({ canLock: true, update: { status: 'downloaded', version: '1.2.3' } })
    expect(labels()).toEqual([
      'Open Tabby',
      'Lock',
      'separator',
      'Restart to update to 1.2.3',
      'Quit',
    ])
    setup({ update: { status: 'available', version: '1.2.3', notes: [] } })
    expect(labels()).toEqual(['Open Tabby', 'separator', 'Quit'])
  })

  it('mỗi mục gọi đúng hàm', () => {
    const { deps } = setup({ canLock: true, update: { status: 'downloaded', version: '1.2.3' } })
    const click = (label: string): void => openMenu().find((i) => i.label === label)!.click!()
    click('Open Tabby')
    expect(deps.showWindow).toHaveBeenCalledOnce()
    click('Lock')
    expect(deps.lock).toHaveBeenCalledOnce()
    click('Restart to update to 1.2.3')
    expect(deps.updates.install).toHaveBeenCalledOnce()
    click('Quit')
    expect(mock.app.quit).toHaveBeenCalledOnce()
  })

  it('notify hiện thông báo, bấm thì hiện cửa sổ', () => {
    const tray = setup()
    const { deps, show } = tray
    tray.notify('pin')
    expect(show).toHaveBeenCalledWith(
      expect.objectContaining({ title: 'Tabby is waiting for your PIN' }),
      expect.any(Function),
    )
    const onClick = show.mock.calls[0]![1]
    onClick()
    expect(deps.showWindow).toHaveBeenCalledOnce()
  })

  it('before-quit thì X không giữ app lại', () => {
    const { background } = setup()
    expect(background.keepOnClose()).toBe(true)
    mock.app.handlers['before-quit']!()
    expect(background.keepOnClose()).toBe(false)
  })

  it('session-end cũng ghi phiên', () => {
    const { background, winHandlers, flush } = setup()
    winHandlers['session-end']!()
    expect(background.keepOnClose()).toBe(false)
    expect(flush).toHaveBeenCalledOnce()
  })

  it('chưa đóng gói thì không đọc mục tự chạy', () => {
    const { background } = setup()
    expect(background.behavior().startWithWindows).toBeNull()
    expect(mock.app.getLoginItemSettings).not.toHaveBeenCalled()
  })

  it('STARTUP_FLAG', () => {
    expect(STARTUP_FLAG).toBe('--startup')
  })
})
