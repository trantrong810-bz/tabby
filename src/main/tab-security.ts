// Khóa trang web của tài khoản: popup, điều hướng, webview. CHỈ CLAUDE sửa file này.
import type { WebContents } from 'electron'
import { isWebUrl } from './partitions'
import { createPopupWindowOptions } from './window-options'

/** Link mở "tab mới" trong trang: mở thành trang mới của cùng tài khoản (ui-dot-4). */
export type OpenPageHandler = (url: string, background: boolean) => void

/**
 * Khóa một webContents của trang tài khoản: không điều hướng ra scheme khác, không gắn webview.
 * Link "tab mới" (target=_blank, window.open không kích thước) → `onOpenPage` (không có thì
 * thành popup như cũ); popup có kích thước (đăng nhập Google, OAuth) vẫn là cửa sổ con cùng
 * partition. Áp dụng lại cho popup con.
 */
export function secureWebContents(
  wc: WebContents,
  partition: string,
  onOpenPage?: OpenPageHandler,
): void {
  wc.setWindowOpenHandler(({ url, disposition }) => {
    if (!isWebUrl(url)) return { action: 'deny' }
    if (onOpenPage && (disposition === 'foreground-tab' || disposition === 'background-tab')) {
      onOpenPage(url, disposition === 'background-tab')
      return { action: 'deny' }
    }
    return { action: 'allow', overrideBrowserWindowOptions: createPopupWindowOptions(partition) }
  })
  wc.on('did-create-window', (child) => secureWebContents(child.webContents, partition, onOpenPage))
  const blockNonWeb = (event: { preventDefault(): void }, url: string): void => {
    if (!isWebUrl(url)) event.preventDefault()
  }
  wc.on('will-navigate', blockNonWeb)
  wc.on('will-redirect', blockNonWeb)
  wc.on('will-frame-navigate', (event) => {
    if (!isWebUrl(event.url)) event.preventDefault()
  })
  wc.on('will-attach-webview', (event) => event.preventDefault())
}
