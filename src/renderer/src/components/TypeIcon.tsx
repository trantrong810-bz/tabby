import type { AccountType } from '../../../shared/types'

export interface TypeIconProps {
  type: Pick<AccountType, 'name' | 'icon' | 'autoIcon'>
  /** Cỡ px (mặc định 16). */
  size?: number
}

/**
 * Icon của loại tài khoản (ui-dot-3), thay ô màu cũ. Thứ tự: icon riêng (`lucide:<tên>` vẽ bằng
 * `LucideSvg` từ `useLucide()`, hoặc ảnh PNG) → favicon tự động (`autoIcon`) → chữ cái đầu của tên.
 * Luôn ẩn với trình đọc màn hình (tên loại đã có chữ bên cạnh). Hợp đồng: TypeIcon.test.tsx.
 * TODO(DeepSeek, Task 1 của docs/plans/ui-dot-3.md): viết thân component.
 */
export function TypeIcon(props: TypeIconProps) {
  void props
  return null
}
