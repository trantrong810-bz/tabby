import type { Notice } from '../hooks/useNotice'

/** Tin báo nổi trên bảng của các màn quản lý. */
export function FloatingNotice({ notice }: { notice: Notice | null }) {
  if (!notice) return null
  return (
    <p
      className={`notice notice-${notice.kind} accounts-notice`}
      role={notice.kind === 'error' ? 'alert' : 'status'}
    >
      {notice.text}
    </p>
  )
}
