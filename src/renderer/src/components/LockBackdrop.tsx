import type { LockSnapshot } from '../../../shared/types'

export interface LockBackdropProps {
  /** Ảnh chụp lúc khóa tạm (window.api.getLockSnapshot); null thì không vẽ gì. */
  snapshot: LockSnapshot | null
}

/**
 * Nền mờ phía sau màn khóa tạm (ui-dot-2): ảnh khung app phủ kín, ảnh trang đặt đúng `pageBounds`.
 * Làm mờ bằng CSS (`.lock-backdrop-img`), ẩn với trình đọc màn hình. Hợp đồng: LockBackdrop.test.tsx.
 * TODO(DeepSeek, Task 2 của docs/plans/ui-dot-2.md): viết thân component.
 */
export function LockBackdrop(props: LockBackdropProps) {
  void props
  return null
}
