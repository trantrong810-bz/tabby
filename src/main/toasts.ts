// Thông báo Windows, dùng chung cho khay hệ thống và cảnh báo.
import { Notification } from 'electron'

export interface Toasts {
  show(content: { title: string; body: string }, onClick: () => void): void
}

/** Giữ thông báo đang hiện trong bộ nhớ; không hiện khi đang thoát hoặc Windows không hỗ trợ. */
export function createToasts(quitting: () => boolean): Toasts {
  /** Giữ thông báo đang hiện: bị dọn khỏi bộ nhớ thì bấm vào không còn tác dụng. */
  const shownToasts = new Set<Notification>()
  return {
    show: (content, onClick) => {
      if (quitting() || !Notification.isSupported()) return
      const toast = new Notification(content)
      shownToasts.add(toast)
      toast.on('close', () => shownToasts.delete(toast))
      toast.on('click', () => {
        shownToasts.delete(toast)
        onClick()
      })
      toast.show()
    },
  }
}
