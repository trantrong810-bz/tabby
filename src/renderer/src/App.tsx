import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Account, AccountType, LockSnapshot, VaultStatus, WhatsNew } from '../../shared/types'
import { AccountForm } from './components/AccountForm'
import { AccountTypeForm } from './components/AccountTypeForm'
import { PageStrip } from './components/PageStrip'
import { AddressBar } from './components/AddressBar'
import { ConfirmDialog } from './components/ConfirmDialog'
import { SettingsScreen, type SettingsSection } from './components/SettingsScreen'
import { McpScreen } from './components/McpScreen'
import { MetricsPanel } from './components/MetricsPanel'
import { Sidebar } from './components/Sidebar'
import { TabArea } from './components/TabArea'
import { TabBar } from './components/TabBar'
import { TabSettings } from './components/TabSettings'
import { CommandPalette, type PaletteCommand } from './components/CommandPalette'
import { DownloadIcon, LockIcon, SearchIcon, SettingsIcon, TrashIcon } from './components/icons'
import { DownloadsDialog } from './components/DownloadsDialog'
import { useDownloads } from './hooks/useDownloads'
import { TrashDialog } from './components/TrashDialog'
import { formatMemory } from './format'
import { UpdateDialog } from './components/UpdateDialog'
import { UpdateSettings } from './components/UpdateSettings'
import { WhatsNewDialog } from './components/WhatsNewDialog'
import { CredentialBar } from './components/CredentialBar'
import { LockBackdrop } from './components/LockBackdrop'
import { LockScreen } from './components/LockScreen'
import { SecurityScreen } from './components/SecurityScreen'
import { useVault } from './hooks/useVault'
import { useAccountData } from './hooks/useAccountData'
import { useMetrics } from './hooks/useMetrics'
import { useTabs } from './hooks/useTabs'
import { useUpdateState } from './hooks/useUpdateState'
import { accountDisplayName } from '../../shared/account-name'

type Modal =
  | { kind: 'type'; type?: AccountType }
  | { kind: 'account'; typeId?: number; account?: Account }
  | { kind: 'deleteType'; type: AccountType }
  | { kind: 'deleteAccount'; account: Account }
  | { kind: 'deleteMany'; ids: number[] }

/** Chưa mở khóa thì chỉ hiện màn khóa; phần app chỉ dựng (và gọi IPC) sau khi mở khóa. */
export default function App() {
  const [vault, setVault] = useVault()
  const lockedState = vault?.state ?? null
  const [snapshot, setSnapshot] = useState<LockSnapshot | null>(null)
  // Khóa tạm: lấy ảnh nền mờ main chụp lúc khóa (chụp mất tối đa 300 ms nên chờ một chút rồi hỏi).
  useEffect(() => {
    if (lockedState !== 'pin') return
    let alive = true
    const timer = setTimeout(() => {
      void window.api.getLockSnapshot().then(
        (s) => {
          if (alive) setSnapshot(s)
        },
        () => undefined,
      )
    }, 350)
    return () => {
      alive = false
      clearTimeout(timer)
      // Rời khóa tạm (mở khóa hoặc khóa hẳn): bỏ ảnh khỏi bộ nhớ giao diện.
      setSnapshot(null)
    }
  }, [lockedState])
  if (vault === null) return null
  if (vault.state !== 'unlocked') {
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
        backdrop={snapshot ? <LockBackdrop snapshot={snapshot} /> : undefined}
      />
    )
  }
  return <UnlockedApp vault={vault} onVault={setVault} />
}

function UnlockedApp({
  vault,
  onVault,
}: {
  vault: VaultStatus
  onVault: (status: VaultStatus) => void
}) {
  const { t, i18n } = useTranslation()
  const { types, accounts, reload } = useAccountData()
  const snapshot = useTabs()
  const metricsSample = useMetrics()
  const [modal, setModal] = useState<Modal | null>(null)
  // Hộp Cài đặt (modal); khi mở, trang web ẩn để không che hộp.
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [section, setSection] = useState<SettingsSection>('general')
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
  const [trashOpen, setTrashOpen] = useState(false)
  // Danh sách tải chung (mọi tab); nút ở chân thanh bên hiện số file đang tải.
  const downloads = useDownloads()
  const [downloadsOpen, setDownloadsOpen] = useState(false)
  const activeDownloads = downloads.filter(
    (d) => d.state === 'progressing' || d.state === 'paused',
  ).length
  // Lọc thanh bên và chọn nhiều (Ctrl/Shift + bấm, Ctrl+A, "Chọn tất cả kết quả").
  const [filter, setFilter] = useState('')
  const [picked, setPicked] = useState<ReadonlySet<number>>(() => new Set())

  useEffect(() => {
    document.documentElement.lang = i18n.language
  }, [i18n.language])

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
    update.status !== 'idle' && updateKey !== dismissedUpdate && modal === null && whatsNew === null

  const activeTab = snapshot.tabs.find((tab) => tab.id === snapshot.activeId) ?? null
  const activeAccount = activeTab
    ? (accounts.find((account) => account.id === activeTab.id) ?? null)
    : null
  const labelFor = (accountId: number): string =>
    accountDisplayName(
      accounts.find((account) => account.id === accountId) ?? {
        id: accountId,
        label: '',
        username: null,
      },
    )

  const close = (): void => setModal(null)
  const done = (): void => {
    setModal(null)
    void reload()
  }

  const [paletteOpen, setPaletteOpen] = useState(false)

  // Ctrl+K: trong giao diện bắt bằng keydown, trong trang web thì main chuyển qua onShortcut.
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      if (
        (event.ctrlKey || event.metaKey) &&
        !event.altKey &&
        !event.shiftKey &&
        event.key.toLowerCase() === 'k'
      ) {
        event.preventDefault()
        setPaletteOpen(true)
      }
    }
    window.addEventListener('keydown', onKey)
    const unsubscribe = window.api.onShortcut(() => setPaletteOpen(true))
    return () => {
      window.removeEventListener('keydown', onKey)
      unsubscribe()
    }
  }, [])

  const lock = (): void => {
    void window.api.lockVault().then(onVault)
  }
  const openSettings = (next: SettingsSection): void => {
    setSection(next)
    setSettingsOpen(true)
  }

  const openIds = useMemo(() => snapshot.tabs.map((tab) => tab.id), [snapshot.tabs])
  // Chấm xanh ở thanh bên: chỉ tab đang chạy (không tính tab ngủ hay đã đóng để trả RAM).
  const runningIdSet = useMemo(
    () =>
      new Set(
        snapshot.tabs
          .filter((tab) => tab.status === 'active' || tab.status === 'running')
          .map((tab) => tab.id),
      ),
    [snapshot.tabs],
  )
  const typeFor = (accountId: number): AccountType | null => {
    const account = accounts.find((a) => a.id === accountId)
    return types.find((type) => type.id === account?.typeId) ?? null
  }

  // Bỏ khỏi lựa chọn các tài khoản không còn (đã xóa, đổi từ MCP).
  const pickedIds = useMemo(
    () => accounts.filter((account) => picked.has(account.id)).map((account) => account.id),
    [accounts, picked],
  )
  const pickedSet = useMemo(() => new Set(pickedIds), [pickedIds])

  const reorder = (work: Promise<void>): void => {
    void work.catch(() => undefined).then(() => reload())
  }

  const commands: PaletteCommand[] = [
    { id: 'add-type', label: t('sidebar.addType'), run: () => setModal({ kind: 'type' }) },
    { id: 'lock', label: t('lock.lockNow'), run: lock },
    { id: 'mcp', label: t('mcp.open'), run: () => openSettings('mcp') },
    { id: 'metrics', label: t('metrics.open'), run: () => openSettings('metrics') },
    { id: 'security', label: t('security.open'), run: () => openSettings('security') },
    { id: 'settings', label: t('settings.title'), run: () => openSettings('general') },
    { id: 'trash', label: t('trash.title'), run: () => setTrashOpen(true) },
    { id: 'downloads', label: t('downloads.title'), run: () => setDownloadsOpen(true) },
  ]

  const pageHidden =
    modal !== null ||
    whatsNew !== null ||
    showUpdate ||
    paletteOpen ||
    settingsOpen ||
    trashOpen ||
    downloadsOpen

  return (
    <div className="app">
      <aside className="sidebar theme-sidebar">
        <Sidebar
          types={types}
          accounts={accounts}
          selectedAccountId={snapshot.activeId}
          openAccountIds={runningIdSet}
          onSelectAccount={(account) => {
            void window.api.openTab(account.id)
          }}
          onAddType={() => setModal({ kind: 'type' })}
          onAddAccount={(type) => setModal({ kind: 'account', typeId: type.id })}
          onEditType={(type) => setModal({ kind: 'type', type })}
          onDeleteType={(type) => setModal({ kind: 'deleteType', type })}
          onEditAccount={(account) => setModal({ kind: 'account', account })}
          onDeleteAccount={(account) => setModal({ kind: 'deleteAccount', account })}
          filter={filter}
          onFilterChange={setFilter}
          selectedIds={pickedSet}
          onSelectionChange={setPicked}
          onReorderAccounts={(typeId, ids) => reorder(window.api.reorderAccounts(typeId, ids))}
          onReorderTypes={(ids) => reorder(window.api.reorderAccountTypes(ids))}
        >
          <button
            type="button"
            className="btn palette-trigger"
            aria-keyshortcuts="Control+K"
            onClick={() => setPaletteOpen(true)}
          >
            <SearchIcon />
            <span className="palette-trigger-label">{t('palette.open')}</span>
            <kbd className="kbd">Ctrl K</kbd>
          </button>
          {snapshot.tabs.length > 0 && (
            <TabBar
              snapshot={snapshot}
              labelFor={labelFor}
              typeFor={typeFor}
              alwaysOnFor={(accountId) =>
                accounts.find((account) => account.id === accountId)?.alwaysOn ?? false
              }
              onActivate={(accountId) => {
                void window.api.activateTab(accountId)
              }}
              onClose={(accountId) => {
                void window.api.closeTab(accountId)
              }}
            />
          )}
        </Sidebar>
        {pickedIds.length > 0 && (
          <div className="selection-bar" role="region" aria-label={t('selection.label')}>
            <span className="selection-bar-count" role="status">
              {t('selection.count', { count: pickedIds.length })}
            </span>
            <button
              type="button"
              className="btn btn-delete"
              onClick={() => setModal({ kind: 'deleteMany', ids: pickedIds })}
            >
              <TrashIcon />
              {t('common.delete')}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => setPicked(new Set())}>
              {t('selection.clear')}
            </button>
          </div>
        )}
        <div className="sidebar-footer">
          <span className="sidebar-ram">
            {metricsSample
              ? t('sidebar.ram', { value: formatMemory(metricsSample.appMemoryKB, i18n.language) })
              : ''}
          </span>
          <button
            type="button"
            className="btn btn-icon downloads-button"
            aria-label={t('downloads.button', { count: activeDownloads })}
            title={t('downloads.button', { count: activeDownloads })}
            aria-haspopup="dialog"
            onClick={() => setDownloadsOpen(true)}
          >
            <DownloadIcon />
            {activeDownloads > 0 && (
              <span className="downloads-count" aria-hidden="true">
                {activeDownloads}
              </span>
            )}
          </button>
          <button
            type="button"
            className="btn btn-icon"
            aria-label={t('trash.title')}
            title={t('trash.title')}
            aria-haspopup="dialog"
            onClick={() => setTrashOpen(true)}
          >
            <TrashIcon />
          </button>
          <button
            type="button"
            className="btn btn-icon"
            aria-label={t('lock.lockNow')}
            title={t('lock.lockNow')}
            onClick={lock}
          >
            <LockIcon />
          </button>
          <button
            type="button"
            className="btn btn-icon"
            aria-label={t('settings.title')}
            title={t('settings.title')}
            aria-haspopup="dialog"
            onClick={() => openSettings(section)}
          >
            <SettingsIcon />
          </button>
        </div>
      </aside>
      <main className="main">
        {snapshot.tabs.length === 0 ? (
          <div className="empty-state main-empty">
            <p className="empty-state-title">{t('main.emptyTitle')}</p>
            <p>{t('main.placeholder')}</p>
            <p className="field-hint">{t('main.paletteHint')}</p>
          </div>
        ) : (
          <>
            {activeTab && (
              <PageStrip
                tab={activeTab}
                onActivate={(pageId) => {
                  void window.api.activatePage(activeTab.id, pageId)
                }}
                onClose={(pageId) => {
                  void window.api.closePage(activeTab.id, pageId)
                }}
                onNewPage={() => {
                  void window.api.openHomePage(activeTab.id)
                }}
              />
            )}
            {activeTab && (
              <div className="toolbar">
                <AddressBar
                  tab={activeTab}
                  readOnly={
                    activeTab.pages.find((p) => p.id === activeTab.activePageId)?.home ?? false
                  }
                  accountLabel={labelFor(activeTab.id)}
                  accountType={typeFor(activeTab.id)}
                  onBack={() => {
                    void window.api.goBack(activeTab.id)
                  }}
                  onForward={() => {
                    void window.api.goForward(activeTab.id)
                  }}
                  onReload={() => {
                    void window.api.reload(activeTab.id)
                  }}
                  onNavigate={(url) => {
                    void window.api.navigateTab(activeTab.id, url)
                  }}
                />
                {activeAccount && <CredentialBar account={activeAccount} />}
              </div>
            )}
            <TabArea hidden={pageHidden} />
          </>
        )}
      </main>

      {settingsOpen && (
        <SettingsScreen
          onClose={() => setSettingsOpen(false)}
          section={section}
          onSection={setSection}
          tabs={<TabSettings totalSystemKB={metricsSample?.totalSystemKB ?? null} />}
          security={<SecurityScreen status={vault} onStatus={onVault} />}
          mcp={
            <McpScreen
              types={types}
              accounts={accounts}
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

      {paletteOpen && (
        <CommandPalette
          types={types}
          accounts={accounts}
          openAccountIds={openIds}
          commands={commands}
          onOpenAccount={(account) => {
            void window.api.openTab(account.id)
          }}
          onSelectResults={(query, found) => {
            setFilter(query)
            setPicked(new Set(found.map((account) => account.id)))
          }}
          onClose={() => setPaletteOpen(false)}
        />
      )}
      {modal?.kind === 'type' && (
        <AccountTypeForm
          type={modal.type}
          onDone={done}
          onCancel={close}
          onIconChanged={() => {
            void reload()
          }}
        />
      )}
      {modal?.kind === 'account' && (
        <AccountForm
          types={types}
          typeId={modal.typeId}
          account={modal.account}
          onDone={done}
          onCancel={close}
        />
      )}
      {modal?.kind === 'deleteType' && (
        <ConfirmDialog
          title={t('confirm.deleteTypeTitle')}
          message={t('confirm.deleteType', {
            name: modal.type.name,
            count: accounts.filter((a) => a.typeId === modal.type.id).length,
          })}
          confirmLabel={t('confirm.moveToTrash')}
          onConfirm={async () => {
            await window.api.removeAccountType(modal.type.id)
            done()
          }}
          onCancel={close}
        />
      )}
      {modal?.kind === 'deleteMany' && (
        <ConfirmDialog
          title={t('confirm.deleteManyTitle')}
          message={t('confirm.deleteMany', { count: modal.ids.length })}
          confirmLabel={t('confirm.moveToTrash')}
          onConfirm={async () => {
            await window.api.removeAccounts(modal.ids)
            setPicked(new Set())
            done()
          }}
          onCancel={close}
        />
      )}
      {downloadsOpen && (
        <DownloadsDialog downloads={downloads} onClose={() => setDownloadsOpen(false)} />
      )}
      {trashOpen && (
        <TrashDialog
          onClose={() => setTrashOpen(false)}
          onChanged={() => {
            void reload()
          }}
        />
      )}
      {modal?.kind === 'deleteAccount' && (
        <ConfirmDialog
          title={t('confirm.deleteAccountTitle')}
          message={t('confirm.deleteAccount', { name: accountDisplayName(modal.account) })}
          confirmLabel={t('confirm.moveToTrash')}
          onConfirm={async () => {
            await window.api.removeAccount(modal.account.id)
            done()
          }}
          onCancel={close}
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
    </div>
  )
}
