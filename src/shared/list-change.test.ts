import { expect, it } from 'vitest'
import { applyChange } from './list-change'

const row = (id: number, name = '') => ({ id, name })

it('replaces, adds newest first, and drops rows', () => {
  const list = [row(5), row(3), row(1)]
  const next = applyChange(list, { rows: [row(3, 'x'), row(6), row(4)], gone: [1] })
  expect(next).toEqual([row(6), row(5), row(4), row(3, 'x')])
  expect(next[1]).toBe(list[0])
})

it('a row that changed and then went away stays away', () => {
  expect(applyChange([row(2)], { rows: [row(2, 'x'), row(3)], gone: [2, 3] })).toEqual([])
})
