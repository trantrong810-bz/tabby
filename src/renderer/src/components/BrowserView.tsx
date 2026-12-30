import type { AiTabActivity, TabState, TabsSnapshot } from '../../../shared/types'
import type { OpenBrowser } from '../browser-list'
import type { AppShortcuts } from '../hooks/useAppShortcuts'
import { usePageCovers } from '../hooks/usePageCovers'
import { usePageFocus } from '../hooks/usePageFocus'
import { BrowserToolbar, type BrowserToolbarProps } from './BrowserToolbar'
import { FindBar } from './FindBar'
import { PageStrip } from './PageStrip'
import { TabArea } from './TabArea'

export interface BrowserViewProps extends Omit<BrowserToolbarProps, 'focusPage' | 'addressFocus'> {
  tab: TabState
  snapshot: TabsSnapshot
  /** Dải tab của trình duyệt đang xem. */
  strip: OpenBrowser['strip']
  aiFor: (browserId: number) => AiTabActivity | null
  shortcuts: AppShortcuts
}

/** Vùng trang web: dải tab, thanh công cụ, thanh tìm và ô chứa trang của trình duyệt đang xem. */
export function BrowserView({
  tab,
  snapshot,
  strip,
  aiFor,
  shortcuts: { addressFocus, find, findResult, closeFind: onCloseFind },
  ...toolbar
}: BrowserViewProps) {
  const {
    data: { types, accounts },
    actions,
  } = toolbar
  const { hidden } = usePageCovers()
  const focusPage = usePageFocus(hidden)
  return (
    <>
      <PageStrip
        tab={tab}
        strip={strip}
        types={types}
        accounts={accounts}
        aiFor={aiFor}
        onActivate={(id, pageId) => {
          void window.api.activatePage(id, pageId)
        }}
        onClose={(id, pageId) => {
          // Tab cuối của "Trống" đóng là mất đăng nhập: hỏi như khi đóng ở thanh bên.
          const closing = snapshot.tabs.find((item) => item.id === id)
          if (closing?.blank && closing.pages.length === 1) actions.askCloseTabs([id])
          else void window.api.closePage(id, pageId).catch(() => undefined)
        }}
        onNewPage={() => {
          void window.api.openNewTab(tab.id)
        }}
      />
      <BrowserToolbar {...toolbar} tab={tab} addressFocus={addressFocus} focusPage={focusPage} />
      {find && (
        <FindBar
          key={find.pageId}
          focusSignal={find.n}
          result={findResult}
          onFind={(text, forward) => {
            void window.api.findInPage(find.browserId, text, forward).catch(() => undefined)
          }}
          onClose={onCloseFind}
        />
      )}
      <TabArea hidden={hidden} pageKey={`${tab.id}:${tab.activePageId}`} />
    </>
  )
}
