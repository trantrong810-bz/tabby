import type { LockSnapshot } from '../../../shared/types'

export interface LockBackdropProps {
  /** Ảnh chụp lúc khóa tạm (window.api.getLockSnapshot); null thì không vẽ gì. */
  snapshot: LockSnapshot | null
}

/**
 * Nền mờ phía sau màn khóa tạm (ui-dot-2): ảnh khung app phủ kín, ảnh trang đặt đúng `pageBounds`.
 * Làm mờ bằng CSS (`.lock-backdrop-img`), ẩn với trình đọc màn hình. Hợp đồng: LockBackdrop.test.tsx.
 */
export function LockBackdrop({ snapshot }: LockBackdropProps) {
  if (snapshot === null) return null

  const { shell, page, pageBounds } = snapshot
  const showPage = page !== null && pageBounds !== null

  return (
    <div className="lock-backdrop" aria-hidden="true" data-testid="lock-backdrop">
      <img className="lock-backdrop-img lock-backdrop-shell" src={shell} alt="" />
      {showPage && pageBounds !== null && (
        <img
          className="lock-backdrop-img lock-backdrop-page"
          src={page}
          alt=""
          style={{
            left: `${pageBounds.x}px`,
            top: `${pageBounds.y}px`,
            width: `${pageBounds.width}px`,
            height: `${pageBounds.height}px`,
          }}
        />
      )}
    </div>
  )
}
