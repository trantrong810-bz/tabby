import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  MenuList,
  placeSubmenu,
  SUBMENU_CLOSE_MS,
  SUBMENU_OPEN_MS,
  type MenuEntry,
} from './MenuList'

const onClose = vi.fn()
const pick = vi.fn()
const entry = (label: string, more: Partial<MenuEntry> = {}): MenuEntry => ({
  label,
  onSelect: () => void pick(label),
  ...more,
})
const items = [
  entry('Bật'),
  entry('Hiện thêm', { separator: true, children: [entry('Proxy'), entry('Lịch sử')] }),
  entry('Xóa', { separator: true, danger: true }),
]
const item = (name: string) => screen.getByRole('menuitem', { name })
const sub = () => screen.queryByRole('menu', { name: 'Hiện thêm' })
const key = (k: string) => fireEvent.keyDown(document.activeElement!, { key: k })
const focused = () => document.activeElement?.textContent
const wait = (ms: number) => {
  act(() => {
    vi.advanceTimersByTime(ms)
  })
}

beforeEach(() => {
  vi.useFakeTimers()
  onClose.mockClear()
  pick.mockClear()
})
afterEach(() => vi.useRealTimers())

describe('MenuList', () => {
  it('works as before without a submenu', () => {
    render(<MenuList items={[entry('A'), entry('B')]} onClose={onClose} />)
    expect(focused()).toBe('A')
    key('ArrowDown')
    expect(focused()).toBe('B')
    key('ArrowRight')
    fireEvent.click(item('B'))
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(pick).toHaveBeenCalledWith('B')
    expect(item('A').hasAttribute('aria-haspopup')).toBe(false)
  })
})

describe('MenuList with an (i)', () => {
  const info = { label: 'Về mục này', text: 'Đọc cả ba số' }
  const tip = () => screen.queryByRole('tooltip')
  beforeEach(() => {
    render(<MenuList items={[entry('A'), entry('B', { info }), entry('C')]} onClose={onClose} />)
  })

  it('explains the entry on hover and click without running it or closing the menu', () => {
    const button = screen.getByRole('button', { name: 'Về mục này' })
    expect(item('B').getAttribute('aria-description')).toBe('Đọc cả ba số')
    fireEvent.mouseEnter(button.parentElement!)
    expect(tip()?.textContent).toBe('Đọc cả ba số')
    fireEvent.mouseLeave(button.parentElement!)
    expect(tip()).toBeNull()
    fireEvent.click(button)
    expect(tip()).toBeTruthy()
    expect(pick).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
    key('Escape')
    expect(tip()).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
    key('Escape')
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('runs the entry when the rest of the row is clicked', () => {
    fireEvent.click(item('B'))
    expect(pick).toHaveBeenCalledWith('B')
  })

  it('is skipped by the arrows up and down, reached with → and left with ←', () => {
    key('ArrowDown')
    expect(focused()).toBe('B')
    key('ArrowRight')
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Về mục này')
    expect(tip()).toBeTruthy()
    key('ArrowLeft')
    expect(tip()).toBeNull()
    expect(focused()).toBe('B')
    key('ArrowRight')
    key('ArrowDown')
    expect(focused()).toBe('C')
    key('ArrowUp')
    expect(focused()).toBe('B')
  })
})

describe('MenuList with a submenu', () => {
  beforeEach(() => {
    render(<MenuList items={items} onClose={onClose} />)
  })

  it('is closed at first and says it opens a menu', () => {
    expect(sub()).toBeNull()
    expect(item('Hiện thêm').getAttribute('aria-haspopup')).toBe('menu')
    expect(item('Hiện thêm').getAttribute('aria-expanded')).toBe('false')
    expect(item('Hiện thêm').querySelector('.menu-item-more svg')).not.toBeNull()
  })

  it('opens on click without closing the menu, and picks an item of the submenu', () => {
    fireEvent.click(item('Hiện thêm'))
    expect(sub()).not.toBeNull()
    expect(item('Hiện thêm').getAttribute('aria-expanded')).toBe('true')
    expect(onClose).not.toHaveBeenCalled()
    expect(pick).not.toHaveBeenCalled()
    fireEvent.click(item('Lịch sử'))
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(pick.mock.calls).toEqual([['Lịch sử']])
  })

  it('opens with the right arrow, closes with the left arrow or Esc', () => {
    key('ArrowDown')
    key('ArrowRight')
    expect(focused()).toBe('Proxy')
    key('ArrowLeft')
    expect(sub()).toBeNull()
    expect(focused()).toBe('Hiện thêm')
    key('ArrowRight')
    key('Escape')
    expect(sub()).toBeNull()
    expect(focused()).toBe('Hiện thêm')
    expect(onClose).not.toHaveBeenCalled()
    key('Escape')
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('the arrows stay in the menu they are in', () => {
    fireEvent.click(item('Hiện thêm'))
    expect(focused()).toBe('Proxy')
    key('ArrowDown')
    expect(focused()).toBe('Lịch sử')
    key('ArrowDown')
    expect(focused()).toBe('Proxy')
    key('End')
    expect(focused()).toBe('Lịch sử')
    act(() => {
      item('Hiện thêm').focus()
    })
    key('ArrowDown')
    expect(focused()).toBe('Xóa')
    key('Home')
    expect(focused()).toBe('Bật')
  })

  it('Tab in the submenu closes everything', () => {
    fireEvent.click(item('Hiện thêm'))
    key('Tab')
    expect(onClose).toHaveBeenCalled()
  })

  it('opens on hover after a moment, without taking the focus', () => {
    fireEvent.mouseEnter(item('Hiện thêm'))
    wait(SUBMENU_OPEN_MS - 1)
    expect(sub()).toBeNull()
    wait(1)
    expect(sub()).not.toBeNull()
    expect(focused()).toBe('Bật')
  })

  it('passing over quickly does not open it', () => {
    fireEvent.mouseEnter(item('Hiện thêm'))
    wait(50)
    fireEvent.mouseLeave(item('Hiện thêm'))
    fireEvent.mouseEnter(item('Xóa'))
    wait(1000)
    expect(sub()).toBeNull()
  })

  it('forgives a slip over another item on the way to the submenu', () => {
    fireEvent.mouseEnter(item('Hiện thêm'))
    wait(SUBMENU_OPEN_MS)
    fireEvent.mouseEnter(item('Xóa'))
    wait(SUBMENU_CLOSE_MS - 1)
    fireEvent.mouseEnter(sub()!)
    wait(1000)
    expect(sub()).not.toBeNull()
    fireEvent.mouseEnter(item('Bật'))
    wait(SUBMENU_CLOSE_MS)
    expect(sub()).toBeNull()
  })

  it('a click in the submenu is inside the menu', () => {
    fireEvent.click(item('Hiện thêm'))
    expect(document.querySelector('.menu-list')!.contains(sub())).toBe(true)
  })
})

describe('placeSubmenu', () => {
  const view = { width: 1000, height: 600 }
  const size = { width: 200, height: 170 }
  it.each([
    ['right of the item', { left: 100, right: 300, top: 200 }, { left: 302, top: 196 }],
    ['left when there is no room', { left: 750, right: 950, top: 200 }, { left: 548, top: 196 }],
    ['up when near the bottom', { left: 100, right: 300, top: 550 }, { left: 302, top: 426 }],
    ['never above the window', { left: 100, right: 300, top: 0 }, { left: 302, top: 4 }],
  ])('%s', (_name, at, want) => expect(placeSubmenu(at, size, view)).toEqual(want))
  it('stays in a window too narrow for both', () => {
    expect(
      placeSubmenu({ left: 50, right: 250, top: 10 }, size, { width: 300, height: 600 }).left,
    ).toBe(4)
  })
})
