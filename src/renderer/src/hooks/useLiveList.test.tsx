import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { applyChange, type ListChange } from '../../../shared/list-change'
import { useLiveList } from './useLiveList'

type Row = { id: number; text: string }
const row = (id: number, text = 'x'): Row => ({ id, text })
const apply = (list: Row[] | null, change: ListChange<Row>): Row[] =>
  applyChange(list ?? [], change)

function setup() {
  const loads: { resolve: (rows: Row[]) => void; reject: (error: Error) => void }[] = []
  let push: (change: ListChange<Row>) => void = () => undefined
  const load = () => new Promise<Row[]>((resolve, reject) => loads.push({ resolve, reject }))
  const subscribe = (listener: (change: ListChange<Row>) => void) => {
    push = listener
    return () => undefined
  }
  const hook = renderHook(({ round }) => useLiveList(load, subscribe, apply, round), {
    initialProps: { round: 0 },
  })
  const settle = (run: () => void) =>
    act(async () => {
      run()
      await Promise.resolve()
    })
  return { ...hook, loads, settle, push: (c: ListChange<Row>) => act(() => push(c)) }
}

describe('useLiveList', () => {
  it('keeps changes that arrive before the list is loaded', async () => {
    const t = setup()
    t.push({ rows: [row(3, 'done')], gone: [1] })
    expect(t.result.current).toBeNull()
    await t.settle(() => t.loads[0]!.resolve([row(3, 'old'), row(2), row(1)]))
    expect(t.result.current).toEqual([row(3, 'done'), row(2)])
    t.push({ rows: [row(4)], gone: [] })
    expect(t.result.current!.map((r) => r.id)).toEqual([4, 3, 2])
  })

  it('shows the old list with its changes while loading again', async () => {
    const t = setup()
    await t.settle(() => t.loads[0]!.resolve([row(1)]))
    t.rerender({ round: 1 })
    t.push({ rows: [row(2)], gone: [] })
    expect(t.result.current!.map((r) => r.id)).toEqual([2, 1])
    await t.settle(() => t.loads[1]!.resolve([row(1, 'missing')]))
    expect(t.result.current).toEqual([row(2), row(1, 'missing')])
  })

  it('still shows changes when loading fails', async () => {
    const t = setup()
    t.push({ rows: [row(1)], gone: [] })
    await t.settle(() => t.loads[0]!.reject(new Error('no')))
    expect(t.result.current).toEqual([row(1)])
  })
})
