// Tiêu đề cột bấm được để sắp xếp (dùng chung cho các bảng nhỏ: nhật ký MCP, cookie, thùng rác, tải về).
// Bấm lần 1: tăng dần, lần 2: giảm dần, lần 3: về thứ tự mặc định — giống bảng tài khoản và proxy.
import { useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { ColumnSizing } from '../hooks/useColumnWidths'

export type SortDir = 'asc' | 'desc'
export type TableSort<K extends string> = { key: K; dir: SortDir } | null

export function nextSort<K extends string>(prev: TableSort<K>, key: K): TableSort<K> {
  if (prev?.key !== key) return { key, dir: 'asc' }
  return prev.dir === 'asc' ? { key, dir: 'desc' } : null
}

type SortValue = string | number | null | undefined

/** So sánh hai giá trị: số theo số, chữ theo chữ (không phân biệt hoa thường), ô trống luôn ở cuối. */
export function compareValues(a: SortValue, b: SortValue, collator: Intl.Collator): number {
  const emptyA = a === null || a === undefined || a === ''
  const emptyB = b === null || b === undefined || b === ''
  if (emptyA || emptyB) return emptyA === emptyB ? 0 : emptyA ? 1 : -1
  if (typeof a === 'number' && typeof b === 'number') return a - b
  return collator.compare(String(a), String(b))
}

/** Sắp xếp `rows` theo cột đang chọn; `sort === null` giữ nguyên thứ tự gốc. */
export function useTableSort<T, K extends string>(
  rows: readonly T[],
  valueOf: (row: T, key: K) => SortValue,
  lang: string,
  initial: TableSort<K> = null,
): {
  sort: TableSort<K>
  toggle: (key: K) => void
  sorted: T[]
} {
  const [sort, setSort] = useState<TableSort<K>>(initial)
  const sorted = useMemo(() => {
    if (sort === null) return [...rows]
    const collator = new Intl.Collator(lang, { numeric: true, sensitivity: 'base' })
    const sign = sort.dir === 'asc' ? 1 : -1
    return rows
      .map((row, i) => ({ row, i, v: valueOf(row, sort.key) }))
      .sort((x, y) => {
        const c = compareValues(x.v, y.v, collator)
        // Ô trống luôn ở cuối, không đảo theo chiều sắp xếp.
        const empty = (v: SortValue): boolean => v === null || v === undefined || v === ''
        if (empty(x.v) !== empty(y.v)) return c
        return c * sign || x.i - y.i
      })
      .map((x) => x.row)
  }, [rows, sort, valueOf, lang])
  return { sort, toggle: (key) => setSort((prev) => nextSort(prev, key)), sorted }
}

export interface SortableThProps<K extends string> {
  sortKey: K
  sort: TableSort<K>
  onSort: (key: K) => void
  className?: string
  children: ReactNode
  /** Có thì cột kéo được mép phải. */
  sizing?: ColumnSizing<K>
  /** Tên cột, cho nhãn của tay nắm kéo. */
  label?: string
}

export function SortableTh<K extends string>({
  sortKey,
  sort,
  onSort,
  className,
  children,
  sizing,
  label,
}: SortableThProps<K>) {
  const { t } = useTranslation()
  const active = sort?.key === sortKey
  return (
    <th
      scope="col"
      className={`col-sortable${className ? ' ' + className : ''}`}
      aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'}
      // Tên ô chỉ là tên cột, không kèm nhãn của tay nắm kéo.
      aria-label={sizing ? label : undefined}
      style={sizing?.style(sortKey)}
      onClick={() => onSort(sortKey)}
    >
      {/* Bấm cả ô tiêu đề là sắp xếp; nút để dùng bằng bàn phím (click nổi lên ô). */}
      <button type="button" className="table-sort">
        {children}
        {active && <span aria-hidden="true">{sort.dir === 'asc' ? ' ↑' : ' ↓'}</span>}
      </button>
      {sizing && (
        <span
          className="col-resize"
          role="separator"
          aria-orientation="vertical"
          aria-label={t('accounts.resizeColumn', { name: label })}
          title={t('accounts.resizeHint')}
          onPointerDown={sizing.startResize(sortKey)}
          onClick={(event) => event.stopPropagation()}
          onDoubleClick={(event) => {
            event.stopPropagation()
            sizing.reset(sortKey)
          }}
        />
      )}
    </th>
  )
}
