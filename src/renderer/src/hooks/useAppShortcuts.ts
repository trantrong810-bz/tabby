import { useCallback, useEffect, useState } from 'react'
import type { FindResult, TabState } from '../../../shared/types'
import { useFindResult } from './useFindResult'
import { usePageCovers } from './usePageCovers'

export interface AppShortcutsOptions {
  /** Tab đang hiện ở vùng trang web; null khi đang ở màn khác. */
  shownTab: TabState | null
  /** Hàm giữ nguyên giữa các lần vẽ. */
  openPalette: () => void
}

export interface PageFind {
  browserId: number
  pageId: number
  /** Tăng mỗi lần bấm Ctrl+F. */
  n: number
}

export interface AppShortcuts {
  /** Ctrl+L / F6 / Alt+D: tăng để AddressBar nhảy vào ô địa chỉ. */
  addressFocus: number
  /** Thanh tìm đang mở cho trang nào. */
  find: PageFind | null
  findResult: FindResult | null
  closeFind: () => void
}

/** Phím tắt của app: tìm nhanh, ô địa chỉ, tìm trong trang và các phím tab như Chrome. */
export function useAppShortcuts({ shownTab, openPalette }: AppShortcutsOptions): AppShortcuts {
  const { dialogOpen } = usePageCovers()
  const [addressFocus, setAddressFocus] = useState(0)
  const [find, setFind] = useState<PageFind | null>(null)

  // Ctrl+K: trong giao diện bắt bằng keydown, trong trang web thì main chuyển qua onShortcut.
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      const key = event.key.toLowerCase()
      const ctrl = (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey
      if (ctrl && key === 'k') {
        event.preventDefault()
        openPalette()
      } else if (
        (ctrl && key === 'l') ||
        (key === 'f6' && !event.ctrlKey && !event.metaKey && !event.altKey && !event.shiftKey) ||
        (key === 'd' && event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey)
      ) {
        event.preventDefault()
        setAddressFocus((n) => n + 1)
      }
    }
    window.addEventListener('keydown', onKey)
    const unsubscribe = window.api.onShortcut((name) => {
      if (name === 'address') setAddressFocus((n) => n + 1)
      else if (name === 'palette') openPalette()
    })
    return () => {
      window.removeEventListener('keydown', onKey)
      unsubscribe()
    }
  }, [openPalette])

  // Phím tắt như Chrome (docs/plans/phim-tat-chrome.md): chỉ khi đang ở vùng trang web, không có hộp nào mở.
  const shortcutTab = dialogOpen ? null : shownTab
  const shortcutId = shortcutTab?.id ?? null
  const shortcutPage = shortcutTab?.activePageId ?? null
  // Sang trang khác thì đóng thanh tìm, như Chrome (mỗi tab một thanh).
  if (find && (find.browserId !== shownTab?.id || find.pageId !== shownTab.activePageId))
    setFind(null)
  useEffect(
    () =>
      window.api.onShortcut((name) => {
        if (shortcutId === null || shortcutPage === null) return
        if (name === 'palette' || name === 'address') return
        if (name === 'find') {
          setFind((prev) => ({
            browserId: shortcutId,
            pageId: shortcutPage,
            n: (prev?.n ?? 0) + 1,
          }))
          return
        }
        void window.api
          .runPageShortcut(shortcutId, name)
          .then((done) => {
            if (!done) return
            if (name === 'newPage') setAddressFocus((n) => n + 1)
            // Con trỏ đã về trang web: ô đang gõ dở ở khung app thôi nhận chữ.
            else if (document.activeElement instanceof HTMLElement) document.activeElement.blur()
          })
          .catch(() => undefined)
      }),
    [shortcutId, shortcutPage],
  )

  const findResult = useFindResult(find !== null)
  const closeFind = useCallback(() => {
    void window.api.stopFind(true).catch(() => undefined)
    setFind(null)
  }, [])
  return { addressFocus, find, findResult, closeFind }
}
