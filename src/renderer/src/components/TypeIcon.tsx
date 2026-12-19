import type { AccountType } from '../../../shared/types'
import { LucideSvg, useLucide } from '../lucide'

export interface TypeIconProps {
  type: Pick<AccountType, 'name' | 'icon' | 'autoIcon'>
  /** Cỡ px (mặc định 16). */
  size?: number
}

/**
 * Icon của loại tài khoản (ui-dot-3), thay ô màu cũ. Thứ tự: icon riêng (`lucide:<tên>` vẽ bằng
 * `LucideSvg` từ `useLucide()`, hoặc ảnh PNG) → favicon tự động (`autoIcon`) → chữ cái đầu của tên.
 * Luôn ẩn với trình đọc màn hình (tên loại đã có chữ bên cạnh). Hợp đồng: TypeIcon.test.tsx.
 */
export function TypeIcon({ type, size = 16 }: TypeIconProps) {
  const lucide = useLucide()
  const { icon, autoIcon, name } = type

  const trimmed = name.trim()
  const letter = trimmed ? trimmed.charAt(0).toUpperCase() : '?'
  const letterIcon = (
    <span className="type-icon type-icon-letter" aria-hidden="true">
      {letter}
    </span>
  )

  if (icon?.startsWith('lucide:')) {
    const node = lucide?.get(icon.slice('lucide:'.length))
    if (!node) return letterIcon
    return (
      <span className="type-icon type-icon-lucide" aria-hidden="true">
        <LucideSvg node={node} size={size} />
      </span>
    )
  }

  if (icon?.startsWith('data:')) {
    return (
      <img
        className="type-icon type-icon-img"
        src={icon}
        alt=""
        aria-hidden="true"
        width={size}
        height={size}
      />
    )
  }

  if (autoIcon) {
    return (
      <img
        className="type-icon type-icon-img"
        src={autoIcon}
        alt=""
        aria-hidden="true"
        width={size}
        height={size}
      />
    )
  }

  return letterIcon
}
