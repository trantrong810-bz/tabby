import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { appUserModelId, createToasts } from './toasts'

const mock = vi.hoisted(() => ({
  supported: true,
  shown: [] as { options: unknown; handlers: Record<string, () => void> }[],
}))

vi.mock('electron', () => ({
  Notification: class {
    static isSupported = (): boolean => mock.supported
    handlers: Record<string, () => void> = {}
    constructor(readonly options: unknown) {}
    on(event: string, handler: () => void): void {
      this.handlers[event] = handler
    }
    show(): void {
      mock.shown.push(this)
    }
  },
}))

const content = { title: 'a', body: 'b' }

describe('createToasts', () => {
  beforeEach(() => {
    mock.supported = true
    mock.shown = []
  })

  it('hiện thông báo, bấm vào thì chạy hành động', () => {
    const onClick = vi.fn()
    createToasts(() => false).show(content, onClick)
    expect(mock.shown).toHaveLength(1)
    expect(mock.shown[0]!.options).toEqual(content)
    expect(onClick).not.toHaveBeenCalled()
    mock.shown[0]!.handlers['click']!()
    expect(onClick).toHaveBeenCalledOnce()
  })

  it('không hiện khi đang thoát', () => {
    createToasts(() => true).show(content, vi.fn())
    expect(mock.shown).toHaveLength(0)
  })

  it('không hiện khi Windows không hỗ trợ', () => {
    mock.supported = false
    createToasts(() => false).show(content, vi.fn())
    expect(mock.shown).toHaveLength(0)
  })
})

describe('appUserModelId', () => {
  it('matches the installer shortcut in the installed app', () => {
    const builder = readFileSync(join(import.meta.dirname, '../../electron-builder.yml'), 'utf8')
    expect(/^appId: (\S+)$/m.exec(builder)?.[1]).toBe(appUserModelId(true))
  })

  it('differs when run from source, so its Electron.lnk cannot take over the taskbar icon', () => {
    expect(appUserModelId(false)).not.toBe(appUserModelId(true))
  })
})
