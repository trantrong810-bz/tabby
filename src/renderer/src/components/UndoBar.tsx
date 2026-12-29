// Thanh "Đã xóa … · Hoàn tác" ở đáy thanh bên (rà soát UI 2026-12-21, mục 5A):
// xóa tài khoản/loại không hỏi lại nữa vì Thùng rác lấy lại được; thanh này cho hoàn tác ngay.
// Đặt trong thanh bên vì trang web của tab nằm đè lên vùng nội dung.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { CloseIcon } from './icons'

/** Thanh tự ẩn sau chừng này mili giây. */
export const UNDO_TIMEOUT_MS = 8000

export interface UndoBarProps {
  /** Câu báo đã xóa, ví dụ "Đã chuyển “#3 (An)” vào Thùng rác." */
  message: string
  /** Câu báo có icon (vd `TypeText`), hiện thay cho `message`. */
  content?: ReactNode
  /** Khôi phục những gì vừa xóa. */
  onUndo: () => Promise<unknown>
  onDismiss: () => void
  /** Chữ khi hoàn tác lỗi và chú thích khi rê chuột; mặc định nói về Thùng rác. */
  failedText?: string
  hint?: string
}

export function UndoBar({ message, content, onUndo, onDismiss, failedText, hint }: UndoBarProps) {
  const { t } = useTranslation()
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const dismissRef = useRef(onDismiss)
  useEffect(() => {
    dismissRef.current = onDismiss
  }, [onDismiss])

  useEffect(() => {
    const timer = setTimeout(() => dismissRef.current(), UNDO_TIMEOUT_MS)
    return () => clearTimeout(timer)
  }, [message])

  return (
    <div className="undo-bar" role="status">
      <span
        className="undo-bar-text"
        title={failed ? undefined : `${message} ${hint ?? t('undo.hint')}`.trim()}
      >
        {failed ? (failedText ?? t('undo.failed')) : (content ?? message)}
      </span>
      {!failed && (
        <button
          type="button"
          className="btn btn-sm undo-bar-action"
          aria-busy={busy}
          disabled={busy}
          onClick={() => {
            setBusy(true)
            void onUndo().then(
              () => onDismiss(),
              () => {
                setBusy(false)
                setFailed(true)
              },
            )
          }}
        >
          {t('undo.action')}
        </button>
      )}
      <button
        type="button"
        className="btn btn-ghost btn-icon btn-sm"
        aria-label={t('undo.dismiss')}
        title={t('undo.dismiss')}
        onClick={onDismiss}
      >
        <CloseIcon />
      </button>
    </div>
  )
}
