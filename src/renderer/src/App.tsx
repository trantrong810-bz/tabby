import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { accountShortName } from '../../shared/account-name'
import type { AiTabActivity, VaultStatus } from '../../shared/types'
import type { AppData } from './app-data'
import { openBrowsers } from './browser-list'
import { AccountsScreen } from './components/AccountsScreen'
import { ActivityBar, type Feature } from './components/ActivityBar'
import { AppDialogs } from './components/AppDialogs'
import { AppSidebar } from './components/AppSidebar'
import { BrowserView } from './components/BrowserView'
import { IntroScreen } from './components/IntroScreen'
import { LockScreen } from './components/LockScreen'
import { NotificationPanel } from './components/NotificationPanel'
import { NotificationsScreen } from './components/NotificationsScreen'
import { ProxiesScreen } from './components/ProxiesScreen'
import { TypesContext } from './components/TypeName'
import { UtilitiesScreen } from './components/UtilitiesScreen'
import { UtilityMenu } from './components/UtilityMenu'
import { VaultErrorScreen } from './components/VaultErrorScreen'
import { VideoUtility } from './components/VideoUtility'
import { useAccountData } from './hooks/useAccountData'
import { useAiActivity } from './hooks/useAiActivity'
import { useAppDialogs } from './hooks/useAppDialogs'
import { useAppShortcuts } from './hooks/useAppShortcuts'
import { useBrowserActions } from './hooks/useBrowserActions'
import { useDownloads } from './hooks/useDownloads'
import { useMetrics } from './hooks/useMetrics'
import { useNotifications } from './hooks/useNotifications'
import { CoversPage, PageCoversProvider, usePageCovers } from './hooks/usePageCovers'
import { usePageFocus } from './hooks/usePageFocus'
import { usePageTools } from './hooks/usePageTools'
import { useProxies } from './hooks/useProxies'
import { useScreens } from './hooks/useScreens'
import { useTabLookups } from './hooks/useTabLookups'
import { useTabs } from './hooks/useTabs'
import { useUndoableTrash } from './hooks/useUndoableTrash'
import { useUtilities } from './hooks/useUtilities'
import { useVault } from './hooks/useVault'
import { useVideoDraft } from './hooks/useVideoDraft'

/** Chưa mở khóa thì chỉ hiện màn khóa; phần app chỉ dựng (và gọi IPC) sau khi mở khóa. */
export default function App() {
  const [vault, setVault] = useVault()
  if (vault === null) return null
  if (vault.state === 'osFailed') return <VaultErrorScreen onStatus={setVault} />
  // Khóa tạm (`pin`): app vẫn hiện và chạy; hộp PIN nằm ở lớp khóa main đặt trên cùng cửa sổ
  // (LockOverlayApp). Chỉ khi mở app lần đầu (`setup`, `locked`) mới thay cả màn bằng màn khóa.
  if (vault.state === 'setup' || vault.state === 'locked') {
    const apply = async (next: Promise<VaultStatus>): Promise<VaultStatus> => {
      const status = await next
      setVault(status)
      return status
    }
    return (
      <LockScreen
        status={vault}
        onSetup={(pin) => apply(window.api.setupVault(pin))}
        onUnlock={(pin) => apply(window.api.unlockVault(pin))}
        onUnlockUsernames={(names) => apply(window.api.unlockWithUsernames(names))}
      />
    )
  }
  return (
    <PageCoversProvider>
      <UnlockedApp vault={vault} onVault={setVault} />
    </PageCoversProvider>
  )
}

function UnlockedApp({
  vault,
  onVault,
}: {
  vault: VaultStatus
  onVault: (status: VaultStatus) => void
}) {
  const { i18n } = useTranslation()
  const { types, accounts, reload } = useAccountData()
  const { proxies } = useProxies()
  const data: AppData = { types, accounts, proxies, reload }
  const snapshot = useTabs()
  const activeTab = snapshot.tabs.find((tab) => tab.id === snapshot.activeId) ?? null
  const blanks = useMemo(() => snapshot.tabs.filter((tab) => tab.blank), [snapshot.tabs])
  const browsers = useMemo(() => openBrowsers(snapshot), [snapshot])
  const viewedBrowser = browsers.find((browser) => browser.slot === activeTab?.slot)
  const metricsSample = useMetrics()
  const { slotFor, tabStatusFor, memoryFor } = useTabLookups(snapshot, metricsSample)
  const ai = useAiActivity()
  const aiById = useMemo(() => new Map(ai.tabs.map((tab) => [tab.browserId, tab] as const)), [ai])
  const aiFor = (browserId: number): AiTabActivity | null => aiById.get(browserId) ?? null

  useEffect(() => {
    document.documentElement.lang = i18n.language
  }, [i18n.language])

  const dialogs = useAppDialogs()
  const { show: showDialog, hide: hideDialogs } = dialogs
  const openPalette = useCallback(() => showDialog('palette'), [showDialog])
  /** Trước khi tới một chỗ trong app từ bên ngoài (thông báo Windows, bảng nổi của AI). */
  const closeDialogs = useCallback(
    () => hideDialogs('settings', 'downloads', 'trash'),
    [hideDialogs],
  )
  const screens = useScreens()
  const { screen, picks, open: openScreen, close: closeScreens } = screens
  const openProxyScreen = (selectId: number | null): void =>
    openScreen({ kind: 'proxies', selectId })
  const utilities = useUtilities(screens)
  const { open: openUtility, closeMenu: closeUtilityMenu } = utilities
  const videoDraft = useVideoDraft()
  const notifications = useNotifications({
    accounts,
    proxies,
    screens,
    openTrash: () => showDialog('trash'),
    closeDialogs,
    openUtility,
  })
  const { close: closeNotifications } = notifications
  // Bấm thông báo Windows về video: mở tiện ích Tải video.
  useEffect(
    () =>
      window.api.onOpenVideos(() => {
        closeNotifications()
        closeDialogs()
        openUtility('video')
      }),
    [closeNotifications, closeDialogs, openUtility],
  )
  // Bảng nổi "AI đang dùng N tab": bấm tên thì về vùng trang web và tới tab đó.
  useEffect(
    () =>
      window.api.onGoToAiTab((browserId) => {
        closeScreens()
        closeNotifications()
        closeDialogs()
        void (
          browserId < 0 ? window.api.activateTab(browserId) : window.api.openTab(browserId)
        ).catch(() => undefined)
      }),
    [closeScreens, closeNotifications, closeDialogs],
  )

  // Danh sách tải chung (mọi tab); nút ở chân thanh bên hiện số file đang tải.
  const downloads = useDownloads(dialogs.isOpen('downloads'))
  const activeDownloads = downloads.filter(
    (d) => d.state === 'progressing' || d.state === 'paused',
  ).length
  const [picked, setPicked] = useState<ReadonlySet<number>>(() => new Set())
  const { trashAccounts, trashType, undoBar } = useUndoableTrash({
    reload,
    onTrashed: (ids) => setPicked((prev) => new Set([...prev].filter((id) => !ids.includes(id)))),
  })
  const actions = useBrowserActions({ snapshot, activeTab, slotFor, closeScreens, reload })
  // Ở đây chứ không ở `BrowserView`: lúc lưu tài khoản có khoảnh khắc không có tab nào, vùng trang bị dựng lại.
  const { hidden: pageHidden } = usePageCovers()
  const focusPage = usePageFocus(pageHidden)
  const shortcuts = useAppShortcuts({ shownTab: screen ? null : activeTab, openPalette })

  // Menu chuột phải trong trang: mã QR, tin báo.
  const pageTools = usePageTools()

  const lock = (): void => {
    void window.api.lockVault().then(onVault)
  }

  const activeFeature: Feature | null = notifications.open
    ? 'notifications'
    : utilities.menuOpen
      ? 'utilities'
      : dialogs.isOpen('settings')
        ? 'settings'
        : dialogs.isOpen('downloads')
          ? 'downloads'
          : dialogs.isOpen('trash')
            ? 'trash'
            : (screen?.kind ?? null)
  const selectFeature = (feature: Feature): void => {
    if (feature !== 'utilities') closeUtilityMenu()
    if (feature === 'notifications') return notifications.toggle()
    notifications.close()
    if (feature === 'utilities') return utilities.toggleMenu()
    // Bấm lại nút của màn đang mở là đóng nó.
    if (feature === 'accounts' || feature === 'proxies') {
      if (screen?.kind === feature) closeScreens()
      else if (feature === 'accounts') openScreen({ kind: 'accounts' })
      else openProxyScreen(null)
    } else if (feature === 'downloads') dialogs.show('downloads')
    else if (feature === 'trash') dialogs.show('trash')
    else if (feature === 'lock') {
      if (vault.pinEnabled) lock()
    } else dialogs.openSettings(dialogs.section)
  }

  return (
    <TypesContext.Provider value={types}>
      <div className="app">
        <ActivityBar
          active={activeFeature}
          activeDownloads={activeDownloads}
          showLock={vault.pinEnabled}
          unseenNotifications={notifications.open ? 0 : notifications.unseen}
          utilitiesOpen={utilities.menuOpen}
          onSelect={selectFeature}
        />
        <AppSidebar
          data={data}
          snapshot={snapshot}
          blanks={blanks}
          browsers={browsers}
          actions={actions}
          screens={screens}
          slotFor={slotFor}
          tabStatusFor={tabStatusFor}
          aiFor={aiFor}
          metricsSample={metricsSample}
          picked={picked}
          onPickedChange={setPicked}
          onOpenPalette={openPalette}
          undoBar={dialogs.isOpen('types') ? null : undoBar}
        />
        <main className="main">
          {screen?.kind === 'accounts' ? (
            <AccountsScreen
              key={screen.search ? `search-${picks}` : (screen.proxyId ?? 'all')}
              types={types}
              accounts={accounts}
              proxies={proxies}
              initialTypeId={null}
              initialProxyId={screen.proxyId ?? null}
              initialSearch={screen.search ?? null}
              onOpenProxy={openProxyScreen}
              onHistory={(account) => notifications.showAll(account.id)}
              statusFor={tabStatusFor}
              memoryFor={memoryFor}
              onOpenAccount={(account) => {
                closeScreens()
                void window.api.openTab(account.id)
              }}
              onOpenHere={actions.openHere}
              isHere={(id) => viewedBrowser?.ids.includes(id) ?? false}
              onEditAccount={(account) => dialogs.setForm({ kind: 'account', account })}
              onTrashAccounts={trashAccounts}
              onAddAccount={(typeId) =>
                dialogs.setForm({ kind: 'account', typeId: typeId ?? undefined })
              }
              onManageTypes={() => dialogs.show('types')}
              onDataChanged={reload}
              onClose={closeScreens}
              pinEnabled={vault.pinEnabled}
            />
          ) : screen?.kind === 'proxies' ? (
            <ProxiesScreen
              key={picks}
              proxies={proxies}
              accounts={accounts}
              blanks={blanks}
              initialSelectId={screen.selectId}
              pinEnabled={vault.pinEnabled}
              onShowAccounts={(proxyId) => openScreen({ kind: 'accounts', proxyId })}
              onAccountsChanged={() => {
                void reload()
              }}
              onClose={closeScreens}
            />
          ) : screen?.kind === 'utilities' && utilities.active ? (
            <UtilitiesScreen
              tabs={utilities.tabs}
              active={utilities.active}
              onSelect={openUtility}
              onClose={utilities.close}
            >
              <VideoUtility draft={videoDraft} onClose={() => utilities.close('video')} />
            </UtilitiesScreen>
          ) : screen?.kind === 'notifications' ? (
            <NotificationsScreen
              key={screen.accountId ?? 'all'}
              account={
                screen.accountId === null
                  ? null
                  : {
                      id: screen.accountId,
                      name: accountShortName(
                        accounts.find((a) => a.id === screen.accountId) ?? {
                          id: screen.accountId,
                          nickname: '',
                          username: null,
                        },
                      ),
                    }
              }
              onClearAccount={() => notifications.showAll(null)}
              canOpen={notifications.canOpen}
              onOpen={notifications.openActivity}
              onSetRead={notifications.setRead}
              onRemove={notifications.remove}
              onClose={closeScreens}
            />
          ) : activeTab ? (
            <BrowserView
              tab={activeTab}
              hidden={pageHidden}
              focusPage={focusPage}
              snapshot={snapshot}
              strip={viewedBrowser?.strip ?? []}
              aiFor={aiFor}
              shortcuts={shortcuts}
              pageTools={pageTools}
              data={data}
              actions={actions}
              slotFor={slotFor}
              onManageProxies={() => openProxyScreen(null)}
              onOpenCookies={() => dialogs.setCookieFor(activeTab.id)}
            />
          ) : (
            // Chưa mở gì, hoặc chỉ có tab chạy nền (ví dụ tài khoản luôn chạy tự mở).
            <IntroScreen backgroundCount={snapshot.tabs.length} />
          )}
        </main>

        {utilities.menuOpen && (
          <UtilityMenu
            active={screen?.kind === 'utilities' ? utilities.active : null}
            onOpen={openUtility}
            onClose={(refocus) => {
              closeUtilityMenu()
              if (refocus)
                document.querySelector<HTMLElement>('[data-feature="utilities"]')?.focus()
            }}
          />
        )}
        {notifications.open && <CoversPage />}
        {notifications.open && (
          <NotificationPanel
            items={notifications.items}
            alerts={notifications.alerts}
            onOpenAlert={notifications.openAlert}
            onDismissAlert={notifications.dismissAlert}
            onOpen={notifications.openActivity}
            onSetRead={notifications.setRead}
            onRemove={notifications.remove}
            onSeeAll={() => notifications.showAll(null)}
            onClose={notifications.closeToBell}
          />
        )}

        <AppDialogs
          dialogs={dialogs}
          data={data}
          vault={vault}
          onVault={onVault}
          onLock={lock}
          snapshot={snapshot}
          activeTab={activeTab}
          metricsSample={metricsSample}
          downloads={downloads}
          leaving={actions.leaving}
          screens={screens}
          onOpenUtility={openUtility}
          onShowNotifications={notifications.showAll}
          onTrashType={trashType}
          pageTools={pageTools}
          undoBar={undoBar}
        />
      </div>
    </TypesContext.Provider>
  )
}
