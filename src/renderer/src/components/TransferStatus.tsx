import type { ReactNode } from 'react'

export interface TransferStatusProps {
  /** Tên file hoặc video, cho thanh tiến độ. */
  name: string
  text: string
  tone: 'plain' | 'muted' | 'error'
  /** Đang tải; `max` 0 là chưa biết tổng. */
  progress: { value: number; max: number } | null
  /** Nút của hàng (hủy, thử lại…). */
  children?: ReactNode
}

/** Ô Trạng thái của các bảng tải: thanh tiến độ, một dòng chữ, các nút. */
export function TransferStatus({ name, text, tone, progress, children }: TransferStatusProps) {
  return (
    <div className="transfer-status" data-tone={tone}>
      <div className="transfer-status-main">
        {progress && (
          <progress
            className="downloads-progress"
            aria-label={name}
            max={progress.max > 0 ? progress.max : undefined}
            value={progress.max > 0 ? progress.value : undefined}
          />
        )}
        <span className="transfer-status-text">{text}</span>
      </div>
      {children}
    </div>
  )
}
