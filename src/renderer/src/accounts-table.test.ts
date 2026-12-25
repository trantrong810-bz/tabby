import { makeAccount } from './test-accounts'
import { describe, expect, it } from 'vitest'
import type { Account, TabStatus } from '../../shared/types'
import {
  EMPTY_HAS_FILTER,
  filterAccounts,
  nextSort,
  sortAccounts,
  commonTypeId,
  toggleHas,
  type HasFilter,
  type RowContext,
} from './accounts-table'

function acc(id: number, patch: Partial<Account> = {}): Account {
  return {
    id,
    typeId: 1,
    uid: `u${id}`,
    nickname: '',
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
    createdAt: null,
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
  const list = [acc(1, { nickname: 'Trọng' }), acc(2, { nickname: 'Lan', alwaysOn: true }), acc(3)]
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

describe('Có / Không có groups', () => {
  const list = [
    acc(1, { username: 'a@x.vn', notes: 'vip' }),
    acc(2, { username: '  ', notes: ' \n' }),
    acc(3, { username: null, notes: 'x' }),
    acc(4, { username: 'b' }),
  ]
  const counts: Record<number, number> = { 1: 5, 2: 0, 3: 2 }
  const c: RowContext = { ...ctx({}), cookiesFor: (id) => counts[id] ?? null }
  const ids = (has: Partial<HasFilter>, text = '') =>
    filterAccounts(list, text, new Set(), c, new Set(), undefined, {
      ...EMPTY_HAS_FILTER,
      ...has,
    }).map((a) => a.id)

  it('keeps every account when nothing is picked', () => {
    expect(ids({})).toEqual([1, 2, 3, 4])
  })
  it('treats blank usernames and notes as missing', () => {
    expect(ids({ username: new Set(['yes']) })).toEqual([1, 4])
    expect(ids({ username: new Set(['no']) })).toEqual([2, 3])
    expect(ids({ notes: new Set(['yes']) })).toEqual([1, 3])
    expect(ids({ notes: new Set(['no']) })).toEqual([2, 4])
  })
  it('matches neither cookie chip while the count is unknown', () => {
    expect(ids({ cookies: new Set(['yes']) })).toEqual([1, 3])
    expect(ids({ cookies: new Set(['no']) })).toEqual([2])
  })
  it('keeps every account, counted or not, when both chips of a group are picked', () => {
    expect(ids({ cookies: new Set(['yes', 'no']) })).toEqual([1, 2, 3, 4])
    expect(ids({ notes: new Set(['yes', 'no']) })).toEqual([1, 2, 3, 4])
  })
  it('needs every group, and the search text, to match', () => {
    expect(ids({ cookies: new Set(['yes']), username: new Set(['no']) })).toEqual([3])
    expect(ids({ cookies: new Set(['yes']), notes: new Set(['yes']) }, 'vip')).toEqual([1])
    expect(ids({ cookies: new Set(['no']), notes: new Set(['yes']) })).toEqual([])
  })
  it('toggles one chip without changing the old filter', () => {
    const on = toggleHas(EMPTY_HAS_FILTER, 'notes', 'no')
    expect([...on.notes]).toEqual(['no'])
    expect(EMPTY_HAS_FILTER.notes.size).toBe(0)
    expect([...toggleHas(on, 'notes', 'yes').notes]).toEqual(['no', 'yes'])
    expect(toggleHas(on, 'notes', 'no').notes.size).toBe(0)
    expect(toggleHas(on, 'cookies', 'yes').notes).toBe(on.notes)
  })
})

describe('sortAccounts', () => {
  it('sorts by the day added, unknown days last both ways', () => {
    const list = [acc(1), acc(2, { createdAt: '2026-12-24' }), acc(3, { createdAt: '2026-12-02' })]
    const by = (dir: 'asc' | 'desc') =>
      sortAccounts(list, { key: 'createdAt', dir }, ctx({})).map((a) => a.id)
    expect(by('asc')).toEqual([3, 2, 1])
    expect(by('desc')).toEqual([2, 3, 1])
  })

  const list = [
    acc(1, { nickname: 'b', sortOrder: 3 }),
    acc(2, { nickname: '', sortOrder: 1 }),
    acc(3, { nickname: 'a', sortOrder: 2 }),
  ]
  it('keeps sidebar order with no sort and does not mutate the input', () => {
    const copy = [...list]
    expect(sortAccounts(list, null, ctx({})).map((a) => a.id)).toEqual([2, 3, 1])
    expect(list).toEqual(copy)
  })
  it('sorts by the MCP box: accounts AI sees first', () => {
    const mixed = [acc(1, { mcpEnabled: false }), acc(2), acc(3)]
    const by = (dir: 'asc' | 'desc') =>
      sortAccounts(mixed, { key: 'mcp', dir }, ctx({})).map((a) => a.id)
    expect(by('asc')).toEqual([2, 3, 1])
    expect(by('desc')).toEqual([1, 2, 3])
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
    expect(sortAccounts(list, { key: 'nickname', dir: 'asc' }, ctx({})).map((a) => a.id)).toEqual([
      3, 1, 2,
    ])
    expect(sortAccounts(list, { key: 'nickname', dir: 'desc' }, ctx({})).map((a) => a.id)).toEqual([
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
    const a = nextSort(null, 'nickname')
    expect(a).toEqual({ key: 'nickname', dir: 'asc' })
    const b = nextSort(a, 'nickname')
    expect(b).toEqual({ key: 'nickname', dir: 'desc' })
    expect(nextSort(b, 'nickname')).toBeNull()
    expect(nextSort(b, 'id')).toEqual({ key: 'id', dir: 'asc' })
  })
})

describe('commonTypeId', () => {
  it('gives the type only when every account shares it', () => {
    const list = [
      makeAccount(1, { typeId: 1 }),
      makeAccount(2, { typeId: 1 }),
      makeAccount(3, { typeId: 2 }),
    ]
    expect(commonTypeId(list, [1, 2])).toBe(1)
    expect(commonTypeId(list, [1, 3])).toBeNull()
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
