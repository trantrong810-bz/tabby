// Nối phím tắt của app với các trang (main/shortcuts.ts, main/zoom.ts): bắt phím trước trang web.
import { Menu, MenuItem, type BrowserWindow, type WebContents } from 'electron'
import { IPC_EVENTS, type AppShortcut } from '../shared/ipc-contract'
import { isAddressBarShortcut, isPaletteShortcut, pageShortcut } from './shortcuts'
import type { TabManager } from './tabs'
import { zoomShortcut } from './zoom'

export interface ShortcutsDeps {
  win: BrowserWindow
  tabs(): Pick<TabManager, 'exitFullScreen' | 'zoomActive'>
  unlocked(): boolean
}

export interface Shortcuts {
  /** Phím tab trang, cho mọi trang của cửa sổ (kể cả lớp khóa, dấu hiệu AI). */
  watch(wc: WebContents): void
  /** Mọi phím tắt, cho trang web của tab. */
  watchTab(wc: WebContents): void
}

export function setupShortcuts(deps: ShortcutsDeps): Shortcuts {
  const { win } = deps
  const send = (name: AppShortcut): void => {
    if (!win.isDestroyed()) win.webContents.send(IPC_EVENTS.shortcut, name)
  }
  /** Phím tắt cần thấy khung app: thoát toàn màn hình, đưa con trỏ về khung app rồi báo giao diện. */
  const sendToShell = (name: AppShortcut): void => {
    if (win.isDestroyed() || !deps.unlocked()) return
    deps.tabs().exitFullScreen()
    win.webContents.focus()
    send(name)
  }
  /**
   * Phím tắt tab trang như Chrome, ở mọi trang của cửa sổ. Luôn chặn, kể cả khi không làm gì: Ctrl+W lọt
   * tới menu mặc định của Electron thì đóng cả app. Giao diện quyết định có làm không (đang mở hộp thoại
   * thì thôi) rồi gọi `runPageShortcut`.
   */
  const watch = (wc: WebContents): void => {
    wc.on('before-input-event', (event, input) => {
      const action = pageShortcut(input)
      if (!action) return
      event.preventDefault()
      if (deps.unlocked()) send(action)
    })
  }
  // Ctrl + =/−/0: zoom trang đang xem, cả khi giao diện app đang giữ bàn phím (ô địa chỉ...), như
  // Chrome; không để menu mặc định của Electron zoom cả giao diện app.
  const watchZoom = (wc: WebContents): void => {
    wc.on('before-input-event', (event, input) => {
      const zoomAction = zoomShortcut(input)
      if (!zoomAction) return
      event.preventDefault()
      deps.tabs().zoomActive(zoomAction)
    })
  }
  watch(win.webContents)
  watchZoom(win.webContents)
  // Ctrl+F đi qua menu (mục ẩn) chứ không bắt trước trang: trang có ô tìm riêng (Google Sheets) dùng
  // phím này trước, chỉ khi trang bỏ qua thì mới tới app. Popup là cửa sổ khác nên không tính.
  const menu = Menu.getApplicationMenu() ?? new Menu()
  menu.append(
    new MenuItem({
      label: 'Tabby',
      visible: false,
      submenu: [
        {
          label: 'Find',
          accelerator: 'CommandOrControl+F',
          click: (_item, window) => {
            if (window === win) sendToShell('find')
          },
        },
      ],
    }),
  )
  Menu.setApplicationMenu(menu)
  return {
    watch,
    watchTab: (wc) => {
      watch(wc)
      wc.on('before-input-event', (event, input) => {
        // Ctrl+K khi trang web đang giữ bàn phím: mở bảng tìm nhanh của app thay vì gửi cho trang.
        if (isPaletteShortcut(input)) {
          event.preventDefault()
          sendToShell('palette')
        }
        // Ctrl+L / F6 / Alt+D: nhảy vào ô địa chỉ như Chrome.
        if (isAddressBarShortcut(input)) {
          event.preventDefault()
          sendToShell('address')
        }
      })
      watchZoom(wc)
    },
  }
}
