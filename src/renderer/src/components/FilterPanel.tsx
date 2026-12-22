import { useId, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useFloating } from '../floating'

export interface FilterOption {
  key: string
  label: string
  selected: boolean
  /** Icon trước chữ (vd icon loại tài khoản, như ở thanh bên). */
  icon?: ReactNode
  /** Lớp CSS thêm cho chip (vd màu của trạng thái trong hộp nhập tài khoản). */
  className?: string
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
  /** Bỏ mọi chip đang chọn; có thì hiện nút "Xóa bộ lọc" ở đầu bảng. */
  onClearAll?: () => void
  /** Nổi trên vùng cuộn (thanh bên), để bảng không bị cắt mép. */
  floating?: boolean
}

/**
 * Bảng lọc nhiều nhóm: mỗi nhóm có tiêu đề và một hàng chip. Chip có 2 trạng thái: được chọn /
 * không được chọn (aria-pressed); bấm để đổi. Nhóm không có lựa chọn nào (và không có phần thêm) thì không vẽ.
 */
export function FilterPanel({
  label,
  groups,
  className,
  onClearAll,
  floating = false,
}: FilterPanelProps) {
  const { t } = useTranslation()
  const base = useId()
  const ref = useRef<HTMLDivElement>(null)
  useFloating(ref, floating)
  return (
    <div
      ref={ref}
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
                    className={`chip-toggle${option.selected ? ' selected' : ''}${option.className ? ` ${option.className}` : ''}`}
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
