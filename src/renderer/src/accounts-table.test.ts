import { describe, expect, it } from 'vitest'
import type { Account, MuseRow, TabStatus } from '../../shared/types'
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

describe('cột Muse', () => {
  const usage = (videos: number, seconds: number) => ({
    day: { videos, seconds },
    week: { videos, seconds },
    all: { videos, seconds },
  })
  const rows: Record<number, MuseRow> = {
    1: { usage: usage(3, 210), fetchedAt: null, status: 'ok', outOfCreditAt: null, hasKey: true },
    2: {
      usage: usage(3, 400),
      fetchedAt: null,
      status: 'ok',
      outOfCreditAt: '2026-12-20T03:42:00.000Z',
      hasKey: true,
    },
    3: { usage: usage(1, 999), fetchedAt: null, status: 'ok', outOfCreditAt: null, hasKey: true },
  }
  const c: RowContext = { ...ctx({}), museFor: (id) => rows[id] ?? null }
  const list = [acc(1), acc(2), acc(3), acc(4)]

  it('chip Hết credit chỉ giữ tài khoản bị muse.ai báo hết credit', () => {
    expect(filterAccounts(list, '', new Set(['outOfCredit']), c).map((a) => a.id)).toEqual([2])
  })

  it('sắp theo số video hôm nay rồi thời lượng hôm nay, chưa có số thì cuối', () => {
    const sorted = sortAccounts(list, { key: 'museUsage', dir: 'desc' }, c)
    expect(sorted.map((a) => a.id)).toEqual([2, 1, 3, 4])
  })

  it('sắp cột Credit: Hết credit trước', () => {
    const sorted = sortAccounts(list, { key: 'museCredit', dir: 'asc' }, c)
    expect(sorted.map((a) => a.id)).toEqual([2, 1, 3, 4])
  })
})
