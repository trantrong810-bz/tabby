import { describe, expect, it, vi } from 'vitest'
import { AlertStore } from './alert-store'
import { openDatabase } from './db'

const at = (minute: number) => new Date(Date.UTC(2026, 11, 25, 8, minute))

function setup() {
  const onChange = vi.fn()
  const db = openDatabase(':memory:')
  return { db, onChange, store: new AlertStore(db, onChange) }
}

describe('AlertStore', () => {
  it('reports a problem once and keeps when it began', () => {
    const { store, onChange } = setup()
    expect(store.raise('proxyDown', 4, 1, at(0))).toBe(true)
    expect(store.raise('proxyDown', 4, 1, at(15))).toBe(false)
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(store.list()).toEqual([
      { kind: 'proxyDown', targetId: 4, since: at(0).toISOString(), stage: 1, seen: false },
    ])
  })

  it('lists newest first and tells the same id apart by kind', () => {
    const { store } = setup()
    store.raise('proxyDown', 1, 1, at(0))
    store.raise('signedOut', 1, 1, at(2))
    store.raise('proxyExpiry', 1, 1, at(1))
    expect(store.list().map((a) => a.kind)).toEqual(['signedOut', 'proxyExpiry', 'proxyDown'])
    store.resolve('proxyDown', 1)
    expect(store.list().map((a) => a.kind)).toEqual(['signedOut', 'proxyExpiry'])
    expect(store.ids('signedOut')).toEqual([1])
    expect(store.ids('proxyDown')).toEqual([])
  })

  it('reports again when it becomes more urgent, even after being seen or dismissed', () => {
    const { store } = setup()
    store.raise('proxyExpiry', 1, 1, at(0))
    store.markSeen()
    store.dismiss('proxyExpiry', 1)
    expect(store.list()).toEqual([])
    expect(store.raise('proxyExpiry', 1, 2, at(5))).toBe(true)
    expect(store.list()).toEqual([
      { kind: 'proxyExpiry', targetId: 1, since: at(5).toISOString(), stage: 2, seen: false },
    ])
  })

  it('takes a less urgent stage quietly, so the next step up is reported', () => {
    const { store, onChange } = setup()
    store.raise('proxyExpiry', 1, 3, at(0))
    onChange.mockClear()
    expect(store.raise('proxyExpiry', 1, 1, at(5))).toBe(false)
    expect(store.list()[0]).toMatchObject({ stage: 1, since: at(0).toISOString() })
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(store.raise('proxyExpiry', 1, 2, at(6))).toBe(true)
  })

  it('stays hidden after dismiss until the problem ends and comes back', () => {
    const { store } = setup()
    store.raise('signedOut', 7, 1, at(0))
    store.dismiss('signedOut', 7)
    expect(store.ids('signedOut')).toEqual([7])
    expect(store.raise('signedOut', 7, 1, at(1))).toBe(false)
    expect(store.list()).toEqual([])
    store.resolve('signedOut', 7)
    expect(store.raise('signedOut', 7, 1, at(2))).toBe(true)
    expect(store.list()).toHaveLength(1)
  })

  it('keepOnly drops the others of that kind, and an empty set drops all', () => {
    const { store } = setup()
    for (const id of [1, 2, 3]) store.raise('proxyDown', id, 1, at(id))
    store.raise('signedOut', 2, 1, at(9))
    store.keepOnly('proxyDown', new Set([2, 99]))
    expect(store.ids('proxyDown')).toEqual([2])
    store.keepOnly('proxyDown', new Set())
    expect(store.list().map((a) => a.kind)).toEqual(['signedOut'])
  })

  it('calls onChange only when something changed', () => {
    const { store, onChange } = setup()
    store.resolve('proxyDown', 1)
    store.dismiss('proxyDown', 1)
    store.markSeen()
    store.keepOnly('proxyDown', new Set())
    expect(onChange).not.toHaveBeenCalled()
    store.raise('proxyDown', 1, 1, at(0))
    store.markSeen()
    store.markSeen()
    expect(store.list()[0]!.seen).toBe(true)
    expect(onChange).toHaveBeenCalledTimes(2)
    store.keepOnly('proxyDown', new Set([1]))
    expect(onChange).toHaveBeenCalledTimes(2)
  })
})
