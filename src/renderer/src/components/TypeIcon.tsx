import type { AccountType } from '../../../shared/types'
import { LucideSvg, useLucide } from '../lucide'
import type { CSSProperties } from 'react'
import { tileTones } from '../icon-colors'

export interface TypeIconProps {
  type: Pick<AccountType, 'name' | 'icon' | 'autoIcon'> & { iconBg?: string | null }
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
  // Ô màu kiểu avatar chữ của Teams (chủ dự án, 2026-12-21): chỉ cho icon Lucide và chữ cái.
  // CSS chọn cặp sáng hay tối theo vùng (`.theme-sidebar` là vùng tối).
  const bg = type.iconBg ?? null
  const tile = bg ? ' type-icon-tile' : ''
  let tileStyle: CSSProperties | undefined
  if (bg) {
    const tones = tileTones(bg)
    tileStyle = {
      '--tile-light-bg': tones.lightBg,
      '--tile-light-fg': tones.lightFg,
      '--tile-dark-bg': tones.darkBg,
      '--tile-dark-fg': tones.darkFg,
    } as CSSProperties
  }
  const glyph = bg ? Math.round(size * 0.75) : size

  const trimmed = name.trim()
  const letter = trimmed ? trimmed.charAt(0).toUpperCase() : '?'
  const letterIcon = (
    <span className={`type-icon type-icon-letter${tile}`} style={tileStyle} aria-hidden="true">
      {letter}
    </span>
  )

  if (icon?.startsWith('lucide:')) {
    const node = lucide?.get(icon.slice('lucide:'.length))
    if (!node) return letterIcon
    return (
      <span className={`type-icon type-icon-lucide${tile}`} style={tileStyle} aria-hidden="true">
        <LucideSvg node={node} size={glyph} />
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
