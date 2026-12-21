import { describe, expect, it } from 'vitest'
import type { Account, TabStatus } from '../../shared/types'
import {
  filterAccounts,
  nextSort,
  sortAccounts,
  toggleRange,
  type RowContext,
} from './accounts-table'

function acc(id: number, patch: Partial<Account> = {}): Account {
  return {
    id,
    typeId: 1,
    uid: `u${id}`,
    label: '',
    username: null,
    notes: '',
    tags: [],
    hasPassword: false,
    hasTotp: false,
    sortOrder: id,
    mcpEnabled: true,
    alwaysOn: false,
    sleepAfterMinutes: null,
    closeAfterMinutes: null,
    proxyId: null,
    updatedAt: '2026-12-20T00:00:00.000Z',
    ...patch,
  }
}

function ctx(status: Record<number, TabStatus>, memory: Record<number, number> = {}): RowContext {
  return {
    statusFor: (id) => status[id] ?? null,
    memoryFor: (id) => memory[id] ?? null,
  }
}

describe('filterAccounts', () => {
  const list = [acc(1, { label: 'Trọng' }), acc(2, { label: 'Lan', alwaysOn: true }), acc(3)]
  it('matches text without accents', () => {
    expect(filterAccounts(list, 'trong', new Set(), ctx({})).map((a) => a.id)).toEqual([1])
  })
  it('ANDs chips together', () => {
    const c = ctx({ 1: 'running', 2: 'active', 3: 'sleeping' })
    expect(filterAccounts(list, '', new Set(['open', 'alwaysOn']), c).map((a) => a.id)).toEqual([2])
    expect(filterAccounts(list, '', new Set(['sleeping']), c).map((a) => a.id)).toEqual([3])
  })
  it('counts unloaded tabs as sleeping', () => {
    expect(
      filterAccounts(list, '', new Set(['sleeping']), ctx({ 1: 'unloaded' })).map((a) => a.id),
    ).toEqual([1])
  })
})

describe('sortAccounts', () => {
  const list = [
    acc(1, { label: 'b', sortOrder: 3 }),
    acc(2, { label: '', sortOrder: 1 }),
    acc(3, { label: 'a', sortOrder: 2 }),
  ]
  it('keeps sidebar order with no sort and does not mutate the input', () => {
    const copy = [...list]
    expect(sortAccounts(list, null, ctx({})).map((a) => a.id)).toEqual([2, 3, 1])
    expect(list).toEqual(copy)
  })
  it('groups by account type in sidebar order before the order inside each type', () => {
    const mixed = [
      acc(1, { typeId: 10, sortOrder: 1 }),
      acc(6, { typeId: 20, sortOrder: 1 }),
      acc(2, { typeId: 10, sortOrder: 2 }),
      acc(7, { typeId: 20, sortOrder: 2 }),
    ]
    const typeOrder: Record<number, number> = { 10: 2, 20: 1 }
    const c: RowContext = { ...ctx({}), typeOrderFor: (typeId) => typeOrder[typeId] ?? 0 }
    expect(sortAccounts(mixed, null, c).map((a) => a.id)).toEqual([6, 7, 1, 2])
  })
  it('puts empty labels last in both directions', () => {
    expect(sortAccounts(list, { key: 'label', dir: 'asc' }, ctx({})).map((a) => a.id)).toEqual([
      3, 1, 2,
    ])
    expect(sortAccounts(list, { key: 'label', dir: 'desc' }, ctx({})).map((a) => a.id)).toEqual([
      1, 3, 2,
    ])
  })
  it('sorts memory descending with unknown memory last', () => {
    expect(
      sortAccounts(list, { key: 'memory', dir: 'desc' }, ctx({}, { 1: 100, 3: 300 })).map(
        (a) => a.id,
      ),
    ).toEqual([3, 1, 2])
  })
  it('sorts status active, running, sleeping, unloaded, closed', () => {
    const c = ctx({ 1: 'sleeping', 3: 'active' })
    expect(sortAccounts(list, { key: 'status', dir: 'asc' }, c).map((a) => a.id)).toEqual([3, 1, 2])
  })
  it('sorts by id numerically', () => {
    const many = [acc(10), acc(9), acc(100)]
    expect(sortAccounts(many, { key: 'id', dir: 'asc' }, ctx({})).map((a) => a.id)).toEqual([
      9, 10, 100,
    ])
  })
})

describe('nextSort', () => {
  it('cycles asc, desc, off and restarts on another column', () => {
    const a = nextSort(null, 'label')
    expect(a).toEqual({ key: 'label', dir: 'asc' })
    const b = nextSort(a, 'label')
    expect(b).toEqual({ key: 'label', dir: 'desc' })
    expect(nextSort(b, 'label')).toBeNull()
    expect(nextSort(b, 'id')).toEqual({ key: 'id', dir: 'asc' })
  })
})

describe('toggleRange', () => {
  const order = [5, 6, 7, 8]
  it('toggles one row without shift', () => {
    expect([...toggleRange(new Set([5]), order, null, 6, false)].sort()).toEqual([5, 6])
    expect([...toggleRange(new Set([5, 6]), order, 5, 6, false)]).toEqual([5])
  })
  it('selects the range between anchor and clicked row with shift', () => {
    expect([...toggleRange(new Set([8]), order, 8, 6, true)].sort()).toEqual([6, 7, 8])
  })
  it('falls back to a single toggle when the anchor is gone', () => {
    expect([...toggleRange(new Set(), order, 99, 7, true)]).toEqual([7])
  })
})

describe('sortAccounts by cookies', () => {
  it('puts uncounted accounts last', () => {
    const list = [acc(1), acc(2), acc(3)]
    const c: RowContext = {
      statusFor: () => null,
      memoryFor: () => null,
      cookiesFor: (id) => ({ 1: 3, 3: 9 })[id] ?? null,
    }
    expect(sortAccounts(list, { key: 'cookies', dir: 'asc' }, c).map((a) => a.id)).toEqual([
      1, 3, 2,
    ])
  })
})

describe('filterAccounts by account type', () => {
  const list = [acc(1, { typeId: 1 }), acc(2, { typeId: 2 }), acc(3, { typeId: 3 })]
  it('keeps every type when no type chip is chosen', () => {
    const c = ctx({})
    expect(filterAccounts(list, '', new Set(), c, new Set()).map((a) => a.id)).toEqual([1, 2, 3])
    expect(filterAccounts(list, '', new Set(), c).map((a) => a.id)).toEqual([1, 2, 3])
  })
  it('keeps only the chosen types (any of them)', () => {
    const c = ctx({})
    expect(filterAccounts(list, '', new Set(), c, new Set([1, 3])).map((a) => a.id)).toEqual([1, 3])
  })
})

describe('sortAccounts by type and by columns a type does not have', () => {
  it('sorts by type name', () => {
    const list = [acc(1, { typeId: 2 }), acc(2, { typeId: 1 })]
    const names: Record<number, string> = { 1: 'Facebook', 2: 'Muse' }
    const c: RowContext = { ...ctx({}), typeNameFor: (id) => names[id] ?? '' }
    expect(sortAccounts(list, { key: 'type', dir: 'asc' }, c).map((a) => a.id)).toEqual([2, 1])
    expect(sortAccounts(list, { key: 'type', dir: 'desc' }, c).map((a) => a.id)).toEqual([1, 2])
  })
  it('puts rows whose type lacks the column last in both directions', () => {
    const list = [acc(1, { typeId: 2, notes: 'a' }), acc(2, { typeId: 1, notes: 'b' })]
    const c: RowContext = { ...ctx({}), appliesTo: (a) => a.typeId === 1 }
    expect(sortAccounts(list, { key: 'notes', dir: 'asc' }, c).map((a) => a.id)).toEqual([2, 1])
    expect(sortAccounts(list, { key: 'notes', dir: 'desc' }, c).map((a) => a.id)).toEqual([2, 1])
  })
})

describe('proxy filter and column', () => {
  const list = [acc(1), acc(2, { proxyId: 10 }), acc(3, { proxyId: 11 })]
  const withProxies: RowContext = {
    ...ctx({}),
    proxyFor: (id) =>
      ({
        10: { id: 10, name: 'b-ok', status: 'ok' as const },
        11: { id: 11, name: 'a-bad', status: 'bad' as const },
      })[id],
  }
  const pick = (flags: ('with' | 'without' | 'bad')[], ids: number[] = []) =>
    filterAccounts(list, '', new Set(), withProxies, new Set(), {
      flags: new Set(flags),
      ids: new Set(ids),
    }).map((a) => a.id)

  it('matches any selected chip or proxy', () => {
    expect(pick([])).toEqual([1, 2, 3])
    expect(pick(['with'])).toEqual([2, 3])
    expect(pick(['without'])).toEqual([1])
    expect(pick(['bad'])).toEqual([3])
    expect(pick([], [10])).toEqual([2])
    expect(pick(['without'], [11])).toEqual([1, 3])
  })

  it('sorts by proxy name with accounts without a proxy last', () => {
    const sorted = sortAccounts(list, { key: 'proxy', dir: 'asc' }, withProxies)
    expect(sorted.map((a) => a.id)).toEqual([3, 2, 1])
  })
})
