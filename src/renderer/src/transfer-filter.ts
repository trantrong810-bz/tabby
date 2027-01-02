import type { ReactNode } from 'react'
import { normalizeText } from '../../shared/text'

/** Một nhóm trong bảng lọc của các bảng tải. */
export interface TransferFilter<T> {
  key: string
  label: string
  /** Giá trị để lọc; '' là hàng không thuộc lựa chọn nào. */
  value: (row: T) => string
  name: (value: string) => string
  icon?: (value: string) => ReactNode
  /** Thứ tự cố định; không có thì giá trị nhiều hàng nhất đứng trước. */
  order?: readonly string[]
  /** Nhãn ô tìm, hiện khi nhóm có nhiều lựa chọn. */
  search?: string
}

export const DATE_RANGES = ['today', 'week', 'month'] as const
export type DateRange = (typeof DATE_RANGES)[number]

export interface PickedFilters {
  values: Readonly<Record<string, readonly string[]>>
  /** `since` tính lúc chọn. */
  date: { range: DateRange; since: number } | null
}

export const NO_FILTERS: PickedFilters = { values: {}, date: null }

/** Nhóm nhiều lựa chọn hơn số này thì có ô tìm. */
export const MAX_OPTIONS = 8

const DAY = 86_400_000

export function rangeStart(range: DateRange, now: Date): number {
  if (range === 'today') return new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime()
  return now.getTime() - (range === 'week' ? 7 : 30) * DAY
}

export const pickedValues = (picked: PickedFilters, key: string): readonly string[] =>
  picked.values[key] ?? []

export const hasFilters = (picked: PickedFilters): boolean =>
  picked.date !== null || Object.values(picked.values).some((values) => values.length > 0)

export function toggleValue(picked: PickedFilters, key: string, value: string): PickedFilters {
  const old = pickedValues(picked, key)
  const next = old.includes(value) ? old.filter((item) => item !== value) : [...old, value]
  return { ...picked, values: { ...picked.values, [key]: next } }
}

/** Chọn lại khoảng đang chọn thì bỏ. */
export function toggleRange(picked: PickedFilters, range: DateRange, now: Date): PickedFilters {
  const date = picked.date?.range === range ? null : { range, since: rangeStart(range, now) }
  return { ...picked, date }
}

/** Trong một nhóm: khớp một giá trị là đủ. Giữa các nhóm: phải khớp hết. */
export function passesFilters<T>(
  row: T,
  filters: readonly TransferFilter<T>[],
  picked: PickedFilters,
  date: (row: T) => string,
): boolean {
  if (picked.date !== null && !(Date.parse(date(row)) >= picked.date.since)) return false
  return filters.every((filter) => {
    const values = pickedValues(picked, filter.key)
    return values.length === 0 || values.includes(filter.value(row))
  })
}

/** Các giá trị đang có trong danh sách, kèm giá trị đang chọn dù không còn hàng nào. */
export function filterValues<T>(
  rows: readonly T[],
  filter: TransferFilter<T>,
  picked: readonly string[],
): string[] {
  const counts = new Map<string, number>(picked.map((value) => [value, 0]))
  for (const row of rows) {
    const value = filter.value(row)
    if (value !== '') counts.set(value, (counts.get(value) ?? 0) + 1)
  }
  const { order } = filter
  if (order) return order.filter((value) => counts.has(value))
  return [...counts].sort((a, b) => b[1] - a[1]).map(([value]) => value)
}

/** Các chip được vẽ, giữ thứ tự: cái đang chọn luôn có mặt, còn lại tối đa `MAX_OPTIONS`. */
export function shownValues(
  values: readonly string[],
  picked: readonly string[],
  name: (value: string) => string,
  query: string,
): string[] {
  const needle = normalizeText(query.trim())
  let left = MAX_OPTIONS
  return values.filter(
    (value) =>
      picked.includes(value) || (normalizeText(name(value)).includes(needle) && left-- > 0),
  )
}
