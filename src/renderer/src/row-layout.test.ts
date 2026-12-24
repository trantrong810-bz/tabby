import { describe, expect, it } from 'vitest'
import { rowLayout, visibleRows } from './row-layout'

describe('rowLayout', () => {
  it('adds up the heights', () => {
    expect(rowLayout([36, 88, 36])).toEqual({ tops: [0, 36, 124, 160], total: 160 })
    expect(rowLayout([])).toEqual({ tops: [0], total: 0 })
  })
})

describe('visibleRows', () => {
  const layout = rowLayout([10, 20, 30, 40, 50]) // tops 0 10 30 60 100 150
  it('takes every row that touches the viewport', () => {
    expect(visibleRows(layout, 0, 10, 0)).toEqual({ start: 0, end: 1 })
    expect(visibleRows(layout, 10, 25, 0)).toEqual({ start: 1, end: 3 })
    expect(visibleRows(layout, 29, 32, 0)).toEqual({ start: 1, end: 4 })
  })
  it('adds the overscan and stays inside the list', () => {
    expect(visibleRows(layout, 35, 10, 1)).toEqual({ start: 1, end: 4 })
    expect(visibleRows(layout, 35, 10, 9)).toEqual({ start: 0, end: 5 })
  })
  it('handles a scroll position past the end and an empty list', () => {
    expect(visibleRows(layout, 9999, 100, 1)).toEqual({ start: 4, end: 5 })
    expect(visibleRows(rowLayout([]), 0, 100, 8)).toEqual({ start: 0, end: 0 })
  })
  it('stays quick with 1000 rows (binary search)', () => {
    const big = rowLayout(Array.from({ length: 1000 }, (_, i) => (i % 2 ? 36 : 88)))
    expect(visibleRows(big, big.tops[500]!, 100, 0)).toEqual({ start: 500, end: 502 })
  })
})
