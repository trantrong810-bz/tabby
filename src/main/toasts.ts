// Thông báo Windows, dùng chung cho khay hệ thống và cảnh báo.
import { Notification } from 'electron'

/**
 * Mã app của Windows. Bản cài: trùng với lối tắt do bộ cài tạo (appId, electron-builder.yml), không thì
 * Windows không hiện thông báo. Bản chạy từ mã nguồn phải có mã khác: Electron tự tạo `Electron.lnk` trong
 * Start Menu mang mã này, trùng mã thì nút của Tabby ở taskbar lấy nhầm icon Electron.
 */
export function appUserModelId(packaged: boolean): string {
  return packaged ? 'vn.trantrong.tabby' : 'vn.trantrong.tabby.dev'
}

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
