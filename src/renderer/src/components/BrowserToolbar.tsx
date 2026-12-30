import { useTranslation } from 'react-i18next'
import type { TabState } from '../../../shared/types'
import type { AppData } from '../app-data'
import type { BrowserActions } from '../hooks/useBrowserActions'
import { AccountPicker } from './AccountPicker'
import { AddressBar } from './AddressBar'
import { CredentialBar } from './CredentialBar'
import { CookieIcon } from './icons'
import { ProxyPicker } from './ProxyPicker'
import { SaveAccount } from './SaveAccount'

export interface BrowserToolbarProps {
  tab: TabState
  data: AppData
  actions: BrowserActions
  slotFor: (accountId: number) => number | null
  addressFocus: number
  onManageProxies: () => void
  onOpenCookies: () => void
  /** Vừa lưu tài khoản: đưa con trỏ về trang. */
  focusPage: () => void
}

/** Thanh công cụ của trình duyệt đang xem: địa chỉ, tài khoản, proxy, cookie, lưu hoặc đăng nhập. */
export function BrowserToolbar({
  tab,
  data: { types, accounts, proxies, reload },
  actions,
  slotFor,
  addressFocus,
  onManageProxies,
  onOpenCookies,
  focusPage,
}: BrowserToolbarProps) {
  const { t } = useTranslation()
  const activeAccount = accounts.find((account) => account.id === tab.id) ?? null
  // Trang đang xem có thể đã lưu thành tài khoản khác với tài khoản của trình duyệt.
  const activeSave = tab.pageSaves[tab.activePageId]
  const pageAccount =
    activeSave?.kind === 'account'
      ? (accounts.find((account) => account.id === activeSave.accountId) ?? null)
      : activeAccount

  return (
    <div className="toolbar">
      <AddressBar
        tab={tab}
        readOnly={
          tab.blank?.typeId !== null &&
          (tab.pages.find((p) => p.id === tab.activePageId)?.home ?? false)
        }
        accountPicker={
          (pageAccount || tab.blank) && (
            <AccountPicker
              types={types}
              accounts={accounts}
              current={pageAccount}
              slotFor={slotFor}
              viewedSlot={tab.slot}
              onPick={(account) => actions.pickAccount(tab, account)}
            />
          )
        }
        onBack={() => {
          void window.api.goBack(tab.id)
        }}
        onForward={() => {
          void window.api.goForward(tab.id)
        }}
        onReload={() => {
          void window.api.reload(tab.id)
        }}
        onNavigate={(url) => {
          void window.api.navigateTab(tab.id, url)
        }}
        suggest={(text) => window.api.suggestAddress(tab.id, text)}
        onOpenInNewPage={(text) => {
          void window.api.openPageFromInput(tab.id, text)
        }}
        onPasteAndGo={() => {
          void window.api.pasteAndGo(tab.id)
        }}
        focusSignal={addressFocus}
        onResetZoom={() => {
          void window.api.zoomTab(tab.id, 'reset')
        }}
      />
      <ProxyPicker
        key={tab.id}
        proxies={proxies}
        current={tab.blank ? tab.blank.proxyId : (activeAccount?.proxyId ?? null)}
        onPick={(proxyId) => actions.pickProxy(tab, proxyId)}
        onManage={onManageProxies}
      />
      <button
        type="button"
        className="btn btn-icon btn-sm toolbar-cookie"
        aria-label={t('cookies.button')}
        title={t('cookies.button')}
        onClick={onOpenCookies}
      >
        <CookieIcon />
      </button>
      {activeSave?.kind === 'unsaved' && (
        <SaveAccount
          tab={tab}
          types={types}
          accounts={accounts}
          onSaved={() => {
            focusPage()
            void reload()
          }}
        />
      )}
      {pageAccount && activeSave?.kind !== 'unsaved' && <CredentialBar account={pageAccount} />}
    </div>
  )
}
