import { useId, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

export interface FilterOption {
  key: string
  label: string
  selected: boolean
  /** Icon trước chữ (vd icon loại tài khoản, như ở thanh bên). */
  icon?: ReactNode
}

export interface FilterGroup {
  id: string
  label: string
  options: FilterOption[]
  onToggle: (key: string) => void
  /** Phần thêm dưới hàng chip (ví dụ ô tìm proxy của nhóm Proxy). */
  extra?: ReactNode
}

export interface FilterPanelProps {
  /** Nhãn của cả bảng (đọc bởi trình đọc màn hình). */
  label: string
  groups: FilterGroup[]
  className?: string
  /** Bỏ mọi chip đang chọn; có thì hiện nút "Bỏ chọn tất cả" ở đầu bảng. */
  onClearAll?: () => void
}

/**
 * Bảng lọc nhiều nhóm: mỗi nhóm có tiêu đề và một hàng chip. Chip có 2 trạng thái: được chọn /
 * không được chọn (aria-pressed); bấm để đổi. Nhóm không có lựa chọn nào (và không có phần thêm) thì không vẽ.
 */
export function FilterPanel({ label, groups, className, onClearAll }: FilterPanelProps) {
  const { t } = useTranslation()
  const base = useId()
  return (
    <div
      className={`menu filter-panel${className ? ` ${className}` : ''}`}
      role="group"
      aria-label={label}
    >
      {onClearAll && (
        <button
          type="button"
          className="btn btn-ghost btn-sm filter-clear-all"
          onClick={onClearAll}
        >
          {t('filters.clearAll')}
        </button>
      )}
      {groups
        .filter((group) => group.options.length > 0 || group.extra !== undefined)
        .map((group) => {
          const titleId = `${base}-${group.id}`
          return (
            <div key={group.id} className="filter-group" role="group" aria-labelledby={titleId}>
              <div className="filter-group-title" id={titleId}>
                {group.label}
              </div>
              <div className="filter-group-chips">
                {group.options.map((option) => (
                  <button
                    key={option.key}
                    type="button"
                    className={`chip-toggle${option.selected ? ' selected' : ''}`}
                    aria-pressed={option.selected}
                    onClick={() => group.onToggle(option.key)}
                  >
                    {option.icon}
                    {option.label}
                  </button>
                ))}
              </div>
              {group.extra}
            </div>
          )
        })}
    </div>
  )
}
