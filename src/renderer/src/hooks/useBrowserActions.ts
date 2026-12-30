import { useEffect, useRef, useState } from 'react'
import { isGoogleSearch } from '../../../shared/type-match'
import type { Account, PageState, TabState, TabsSnapshot } from '../../../shared/types'
import type { OpenBrowser } from '../browser-list'

export interface BrowserActionsOptions {
  snapshot: TabsSnapshot
  activeTab: TabState | null
  slotFor: (accountId: number) => number | null
  closeScreens: () => void
  reload: () => Promise<void>
}

/** Đóng, đổi, mở tài khoản trong các trình duyệt riêng; hỏi trước khi mất tab chưa lưu. */
export function useBrowserActions({
  snapshot,
  activeTab,
  slotFor,
  closeScreens,
  reload,
}: BrowserActionsOptions) {
  /** Đang hỏi trước khi bỏ "Trống" còn tab chưa lưu; `to` null là đóng mọi tài khoản ở `from`. */
  const [leaving, setLeaving] = useState<{ from: number[]; to: Account | null } | null>(null)
  // Tài khoản xem gần nhất ở từng trình duyệt: bấm dòng trình duyệt thì về đúng chỗ đó.
  const lastViewed = useRef(new Map<number, number>())
  const viewedSlot = activeTab?.slot
  const viewedId = activeTab?.id
  useEffect(() => {
    if (viewedSlot !== undefined && viewedId !== undefined)
      lastViewed.current.set(viewedSlot, viewedId)
  }, [viewedSlot, viewedId])
  const selectBrowser = ({ slot, ids }: OpenBrowser): void => {
    closeScreens()
    const last = lastViewed.current.get(slot)
    const id = last !== undefined && ids.includes(last) ? last : ids[0]!
    void window.api.activateTab(id).catch(() => undefined)
  }

  const unsavedPages = (tab: TabState): PageState[] =>
    tab.blank
      ? tab.pages.filter(
          // Tab mới còn ở Google thì không có gì để mất.
          (page) => tab.pageSaves[page.id]?.kind !== 'account' && !isGoogleSearch(page.url),
        )
      : []
  const leavingPages = snapshot.tabs
    .filter((tab) => leaving?.from.includes(tab.id))
    .flatMap(unsavedPages)
  const closeTabs = (ids: number[]): void => {
    setLeaving(null)
    for (const id of ids) void window.api.closeTab(id).catch(() => undefined)
  }
  /** Đóng các tài khoản; "Trống" còn tab chưa lưu thì hỏi trước. */
  const askCloseTabs = (ids: number[]): void => {
    const unsaved = snapshot.tabs.some(
      (tab) => ids.includes(tab.id) && unsavedPages(tab).length > 0,
    )
    if (unsaved) setLeaving({ from: ids, to: null })
    else closeTabs(ids)
  }
  // Đổi tài khoản của tab đang xem. Tài khoản đang mở thì main chỉ chuyển tới chỗ đó, không đóng gì.
  const switchAccount = (from: number, to: Account): void => {
    setLeaving(null)
    void window.api.switchAccount(from, to.id).catch(() => undefined)
  }
  const pickAccount = (tab: TabState, to: Account): void => {
    const elsewhere =
      slotFor(to.id) !== null ||
      snapshot.tabs.some(
        (b) =>
          b.id !== tab.id &&
          Object.values(b.pageSaves).some((s) => s.kind === 'account' && s.accountId === to.id),
      )
    // Tab duy nhất của "Trống" đổi tài khoản thì "Trống" đóng, mất đăng nhập chưa lưu.
    if (!elsewhere && tab.pages.length === 1 && unsavedPages(tab).length > 0)
      setLeaving({ from: [tab.id], to })
    else switchAccount(tab.id, to)
  }
  /** Đưa tài khoản vào trình duyệt đang xem. */
  const openHere = activeTab
    ? (account: Account): void => {
        closeScreens()
        void window.api.openTabIn(account.id, activeTab.id).catch(() => undefined)
      }
    : undefined

  /** Đổi proxy cho cả trình duyệt; có tài khoản thì là proxy của tài khoản. */
  const pickProxy = (tab: TabState, proxyId: number | null): void => {
    const saved = tab.blank
      ? window.api.setBlankProxy(tab.id, proxyId)
      : window.api.updateAccounts([tab.id], { proxyId }).then(() => reload())
    void saved.catch(() => undefined)
  }

  return {
    selectBrowser,
    askCloseTabs,
    pickAccount,
    openHere,
    pickProxy,
    /** Câu hỏi đang chờ trả lời (`UnsavedTabsDialog`); null là không có gì để hỏi. */
    leaving:
      leaving && leavingPages.length > 0
        ? {
            pages: leavingPages,
            to: leaving.to,
            confirm: (): void =>
              leaving.to ? switchAccount(leaving.from[0]!, leaving.to) : closeTabs(leaving.from),
            cancel: (): void => setLeaving(null),
          }
        : null,
  }
}

export type BrowserActions = ReturnType<typeof useBrowserActions>
