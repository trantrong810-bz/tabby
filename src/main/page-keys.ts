// Con trỏ bàn phím giữa khung app và trang web (main/page-focus.ts), tìm chữ trong trang (main/page-find.ts).
import type { BrowserWindow } from 'electron'
import { IPC_EVENTS } from '../shared/ipc-contract'
import type { PageKeysController } from './ipc/types'
import { PageFinder } from './page-find'
import { PageFocus } from './page-focus'
import type { TabManager } from './tabs'

export interface PageKeysDeps {
  win: BrowserWindow
  tabs(): Pick<TabManager, 'activeWebContents' | 'visiblePage' | 'webContentsOf'>
  /** Lớp khóa đang phủ. */
  covered(): boolean
}

export function setupPageKeys(deps: PageKeysDeps): {
  focus: PageFocus
  controller: PageKeysController
} {
  const { win } = deps
  const finder = new PageFinder({
    publish: (result) => {
      if (!win.isDestroyed()) win.webContents.send(IPC_EVENTS.findResult, result)
    },
  })
  const focus = new PageFocus({
    ui: win.webContents,
    current: () => deps.tabs().activeWebContents(),
    shown: () => deps.tabs().visiblePage()?.webContents ?? null,
    active: () => !win.isDestroyed() && win.isFocused() && !deps.covered(),
    later: setImmediate,
  })
  return {
    focus,
    controller: {
      find: (browserId, text, forward) =>
        finder.find(deps.tabs().webContentsOf(browserId), text, forward),
      stopFind: () => finder.stop(),
      focusPage: () => focus.focusPage(),
      focusAddress: (browserId) => {
        const wc = deps.tabs().webContentsOf(browserId)
        // Electron đưa con trỏ vào trang khi bắt đầu tải (thêm lần nữa khi mất mạng, trang báo lỗi hiện lên):
        // lấy lại cho tới khi trang hiện, chữ đang gõ không rơi vào trang.
        // Chờ một nhịp: đang chuyển con trỏ thì focus() bị bỏ qua.
        const keep = (): void => {
          setImmediate(() => {
            if (!win.isDestroyed()) win.webContents.focus()
          })
        }
        wc.on('focus', keep)
        wc.once('did-navigate', () => wc.removeListener('focus', keep))
        win.webContents.focus()
      },
    },
  }
}
