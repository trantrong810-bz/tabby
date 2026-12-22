import { describe, expect, it } from 'vitest'
import { clickRow, contextRow, EMPTY_SELECTION, moveRow, type RowSelection } from './row-selection'

const order = [5, 3, 9, 1, 7]
const ids = (s: RowSelection): number[] => [...s.ids]
const one = clickRow(EMPTY_SELECTION, order, 3)

describe('row selection', () => {
  it('a plain click selects only that row', () => {
    expect(ids(clickRow(clickRow(one, order, 9, { ctrl: true }), order, 1))).toEqual([1])
  })

  it('Ctrl adds and removes a row', () => {
    const two = clickRow(one, order, 1, { ctrl: true })
    expect(ids(two)).toEqual([3, 1])
    expect(ids(clickRow(two, order, 3, { ctrl: true }))).toEqual([1])
  })

  it('Shift selects the range from the anchor, in the shown order, and can shrink', () => {
    const range = clickRow(one, order, 7, { shift: true })
    expect(ids(range)).toEqual([3, 9, 1, 7])
    expect(ids(clickRow(range, order, 9, { shift: true }))).toEqual([3, 9])
  })

  it('Shift falls back to the clicked row when the anchor is filtered out', () => {
    expect(ids(clickRow(one, [9, 1], 1, { shift: true }))).toEqual([1])
  })

  it('right click keeps a group, or selects another row alone', () => {
    const two = clickRow(one, order, 1, { ctrl: true })
    expect(ids(contextRow(two, 1))).toEqual([3, 1])
    expect(ids(contextRow(two, 7))).toEqual([7])
  })

  it('moves with the arrow keys, stops at both ends, and extends with Shift', () => {
    expect(ids(moveRow(EMPTY_SELECTION, order, 'ArrowDown'))).toEqual([5])
    expect(ids(moveRow(one, order, 'ArrowDown'))).toEqual([9])
    expect(ids(moveRow(clickRow(one, order, 7), order, 'ArrowDown'))).toEqual([7])
    const down = moveRow(moveRow(one, order, 'ArrowDown', true), order, 'ArrowDown', true)
    expect(ids(down)).toEqual([3, 9, 1])
    expect(ids(moveRow(down, order, 'ArrowUp', true))).toEqual([3, 9])
    expect(ids(moveRow(one, order, 'End', true))).toEqual([3, 9, 1, 7])
    expect(moveRow(EMPTY_SELECTION, [], 'ArrowDown')).toBe(EMPTY_SELECTION)
  })
})
