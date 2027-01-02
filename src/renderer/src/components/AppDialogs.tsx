import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type {
  AccountType,
  DownloadEntry,
  MetricsSample,
  TabState,
  TabsSnapshot,
  VaultStatus,
  WhatsNew,
} from '../../../shared/types'
import { accountDisplayName } from '../../../shared/account-name'
import type { AppData } from '../app-data'
import type { AppDialogsState } from '../hooks/useAppDialogs'
import type { BrowserActions } from '../hooks/useBrowserActions'
import type { PageTools } from '../hooks/usePageTools'
import type { Screens } from '../hooks/useScreens'
import { useUpdateState } from '../hooks/useUpdateState'
import { UTILITIES, type UtilityId } from '../utilities'
import { AccountForm } from './AccountForm'
import { AccountTypeForm } from './AccountTypeForm'
import { AccountTypesDialog } from './AccountTypesDialog'
import { CommandPalette, type PaletteCommand } from './CommandPalette'
import { CookieDialog } from './CookieDialog'
import { DownloadsDialog } from './DownloadsDialog'
import { McpScreen } from './McpScreen'
import { MetricsPanel } from './MetricsPanel'
import { QrDialog } from './QrDialog'
import { SecurityScreen } from './SecurityScreen'
import { SettingsScreen } from './SettingsScreen'
import { TabSettings } from './TabSettings'
import { TrashDialog } from './TrashDialog'
import { UnsavedTabsDialog } from './UnsavedTabsDialog'
import { UpdateDialog } from './UpdateDialog'
import { UpdateSettings } from './UpdateSettings'
import { WhatsNewDialog } from './WhatsNewDialog'

export interface AppDialogsProps {
  dialogs: AppDialogsState
  data: AppData
  vault: VaultStatus
  onVault: (status: VaultStatus) => void
  onLock: () => void
  snapshot: TabsSnapshot
  activeTab: TabState | null
  metricsSample: MetricsSample | null
  downloads: DownloadEntry[]
  leaving: BrowserActions['leaving']
  screens: Screens
  onOpenUtility: (id: UtilityId) => void
  onShowNotifications: (accountId: number | null) => void
  onTrashType: (type: AccountType) => Promise<void>
  pageTools: Pick<PageTools, 'qr' | 'closeQr'>
  /** Thanh "Hoàn tác" hiện trong hộp Loại tài khoản khi hộp đó đang mở. */
  undoBar: ReactNode
}

/** Mọi hộp thoại của khung app. Hộp nào mở thì tự ẩn trang web (`useCoversPage`). */
export function AppDialogs({
  dialogs,
  data: { types, accounts, proxies, reload },
  vault,
  onVault,
  onLock,
  snapshot,
  activeTab,
  metricsSample,
  downloads,
  leaving,
  screens,
  onOpenUtility,
  onShowNotifications,
  onTrashType,
  pageTools: { qr, closeQr },
  undoBar,
}: AppDialogsProps) {
  const { t } = useTranslation()
  const { form, section } = dialogs
  const settingsOpen = dialogs.isOpen('settings')
  const update = useUpdateState()
  const [appVersion, setAppVersion] = useState<string | null>(null)
  useEffect(() => {
    if (!settingsOpen || section !== 'updates' || appVersion !== null) return
    let alive = true
    void window.api.getAppVersion().then((v) => {
      if (alive) setAppVersion(v)
    })
    return () => {
      alive = false
    }
  }, [settingsOpen, section, appVersion])

  // "Để sau" giấu hộp thoại cập nhật tới khi có bản khác hoặc tải xong.
  const [dismissedUpdate, setDismissedUpdate] = useState<string | null>(null)
  const [whatsNew, setWhatsNew] = useState<WhatsNew | null>(null)

  useEffect(() => {
    void window.api
      .getWhatsNew()
      .then(setWhatsNew)
      .catch(() => undefined)
  }, [])

  const updateKey =
    update.status === 'idle'
      ? null
      : `${update.version}:${update.status === 'downloaded' ? 'ready' : 'offer'}`
  const showUpdate =
    update.status !== 'idle' && updateKey !== dismissedUpdate && form === null && whatsNew === null

  const labelFor = (accountId: number): string =>
    accountDisplayName(
      accounts.find((account) => account.id === accountId) ?? {
        id: accountId,
        nickname: '',
        username: null,
      },
    )

  const close = (): void => dialogs.setForm(null)
  const done = (): void => {
    dialogs.setForm(null)
    void reload()
  }

  const openIds = useMemo(() => snapshot.tabs.map((tab) => tab.id), [snapshot.tabs])
  const commands: PaletteCommand[] = [
    { id: 'add-type', label: t('sidebar.addType'), run: () => dialogs.setForm({ kind: 'type' }) },
    // Không dùng mã PIN thì không có khóa app.
    ...(vault.pinEnabled ? [{ id: 'lock', label: t('lock.lockNow'), run: onLock }] : []),
    { id: 'mcp', label: t('mcp.open'), run: () => dialogs.openSettings('mcp') },
    { id: 'metrics', label: t('metrics.open'), run: () => dialogs.openSettings('metrics') },
    { id: 'security', label: t('security.open'), run: () => dialogs.openSettings('security') },
    { id: 'settings', label: t('settings.title'), run: () => dialogs.openSettings('general') },
    { id: 'trash', label: t('trash.title'), run: () => dialogs.show('trash') },
    { id: 'downloads', label: t('downloads.title'), run: () => dialogs.show('downloads') },
    {
      id: 'proxies',
      label: t('proxies.title'),
      run: () => screens.open({ kind: 'proxies', selectId: null }),
    },
    ...UTILITIES.map(({ id }) => ({
      id: `utility-${id}`,
      label: t(`utilities.name.${id}`),
      run: () => onOpenUtility(id),
    })),
    { id: 'notifications', label: t('notifications.title'), run: () => onShowNotifications(null) },
  ]

  const cookieOpen = activeTab !== null && dialogs.cookieFor === activeTab.id

  return (
    <>
      {cookieOpen && activeTab && (
        <CookieDialog
          accountId={activeTab.id}
          accountName={activeTab.blank ? t('sidebar.blank') : labelFor(activeTab.id)}
          pageUrl={activeTab.url}
          pages={activeTab.pages}
          activePageId={activeTab.activePageId}
          onClose={() => {
            dialogs.setCookieFor(null)
            // Cookie vừa sửa thì "Sửa lần cuối" của tài khoản cũng đổi.
            void reload()
          }}
        />
      )}

      {qr && <QrDialog key={qr.url} qr={qr} onClose={closeQr} />}

      {leaving && (
        <UnsavedTabsDialog
          pages={leaving.pages}
          switchTo={leaving.to}
          onConfirm={leaving.confirm}
          onCancel={leaving.cancel}
        />
      )}

      {settingsOpen && (
        <SettingsScreen
          onClose={() => dialogs.hide('settings')}
          section={section}
          onSection={dialogs.setSection}
          tabs={<TabSettings totalSystemKB={metricsSample?.totalSystemKB ?? null} />}
          security={<SecurityScreen status={vault} onStatus={onVault} />}
          mcp={
            <McpScreen
              types={types}
              onDataChanged={() => {
                void reload()
              }}
            />
          }
          updates={
            <UpdateSettings
              version={appVersion}
              state={update}
              onCheck={() => window.api.checkForUpdates()}
              onDownload={() => {
                void window.api.downloadUpdate()
              }}
              onInstall={() => {
                void window.api.installUpdate()
              }}
            />
          }
          metrics={
            <MetricsPanel
              sample={metricsSample}
              tabs={snapshot.tabs}
              onOpenTestTabs={(n) => window.api.openTestTabs(n)}
              onExport={() => window.api.exportMetricsCsv()}
            />
          }
        />
      )}

      {dialogs.isOpen('palette') && (
        <CommandPalette
          types={types}
          accounts={accounts}
          openAccountIds={openIds}
          commands={commands}
          onOpenAccount={(account) => {
            void window.api.openTab(account.id)
          }}
          onSelectResults={(query, found) => {
            screens.manageAccounts(
              found.map((account) => account.id),
              query,
            )
          }}
          onClose={() => dialogs.hide('palette')}
        />
      )}
      {dialogs.isOpen('types') && (
        <AccountTypesDialog
          types={types}
          countFor={(typeId) => accounts.filter((a) => a.typeId === typeId).length}
          onAdd={() => dialogs.setForm({ kind: 'type' })}
          onEdit={(type) => dialogs.setForm({ kind: 'type', type })}
          onDelete={(type) => {
            void onTrashType(type)
          }}
          onReorder={(ids) => {
            void window.api
              .reorderAccountTypes(ids)
              .catch(() => undefined)
              .then(() => reload())
          }}
          onClose={() => dialogs.hide('types')}
          undo={undoBar}
        />
      )}
      {form?.kind === 'type' && (
        <AccountTypeForm
          type={form.type}
          onDone={done}
          onCancel={close}
          onIconChanged={() => {
            void reload()
          }}
        />
      )}
      {form?.kind === 'account' && (
        <AccountForm
          types={types}
          typeId={form.typeId}
          account={form.account}
          proxies={proxies}
          onDone={done}
          onCancel={close}
        />
      )}
      {dialogs.isOpen('downloads') && (
        <DownloadsDialog downloads={downloads} onClose={() => dialogs.hide('downloads')} />
      )}
      {dialogs.isOpen('trash') && (
        <TrashDialog
          onClose={() => dialogs.hide('trash')}
          onChanged={() => {
            void reload()
          }}
        />
      )}
      {whatsNew && (
        <WhatsNewDialog
          whatsNew={whatsNew}
          onClose={() => {
            setWhatsNew(null)
            void window.api.dismissWhatsNew()
          }}
        />
      )}
      {showUpdate && (
        <UpdateDialog
          state={update}
          onDownload={() => {
            void window.api.downloadUpdate()
          }}
          onInstall={() => {
            void window.api.installUpdate()
          }}
          onDismiss={() => setDismissedUpdate(updateKey)}
        />
      )}
    </>
  )
}
