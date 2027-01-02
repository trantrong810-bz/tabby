import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { normalizeText } from '../../../shared/text'
import { useColumnWidths } from '../hooks/useColumnWidths'
import { TABLE_ROW_HEIGHT, useRowTable } from '../hooks/useRowTable'
import { useTableRange } from '../hooks/useTableRange'
import { rowLayout } from '../row-layout'
import { EMPTY_SELECTION, type RowSelection } from '../row-selection'
import {
  NO_FILTERS,
  hasFilters,
  passesFilters,
  type PickedFilters,
  type TransferFilter,
} from '../transfer-filter'
import { CheckIcon } from './icons'
import { MenuList, type MenuEntry } from './MenuList'
import { SortableTh, useTableSort } from './SortableTh'
import { TableStatusBar } from './TableStatusBar'
import { TransferFilterButton, TransferFilterChips } from './TransferFilters'

export interface TransferColumn<T> {
  key: string
  label: string
  value: (row: T) => string | number | null
  cell: (row: T) => ReactNode
  title?: (row: T) => string
  className?: string
}

export interface TransferTableProps<T extends { id: number }> {
  label: string
  rows: readonly T[]
  /** Cột đầu là cột tên. */
  columns: readonly TransferColumn<T>[]
  defaultSort: { key: string; dir: 'asc' | 'desc' }
  storageKey: string
  searchPlaceholder: string
  searchText: (row: T) => string
  /** Các nhóm của nút lọc; nhóm ngày có sẵn. */
  filters: readonly TransferFilter<T>[]
  /** Ngày của hàng (ISO). */
  date: (row: T) => string
  noMatch: string
  total: (count: number) => string
  busy: (row: T) => boolean
  menu: (picked: T[]) => MenuEntry[]
  clearLabel: string
  onOpen: (row: T) => void
  onRemove: (rows: T[]) => void
  onClear: () => void
}

export function TransferTable<T extends { id: number }>({
  label,
  rows,
  columns,
  defaultSort,
  storageKey,
  searchPlaceholder,
  searchText,
  filters,
  date,
  noMatch,
  total,
  busy,
  menu,
  clearLabel,
  onOpen,
  onRemove,
  onClear,
}: TransferTableProps<T>) {
  const { t, i18n } = useTranslation()
  const [query, setQuery] = useState('')
  const [picks, setPicks] = useState<PickedFilters>(NO_FILTERS)
  const [selection, setSelection] = useState<RowSelection>(EMPTY_SELECTION)

  const needle = normalizeText(query.trim())
  const narrowed = needle !== '' || hasFilters(picks)
  const found = narrowed
    ? rows.filter(
        (row) =>
          passesFilters(row, filters, picks, date) &&
          normalizeText(searchText(row)).includes(needle),
      )
    : rows

  const sortValue = useCallback(
    (row: T, key: string) => columns.find((column) => column.key === key)?.value(row),
    [columns],
  )
  const { sort, toggle, sorted } = useTableSort<T, string>(
    found,
    sortValue,
    i18n.language,
    defaultSort,
  )
  const sizing = useColumnWidths(
    storageKey,
    columns.map((column) => column.key),
  )
  const order = useMemo(() => sorted.map((row) => row.id), [sorted])

  // Bỏ chọn hẳn những hàng không còn hiện. Xét theo id, không theo tham chiếu mảng:
  // nơi gọi có thể truyền mảng mới mỗi lần vẽ.
  const shownIds = new Set(order)
  const kept = [...selection.ids].filter((id) => shownIds.has(id))
  if (kept.length !== selection.ids.size) setSelection({ ...selection, ids: new Set(kept) })

  const count = sorted.length
  const layout = useMemo(() => rowLayout(Array<number>(count).fill(TABLE_ROW_HEIGHT)), [count])
  const scrollRef = useRef<HTMLDivElement>(null)
  const { start, end } = useTableRange(scrollRef, layout)
  const above = layout.tops[start] ?? 0
  const below = layout.total - (layout.tops[end] ?? layout.total)

  const picked = (): T[] => sorted.filter((row) => selection.ids.has(row.id))

  const { rowProps, tableProps, menuAt, closeMenu } = useRowTable<never>({
    order,
    selection,
    onSelection: setSelection,
    editable: [],
    onOpen: (id) => {
      const row = sorted.find((item) => item.id === id)
      if (row) onOpen(row)
    },
    onDelete: (ids) => {
      // Mục đang chạy thì không gỡ.
      const gone = sorted.filter((row) => ids.includes(row.id) && !busy(row))
      if (gone.length > 0) onRemove(gone)
    },
  })

  return (
    <div className="transfer">
      <div className="transfer-tools">
        <input
          type="search"
          className="input"
          aria-label={searchPlaceholder}
          placeholder={searchPlaceholder}
          autoComplete="off"
          spellCheck={false}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <TransferFilterButton rows={rows} filters={filters} picked={picks} onPicked={setPicks} />
      </div>
      <TransferFilterChips filters={filters} picked={picks} onPicked={setPicks} />
      <div className="transfer-scroll" ref={scrollRef}>
        {count === 0 && narrowed ? (
          <p className="transfer-empty" role="status">
            {noMatch}
          </p>
        ) : (
          <table className="table accounts-table transfer-table" aria-label={label} {...tableProps}>
            <thead>
              <tr>
                {columns.map((column) => (
                  <SortableTh
                    key={column.key}
                    sortKey={column.key}
                    sort={sort}
                    onSort={toggle}
                    sizing={sizing}
                    label={column.label}
                    {...(column.className ? { className: column.className } : {})}
                  >
                    {column.label}
                  </SortableTh>
                ))}
              </tr>
            </thead>
            <tbody>
              {above > 0 && <tr aria-hidden="true" style={{ height: above }} />}
              {sorted.slice(start, end).map((row) => (
                <tr key={row.id} {...rowProps(row.id)}>
                  {columns.map((column, index) => (
                    <td
                      role="gridcell"
                      key={column.key}
                      className={
                        [index === 0 && 'transfer-name', column.className]
                          .filter(Boolean)
                          .join(' ') || undefined
                      }
                      style={sizing.style(column.key)}
                      title={column.title?.(row)}
                    >
                      {index === 0 ? (
                        <>
                          {selection.ids.has(row.id) && <CheckIcon />}
                          <span className="transfer-name-text">{column.cell(row)}</span>
                        </>
                      ) : (
                        column.cell(row)
                      )}
                    </td>
                  ))}
                </tr>
              ))}
              {below > 0 && <tr aria-hidden="true" style={{ height: below }} />}
            </tbody>
          </table>
        )}
      </div>
      <div className="transfer-bar">
        <TableStatusBar
          total={total(count)}
          selected={selection.ids.size}
          idleHint={t('downloads.table.hint')}
          hint={selection.ids.size === 1 ? t('downloads.table.hint') : undefined}
          onClear={() => setSelection(EMPTY_SELECTION)}
        />
        {found.some((row) => !busy(row)) && (
          <button
            type="button"
            className="btn btn-sm btn-ghost"
            // Đang tìm hoặc lọc thì chỉ bỏ những mục đang hiện.
            onClick={() => (narrowed ? onRemove(found.filter((row) => !busy(row))) : onClear())}
          >
            {clearLabel}
          </button>
        )}
      </div>
      {menuAt !== null && (
        <MenuList className="menu" at={menuAt} items={menu(picked())} onClose={closeMenu} />
      )}
    </div>
  )
}
