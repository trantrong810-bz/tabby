import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

interface TableStatusBarProps {
  /** Số hàng đang hiện, ví dụ "12 tài khoản". */
  total: string
  selected: number
  onSelectAll?: () => void
  onClear: () => void
  /** Chú thích thay cho câu mặc định khi chưa chọn hàng nào. */
  idleHint?: string
  /** Chú thích thay cho câu mặc định khi có hàng đang chọn. */
  hint?: string
  /** Tin vừa xong, ví dụ "Đã chép 2 cookie.": hiện thay chú thích, không đẩy bảng xuống. */
  message?: string | null
  /** Các nút cho hàng đang chọn. */
  children?: ReactNode
}

/**
 * Thanh trạng thái ở đáy bảng quản lý, luôn hiện và cao cố định: đặt phía trên và ẩn/hiện theo lựa chọn
 * thì mỗi lần chọn cả bảng tụt xuống, cú nhấp đúp rơi vào hàng khác (sửa giao diện đợt 4).
 */
export function TableStatusBar({
  total,
  selected,
  onSelectAll,
  onClear,
  idleHint,
  hint,
  message = null,
  children,
}: TableStatusBarProps) {
  const { t } = useTranslation()
  return (
    <div className="table-status-bar" role="region" aria-label={t('selection.tableLabel')}>
      <span className="selection-bar-count" aria-live="polite">
        {selected > 0 ? t('selection.count', { count: selected }) : total}
      </span>
      {message !== null ? (
        <span className="table-status-hint table-status-message" role="status">
          {message}
        </span>
      ) : (
        <span className="table-status-hint">
          {selected === 0
            ? (idleHint ?? t('selection.hintNone'))
            : (hint ?? t(selected === 1 ? 'selection.hintOne' : 'selection.hintMany'))}
        </span>
      )}
      {selected > 0 ? (
        <>
          {children}
          <button type="button" className="btn btn-sm btn-ghost" onClick={onClear}>
            {t('selection.clear')}
          </button>
        </>
      ) : (
        onSelectAll && (
          <button type="button" className="btn btn-sm btn-ghost" onClick={onSelectAll}>
            {t('selection.all')}
          </button>
        )
      )}
    </div>
  )
}
