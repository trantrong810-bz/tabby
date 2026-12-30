// Đọc và tải lại một trang của tab, kể cả khi trang lỗi proxy đang hiện thay cho nó.
import type { WebContents } from 'electron'
import type { PageState } from '../shared/types'
import { PROXY_ERROR_PREFIX } from './proxy-error-page'
import type { PageEntry, TabEntry, TabView } from './tab-types'

/** Trang lỗi đang hiện thay cho địa chỉ nào, vì sao (ô địa chỉ và Tải lại dùng địa chỉ gốc). */
const failedLoads = new WeakMap<WebContents, { url: string; reason: string }>()

/** Ghi nhận trang lỗi sắp hiện thay cho `url`. */
export function rememberFailedLoad(wc: WebContents, url: string, reason: string): void {
  failedLoads.set(wc, { url, reason })
}

/** Trang đang hiện trang lỗi: địa chỉ gốc và lý do; null nếu tải được. */
export function failedLoadOf(wc: WebContents): { url: string; reason: string } | null {
  if (!wc.getURL().startsWith(PROXY_ERROR_PREFIX)) return null
  return failedLoads.get(wc) ?? null
}

/** Địa chỉ hiện trên ô địa chỉ: trang lỗi proxy thì hiện địa chỉ gốc. */
export function shownUrl(wc: WebContents): string {
  const url = wc.getURL()
  return url.startsWith(PROXY_ERROR_PREFIX) ? (failedLoads.get(wc)?.url ?? url) : url
}

/** Tải lại một trang; đang hiện trang lỗi proxy thì tải lại địa chỉ gốc. */
export function reloadWebContents(wc: WebContents, ignoreCache = false): void {
  const failed = wc.getURL().startsWith(PROXY_ERROR_PREFIX) ? failedLoads.get(wc)?.url : undefined
  if (failed) wc.loadURL(failed).catch(() => undefined)
  else if (ignoreCache) wc.reloadIgnoringCache()
  else wc.reload()
}

export function activePage(entry: TabEntry): PageEntry {
  return entry.pages.find((p) => p.id === entry.activePageId) ?? entry.pages[0]!
}

/** View của trang đang xem; null nếu tài khoản đã đóng để trả RAM. */
export function activeView(entry: TabEntry): TabView | null {
  return activePage(entry).view
}

export function pageState(page: PageEntry): PageState {
  const wc = page.view?.webContents
  if (!wc) return { id: page.id, home: page.home, url: page.url, title: page.title, loading: false }
  return {
    id: page.id,
    home: page.home,
    url: shownUrl(wc) || page.url,
    title: wc.getTitle(),
    loading: wc.isLoading(),
  }
}

export function pidOf(view: TabView): number | null {
  const pid = view.webContents.getOSProcessId()
  return pid > 0 ? pid : null
}
