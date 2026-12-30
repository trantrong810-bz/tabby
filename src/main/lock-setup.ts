// Lớp khóa tạm: trang giao diện `#lock` trong suốt, đặt trên cùng cửa sổ (trên cả trang web của tab).
// Hộp nhập PIN nằm trong lớp này, app phía sau vẫn chạy và hiện nhưng không thao tác được.
// CHỈ CLAUDE sửa: khóa app.
import type { BrowserWindow, NativeImage, WebContents, WebContentsView } from 'electron'
import { IPC_EVENTS } from '../shared/ipc-contract'
import { BLUR_BEHIND_LOCK } from '../shared/lock-options'
import type { LockSnapshot, Rect, VaultStatus } from '../shared/types'
import { LockOverlay } from './lock-overlay'
import { LockSnapshotStore } from './lock-snapshot'

export interface LockSetupDeps {
  win: BrowserWindow
  area(): Rect
  createPage(): WebContentsView
  /** Trang web đang hiện; null nếu không có. */
  visiblePage(): { webContents: Pick<WebContents, 'capturePage'>; area: Rect } | null
}

export interface LockSetup {
  overlay: LockOverlay
  /** Trang của lớp khóa, sau lần khóa đầu. */
  pages(): WebContentsView[]
  /** Báo trạng thái kho cho trang của lớp khóa. */
  publish(status: VaultStatus): void
  /** App vừa khóa: phủ lớp khóa. `stillLocked` hỏi lại sau khi chụp ảnh nền. */
  cover(stillLocked: () => boolean): void
  /** App vừa mở khóa. */
  uncover(): void
  snapshot(): LockSnapshot | null
}

export function setupLock(deps: LockSetupDeps): LockSetup {
  const { win } = deps
  let page: WebContentsView | null = null
  const overlay = new LockOverlay({
    createView: () => {
      const view = deps.createPage()
      page = view
      return {
        setBounds: (rect) => view.setBounds(rect),
        focus: () => view.webContents.focus(),
        // Chờ một nhịp: lúc chuyển sang app khác, cửa sổ chưa kịp mất focus khi trang mất focus.
        onBlur: (listener) => view.webContents.on('blur', () => setTimeout(listener, 50)),
      }
    },
    addView: () => {
      if (page) win.contentView.addChildView(page)
    },
    removeView: () => {
      if (page) win.contentView.removeChildView(page)
    },
    bounds: () => deps.area(),
    windowFocused: () => !win.isDestroyed() && win.isFocused(),
  })
  // Ảnh nền mờ của màn khóa: chụp khung app + trang đang xem lúc khóa, thu nhỏ 1/4, JPEG,
  // chỉ trong bộ nhớ; xóa khi mở khóa (lock-snapshot.ts).
  const snapshot = new LockSnapshotStore({
    captureShell: async () => {
      if (win.isDestroyed() || !win.isVisible() || win.isMinimized()) return null
      return smallJpeg(await win.webContents.capturePage())
    },
    capturePage: async () => {
      const shown = deps.visiblePage()
      if (!shown) return null
      const dataUrl = smallJpeg(await shown.webContents.capturePage())
      return dataUrl ? { dataUrl, bounds: shown.area } : null
    },
  })
  return {
    overlay,
    pages: () => (page ? [page] : []),
    publish: (status) => {
      if (page && !page.webContents.isDestroyed())
        page.webContents.send(IPC_EVENTS.vaultChanged, status)
    },
    // Tab vẫn chạy (nhận tin nhắn) và vẫn hiện; lớp khóa phủ lên trên cùng (chủ dự án, 2026-12-20).
    // BLUR_BEHIND_LOCK (đang tắt): chụp ảnh app trước (tối đa 300 ms) để lớp khóa vẽ ảnh mờ.
    cover: (stillLocked) => {
      if (!BLUR_BEHIND_LOCK) {
        overlay.show()
        return
      }
      void snapshot.capture().finally(() => {
        if (stillLocked()) overlay.show()
      })
    },
    uncover: () => {
      overlay.hide()
      snapshot.clear()
    },
    snapshot: () => snapshot.get(),
  }
}

/** Ảnh thu nhỏ 1/4, JPEG chất lượng 60, dạng data URL (đủ cho nền mờ, nhẹ bộ nhớ). Ảnh rỗng → null. */
function smallJpeg(image: NativeImage): string | null {
  if (image.isEmpty()) return null
  const { width } = image.getSize()
  const small = image.resize({ width: Math.max(1, Math.round(width / 4)), quality: 'good' })
  return `data:image/jpeg;base64,${small.toJPEG(60).toString('base64')}`
}
