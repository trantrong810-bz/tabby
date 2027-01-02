import { describe, expect, it } from 'vitest'
import { fileKind } from './file-kind'
import {
  NO_FILTERS,
  filterValues,
  passesFilters,
  rangeStart,
  shownValues,
  toggleRange,
  toggleValue,
  type TransferFilter,
} from './transfer-filter'

interface Row {
  site: string
  at: string
}
const site: TransferFilter<Row> = {
  key: 'site',
  label: 'Trang',
  value: (row) => row.site,
  name: (value) => value,
}
const rows = ['a', 'b', 'b', ''].map((name) => ({ site: name, at: '2027-01-02T10:00:00Z' }))

describe('transfer filters', () => {
  it('lists the values in use, most used first, and keeps picked ones', () => {
    expect(filterValues(rows, site, [])).toEqual(['b', 'a'])
    expect(filterValues(rows, site, ['gone'])).toEqual(['b', 'a', 'gone'])
    expect(filterValues(rows, { ...site, order: ['a', 'x', 'b'] }, [])).toEqual(['a', 'b'])
  })

  it('shows at most eight values besides the picked ones, and searches them', () => {
    const many = Array.from({ length: 20 }, (_, i) => `Trang ${i}`)
    const name = (value: string): string => value
    expect(shownValues(many, ['Trang 19'], name, '')).toHaveLength(9)
    expect(shownValues(many, ['Trang 19'], name, 'trang 17')).toEqual(['Trang 17', 'Trang 19'])
  })

  it('needs every group to match, and leaves out rows without a date', () => {
    const now = new Date('2027-01-02T12:00:00Z')
    const picked = toggleRange(toggleValue(NO_FILTERS, 'site', 'a'), 'week', now)
    const pass = (row: Row): boolean => passesFilters(row, [site], picked, (r) => r.at)
    expect(pass({ site: 'a', at: '2027-01-01T00:00:00Z' })).toBe(true)
    expect(pass({ site: 'b', at: '2027-01-01T00:00:00Z' })).toBe(false)
    expect(pass({ site: 'a', at: '2026-12-01T00:00:00Z' })).toBe(false)
    expect(pass({ site: 'a', at: '' })).toBe(false)
    expect(toggleRange(picked, 'week', now).date).toBeNull()
  })

  it('starts today at midnight', () => {
    expect(rangeStart('today', new Date(2027, 0, 2, 15, 30))).toBe(new Date(2027, 0, 2).getTime())
  })
})

describe('fileKind', () => {
  it.each([
    ['a.MP4', 'video'],
    ['b.tar.gz', 'archive'],
    ['bao-cao.xlsx', 'document'],
    ['cai.exe', 'program'],
    ['khong-duoi', 'other'],
    ['.mp4', 'other'],
  ])('%s is %s', (name, kind) => expect(fileKind(name)).toBe(kind))
})
