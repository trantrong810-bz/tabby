import { EventEmitter } from 'node:events'
import { describe, expect, it, vi } from 'vitest'
import { IPC_EVENTS } from '../shared/ipc-contract'

const fake = vi.hoisted(() => ({
  items: [] as { submenu: { click(item: unknown, window: unknown): void }[] }[],
}))
vi.mock('electron', () => ({
  Menu: class {
    static getApplicationMenu = () => null
    static setApplicationMenu = () => undefined
    append = (item: never) => void fake.items.push(item)
  },
  MenuItem: class {
    constructor(options: object) {
      Object.assign(this, options)
    }
  },
}))
const { setupShortcuts } = await import('./shortcuts-setup')

function create() {
  const send = vi.fn()
  const ui = Object.assign(new EventEmitter(), { send, focus: vi.fn() })
  const win = { webContents: ui, isDestroyed: () => false }
  const state = { unlocked: true }
  const tabs = { exitFullScreen: vi.fn(), zoomActive: vi.fn() }
  const pageCommand = vi.fn()
  const shortcuts = setupShortcuts({
    win: win as never,
    tabs: () => tabs,
    unlocked: () => state.unlocked,
    pageCommand,
  })
  const page = new EventEmitter()
  shortcuts.watchTab(page as never)
  const press = (target: EventEmitter, key: string, code = '') => {
    const event = { preventDefault: vi.fn() }
    const input = {
      type: 'keyDown',
      key,
      code,
      control: true,
      alt: false,
      shift: false,
      meta: false,
    }
    target.emit('before-input-event', event, input)
    return event.preventDefault.mock.calls.length > 0
  }
  return { win, ui, page, send, state, tabs, press, pageCommand }
}

describe('setupShortcuts', () => {
  it('stops Ctrl+W even while locked, but tells the app only when unlocked', () => {
    const { ui, page, send, state, press } = create()
    state.unlocked = false
    expect(press(ui, 'w', 'KeyW')).toBe(true)
    expect(press(page, 'w', 'KeyW')).toBe(true)
    expect(send).not.toHaveBeenCalled()
    state.unlocked = true
    press(page, 'w', 'KeyW')
    expect(send).toHaveBeenCalledTimes(1)
  })

  it('zooms the shown page from the app frame and from a page', () => {
    const { ui, page, tabs, press } = create()
    expect(press(ui, '=', 'Equal')).toBe(true)
    expect(press(page, '=', 'Equal')).toBe(true)
    expect(tabs.zoomActive).toHaveBeenCalledTimes(2)
  })

  it('Ctrl+K in a page leaves full screen and moves the keyboard to the app', () => {
    const { ui, page, send, tabs, press } = create()
    expect(press(page, 'k', 'KeyK')).toBe(true)
    expect(tabs.exitFullScreen).toHaveBeenCalled()
    expect(ui.focus).toHaveBeenCalled()
    expect(send).toHaveBeenCalledWith(IPC_EVENTS.shortcut, 'palette')
  })

  it('Ctrl+F from another window does nothing', () => {
    fake.items.length = 0
    const { win, send } = create()
    const find = fake.items[0]!.submenu[0]!
    find.click(null, {})
    expect(send).not.toHaveBeenCalled()
    find.click(null, win)
    expect(send).toHaveBeenCalledWith(IPC_EVENTS.shortcut, 'find')
  })

  it('Ctrl+S, Ctrl+P, Ctrl+U act on the window they are pressed in, never while locked', () => {
    fake.items.length = 0
    const { win, state, pageCommand } = create()
    const popup = {}
    const [, save, print, source] = fake.items[0]!.submenu
    save!.click(null, win)
    print!.click(null, popup)
    source!.click(null, win)
    expect(pageCommand.mock.calls).toEqual([
      ['savePage', win],
      ['print', popup],
      ['viewSource', win],
    ])
    state.unlocked = false
    save!.click(null, win)
    expect(pageCommand).toHaveBeenCalledTimes(3)
  })
})
