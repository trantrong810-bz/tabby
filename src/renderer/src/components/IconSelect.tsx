import type { ReactNode, SelectHTMLAttributes } from 'react'

export interface IconOption {
  value: string
  label: string
  /** Hình trước tên: icon loại tài khoản, chấm trạng thái proxy. Phải ẩn với trình đọc màn hình. */
  icon?: ReactNode
  /** Chữ hiện khi rê chuột vào lựa chọn, ví dụ trạng thái proxy. */
  hint?: string
}

export interface IconSelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'children'> {
  value: string
  options: readonly IconOption[]
}

/** Ô chọn gốc của trình duyệt có hình trước tên, cả ở ô và trong danh sách mở ra. */
export function IconSelect({ options, value, className, ...rest }: IconSelectProps) {
  const selected = options.find((o) => o.value === value)
  return (
    <select
      {...rest}
      value={value}
      className={className ? `${className} icon-select` : 'icon-select'}
    >
      <button type="button" className="icon-select-value">
        {selected?.icon}
        <span>{selected?.label}</span>
      </button>
      {options.map((o) => (
        <option key={o.value} value={o.value} title={o.hint}>
          {o.icon}
          <span>{o.label}</span>
        </option>
      ))}
    </select>
  )
}
