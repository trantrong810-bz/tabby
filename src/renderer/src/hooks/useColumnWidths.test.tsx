import { fireEvent, render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { useColumnWidths } from './useColumnWidths'

const STORAGE = 'tabby.testWidths.v1'
const COLUMNS = ['a', 'b'] as const

function Table() {
  const sizing = useColumnWidths(STORAGE, COLUMNS)
  return (
    <table>
      <thead>
        <tr>
          {COLUMNS.map((key) => (
            <th key={key} style={sizing.style(key)}>
              {key}
              <span
                data-testid={key}
                onPointerDown={sizing.startResize(key)}
                onDoubleClick={() => sizing.reset(key)}
              />
            </th>
          ))}
        </tr>
      </thead>
    </table>
  )
}
const width = (name: string) => screen.getByRole('columnheader', { name }).style.width
const drag = (name: string, by: number, drop = true) => {
  fireEvent.pointerDown(screen.getByTestId(name), { clientX: 100, pointerId: 1 })
  fireEvent.pointerMove(window, { clientX: 100 + by, pointerId: 1 })
  if (drop) fireEvent.pointerUp(window, { clientX: 100 + by, pointerId: 1 })
}
const saved = () => JSON.parse(localStorage.getItem(STORAGE) ?? '{}') as unknown

describe('useColumnWidths', () => {
  beforeEach(() => localStorage.clear())

  it('follows the mouse, saves on release and is remembered', () => {
    const { unmount } = render(<Table />)
    expect(width('a')).toBe('')
    drag('a', 120, false)
    expect(width('a')).toBe('120px')
    expect(saved()).toEqual({})
    fireEvent.pointerUp(window, { clientX: 220, pointerId: 1 })
    expect(saved()).toEqual({ a: 120 })
    fireEvent.pointerMove(window, { clientX: 500, pointerId: 1 })
    expect(width('a')).toBe('120px')
    unmount()
    render(<Table />)
    expect(width('a')).toBe('120px')
    expect(width('b')).toBe('')
  })

  it('stays between the smallest and largest width', () => {
    render(<Table />)
    drag('a', 5)
    drag('b', 5000)
    expect(saved()).toEqual({ a: 48, b: 800 })
  })

  it('goes back to automatic', () => {
    localStorage.setItem(STORAGE, '{"a":200,"b":90}')
    render(<Table />)
    fireEvent.doubleClick(screen.getByTestId('a'))
    expect(width('a')).toBe('')
    expect(saved()).toEqual({ b: 90 })
  })

  it('ignores a broken value and unknown columns', () => {
    localStorage.setItem(STORAGE, '{"a":"x","c":100,"b":1}')
    const { unmount } = render(<Table />)
    expect([width('a'), width('b')]).toEqual(['', '48px'])
    unmount()
    for (const raw of ['{', 'null', '[1]', '5']) {
      localStorage.setItem(STORAGE, raw)
      const view = render(<Table />)
      expect(width('a')).toBe('')
      view.unmount()
    }
  })
})
