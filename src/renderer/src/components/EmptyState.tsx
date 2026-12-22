import type { ReactNode } from 'react'

interface EmptyStateProps {
  title: string
  /** Một câu nói làm gì tiếp. */
  hint?: string
  /** Tối đa một nút. */
  action?: ReactNode
  className?: string
}

/**
 * Trạng thái trống dùng chung (rà soát giao diện đợt 3): tiêu đề giữa vùng, một câu gợi ý, tối đa một
 * nút. Không dùng một dòng chữ nhỏ ở góc thay cho trạng thái trống.
 */
export function EmptyState({ title, hint, action, className }: EmptyStateProps) {
  return (
    <div className={`empty-state${className ? ` ${className}` : ''}`}>
      <p className="empty-state-title">{title}</p>
      {hint && <p className="empty-state-hint">{hint}</p>}
      {action}
    </div>
  )
}
