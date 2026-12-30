import { describe, expect, it, vi } from 'vitest'
import { PageFocus, type FocusTarget } from './page-focus'

/** Trang giả: `take` là lúc trang nhận con trỏ (người dùng bấm vào, hoặc Electron đưa vào khi bắt đầu tải). */
function setup() {
  const state = { active: true, viewed: null as string | null, focused: '' }
  const targets = new Map<string, FocusTarget & { take(): void; destroyed: boolean }>()
  const make = (name: string) => {
    let listener = (): void => undefined
    const target = {
      destroyed: false,
      take: () => {
        state.focused = name
        listener()
      },
      on: vi.fn((_event: 'focus', fn: () => void) => (listener = fn)),
      focus: vi.fn(() => target.take()),
      isFocused: () => state.focused === name,
      isDestroyed: () => target.destroyed,
    }
    targets.set(name, target)
    return target
  }
  const later: (() => void)[] = []
  const ui = make('ui')
  const keeper = new PageFocus({
    ui,
    viewed: () => (state.viewed === null ? null : targets.get(state.viewed)!),
    active: () => state.active,
    later: (fn) => later.push(fn),
  })
  const page = (name: string) => {
    const target = make(name)
    keeper.watch(target)
    return target
  }
  const settle = (): void => {
    while (later.length > 0) later.shift()!()
  }
  return { state, ui, page, settle }
}

describe('PageFocus', () => {
  it('gives the cursor back to the viewed page when a background page takes it', () => {
    const { state, page, settle } = setup()
    const viewed = page('viewed')
    const background = page('background')
    state.viewed = 'viewed'
    viewed.take()
    background.take()
    settle()
    expect(state.focused).toBe('viewed')
  })

  it('gives it back to the app when the user is typing there', () => {
    const { state, ui, page, settle } = setup()
    page('viewed').take()
    const background = page('background')
    state.viewed = 'viewed'
    ui.take()
    background.take()
    settle()
    expect(state.focused).toBe('ui')
  })

  it('follows the viewed page: the page left behind cannot take the cursor back', () => {
    const { state, page, settle } = setup()
    const old = page('old')
    page('new')
    state.viewed = 'old'
    old.take()
    state.viewed = 'new'
    old.take()
    settle()
    expect(state.focused).toBe('new')
  })

  it('leaves the viewed page alone, and does nothing when the window is not in use or is locked', () => {
    const { state, ui, page, settle } = setup()
    const viewed = page('viewed')
    const background = page('background')
    state.viewed = 'viewed'
    viewed.take()
    settle()
    expect(ui.focus).not.toHaveBeenCalled()
    state.active = false
    background.take()
    settle()
    expect(viewed.focus).not.toHaveBeenCalled()
  })

  it('does not pull the cursor when it has already moved on or its owner is gone', () => {
    const { state, ui, page, settle } = setup()
    const viewed = page('viewed')
    const background = page('background')
    state.viewed = 'viewed'
    viewed.take()
    background.take()
    ui.take()
    settle()
    expect(state.focused).toBe('ui')
    viewed.take()
    viewed.destroyed = true
    background.take()
    settle()
    expect(viewed.focus).not.toHaveBeenCalled()
  })
})
