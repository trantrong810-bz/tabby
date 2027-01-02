import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import {
  DATE_RANGES,
  MAX_OPTIONS,
  NO_FILTERS,
  filterValues,
  hasFilters,
  pickedValues,
  shownValues,
  toggleRange,
  toggleValue,
  type DateRange,
  type PickedFilters,
  type TransferFilter,
} from '../transfer-filter'
import { FilterChip } from './FilterChip'
import { FilterPanel, type FilterGroup } from './FilterPanel'
import { FilterIcon } from './icons'

interface TransferFilterProps<T> {
  filters: readonly TransferFilter<T>[]
  picked: PickedFilters
  onPicked: (picked: PickedFilters) => void
}

/** Nút lọc cạnh ô tìm của bảng tải, và bảng lọc của nó. */
export function TransferFilterButton<T>({
  rows,
  filters,
  picked,
  onPicked,
}: TransferFilterProps<T> & { rows: readonly T[] }) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    const onOutside = (event: Event): void => {
      if (event.target instanceof Node && rootRef.current?.contains(event.target)) return
      setOpen(false)
    }
    document.addEventListener('mousedown', onOutside)
    return () => document.removeEventListener('mousedown', onOutside)
  }, [open])

  const active = hasFilters(picked)
  return (
    <div
      className="filter-menu"
      ref={rootRef}
      onKeyDown={(event) => {
        if (!open || event.key !== 'Escape') return
        // Chỉ đóng bảng lọc, không đóng hộp thoại.
        event.preventDefault()
        event.stopPropagation()
        setOpen(false)
        buttonRef.current?.focus()
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        className={`btn btn-icon filter-button${active ? ' active' : ''}`}
        aria-label={t('sidebar.filterMenu')}
        title={t('sidebar.filterMenu')}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <FilterIcon />
      </button>
      {open && <Panel rows={rows} filters={filters} picked={picked} onPicked={onPicked} />}
    </div>
  )
}

function Panel<T>({
  rows,
  filters,
  picked,
  onPicked,
}: TransferFilterProps<T> & { rows: readonly T[] }) {
  const { t } = useTranslation()
  const [queries, setQueries] = useState<Readonly<Record<string, string>>>({})

  const groups = filters.map((filter): FilterGroup => {
    const selected = pickedValues(picked, filter.key)
    const values = filterValues(rows, filter, selected)
    const query = queries[filter.key] ?? ''
    return {
      id: filter.key,
      label: filter.label,
      options: shownValues(values, selected, filter.name, query).map((value) => ({
        key: value,
        label: filter.name(value),
        selected: selected.includes(value),
        icon: filter.icon?.(value),
      })),
      onToggle: (value) => onPicked(toggleValue(picked, filter.key, value)),
      extra:
        filter.search !== undefined && values.length > MAX_OPTIONS ? (
          <input
            type="search"
            className="input"
            aria-label={filter.search}
            placeholder={filter.search}
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(event) => setQueries({ ...queries, [filter.key]: event.target.value })}
          />
        ) : undefined,
    }
  })
  groups.push({
    id: 'date',
    label: t('filters.date'),
    options: DATE_RANGES.map((range) => ({
      key: range,
      label: t(`filters.range.${range}`),
      selected: picked.date?.range === range,
    })),
    onToggle: (range) => onPicked(toggleRange(picked, range as DateRange, new Date())),
  })

  return (
    <FilterPanel
      floating
      label={t('sidebar.filterMenu')}
      groups={groups}
      onClearAll={hasFilters(picked) ? () => onPicked(NO_FILTERS) : undefined}
    />
  )
}

/** Hàng chip dưới ô tìm: mỗi điều kiện đang lọc một chip. */
export function TransferFilterChips<T>({ filters, picked, onPicked }: TransferFilterProps<T>) {
  const { t } = useTranslation()
  if (!hasFilters(picked)) return null
  return (
    <div className="filter-chips-row">
      <ul className="filter-chips" aria-label={t('sidebar.activeFilters')}>
        {filters.flatMap((filter) =>
          pickedValues(picked, filter.key).map((value) => (
            <FilterChip
              key={`${filter.key}:${value}`}
              name={filter.name(value)}
              icon={filter.icon?.(value)}
              onRemove={() => onPicked(toggleValue(picked, filter.key, value))}
            />
          )),
        )}
        {picked.date && (
          <FilterChip
            name={t(`filters.range.${picked.date.range}`)}
            onRemove={() => onPicked({ ...picked, date: null })}
          />
        )}
      </ul>
      <button
        type="button"
        className="btn btn-ghost btn-sm chips-clear"
        onClick={() => onPicked(NO_FILTERS)}
      >
        {t('filters.clearAll')}
      </button>
    </div>
  )
}
