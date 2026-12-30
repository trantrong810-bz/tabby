import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { CloseIcon } from './icons'

export interface FilterChipProps {
  /** Tên của điều kiện lọc: chữ trên chip và trong nhãn nút bỏ. */
  name: string
  /** Icon trước chữ (loại tài khoản). */
  icon?: ReactNode
  /** Nội dung khác `name` (nhiều proxy, có chấm trạng thái). */
  children?: ReactNode
  /** Nhãn nút bỏ; mặc định là "Bỏ lọc" kèm tên. */
  removeLabel?: string
  onRemove: () => void
}

/** Một điều kiện lọc đang bật, kèm nút bỏ. Đặt trong `ul.filter-chips`. */
export function FilterChip({ name, icon, children, removeLabel, onRemove }: FilterChipProps) {
  const { t } = useTranslation()
  const label = removeLabel ?? t('sidebar.removeFilter', { name })
  return (
    <li className={icon ? 'chip chip-with-icon' : 'chip'}>
      {icon}
      {children ?? name}
      <button
        type="button"
        className="chip-remove"
        aria-label={label}
        title={label}
        onClick={onRemove}
      >
        <CloseIcon />
      </button>
    </li>
  )
}
