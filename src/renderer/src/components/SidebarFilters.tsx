import { useTranslation } from 'react-i18next'
import type { AccountType } from '../../../shared/types'
import {
  STATUS_FILTERS,
  STATUS_LABEL,
  type SidebarFiltersState,
  type StatusFilter,
} from '../hooks/useSidebarFilters'
import { FilterChip } from './FilterChip'
import { FilterPanel } from './FilterPanel'
import { CloseIcon, FilterIcon } from './icons'
import { TypeIcon } from './TypeIcon'

export interface SidebarFiltersProps {
  types: readonly AccountType[]
  filters: SidebarFiltersState
  filter: string
  /** Không có thì không hiện ô lọc. */
  onFilterChange: ((filter: string) => void) | undefined
  /** Bảng chọn trạng thái, loại đang mở. */
  menuOpen: boolean
  onToggleMenu: () => void
  matchCount: number
  /** Nút "Chọn tất cả"; không có thì không hiện. */
  onSelectMatches: (() => void) | undefined
}

/** Ô lọc của thanh bên, bảng chọn trạng thái và loại, các chip đang lọc và số kết quả. */
export function SidebarFilters({
  types,
  filters,
  filter,
  onFilterChange,
  menuOpen,
  onToggleMenu,
  matchCount,
  onSelectMatches,
}: SidebarFiltersProps) {
  const { t } = useTranslation()
  return (
    <>
      {onFilterChange && (
        <div className="tree-filter">
          <input
            type="search"
            className="tree-filter-input"
            aria-label={t('sidebar.filterBrowsers')}
            placeholder={t('sidebar.filterPlaceholder')}
            spellCheck={false}
            autoComplete="off"
            value={filter}
            onChange={(event) => onFilterChange(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && filter !== '') {
                event.preventDefault()
                onFilterChange('')
              }
            }}
          />
          {filter.trim() !== '' && (
            <button
              type="button"
              className="btn btn-ghost btn-icon btn-sm"
              aria-label={t('sidebar.clearFilter')}
              title={t('sidebar.clearFilter')}
              onClick={() => onFilterChange('')}
            >
              <CloseIcon />
            </button>
          )}
          <div className="filter-menu" data-open-menu={menuOpen ? '' : undefined}>
            <button
              type="button"
              className={`btn btn-ghost btn-icon btn-sm filter-button${filters.hasChips ? ' active' : ''}`}
              aria-label={t('sidebar.filterMenu')}
              title={t('sidebar.filterMenu')}
              aria-expanded={menuOpen}
              onClick={onToggleMenu}
            >
              <FilterIcon />
            </button>
            {menuOpen && (
              <FilterPanel
                floating
                label={t('sidebar.filterMenu')}
                onClearAll={filters.hasChips ? filters.clear : undefined}
                groups={[
                  {
                    id: 'status',
                    label: t('filters.status'),
                    options: STATUS_FILTERS.map((f) => ({
                      key: f,
                      label: t(STATUS_LABEL[f]),
                      selected: filters.statusFilters.has(f),
                    })),
                    onToggle: (key) => filters.toggleStatus(key as StatusFilter),
                  },
                  {
                    id: 'type',
                    label: t('filters.accountType'),
                    options: types.map((type) => ({
                      key: String(type.id),
                      label: type.name,
                      selected: filters.typeFilters.has(type.id),
                      icon: <TypeIcon type={type} />,
                    })),
                    onToggle: (key) => filters.toggleType(Number(key)),
                  },
                ]}
              />
            )}
          </div>
        </div>
      )}
      {filters.hasChips && (
        <div className="filter-chips-row">
          <ul className="filter-chips" aria-label={t('sidebar.activeFilters')}>
            {[...filters.statusFilters].map((f) => (
              <FilterChip
                key={f}
                name={t(STATUS_LABEL[f])}
                onRemove={() => filters.toggleStatus(f)}
              />
            ))}
            {types
              .filter((type) => filters.typeFilters.has(type.id))
              .map((type) => (
                <FilterChip
                  key={`t${type.id}`}
                  name={type.name}
                  icon={<TypeIcon type={type} />}
                  onRemove={() => filters.toggleType(type.id)}
                />
              ))}
          </ul>
          <button
            type="button"
            className="btn btn-ghost btn-sm chips-clear"
            onClick={filters.clear}
          >
            {t('filters.clearAll')}
          </button>
        </div>
      )}
      {filters.filtering && (
        <div className="tree-filter-status">
          <span role="status">{t('sidebar.matches', { count: matchCount })}</span>
          {onSelectMatches && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={onSelectMatches}>
              {t('sidebar.selectAllMatches')}
            </button>
          )}
        </div>
      )}
    </>
  )
}
