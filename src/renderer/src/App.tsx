import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { isGoogleSearch } from '../../shared/type-match'
import type { ActivityItem } from '../../shared/activity'
import type { AlertItem } from '../../shared/alerts'
import { activityDestination } from './activity-text'
import { useAlerts } from './hooks/useAlerts'
import { useActivity } from './hooks/useActivity'
import { NotificationPanel } from './components/NotificationPanel'
import { NotificationsScreen } from './components/NotificationsScreen'
import type {
  Account,
  AccountType,
  FindResult,
  PageState,
  TabState,
  TabStatus,
  VaultStatus,
  WhatsNew,
} from '../../shared/types'
import { AccountForm } from './components/AccountForm'
import { AccountPicker } from './components/AccountPicker'
import { SaveAccount } from './components/SaveAccount'
import { TypesContext } from './components/TypeName'
import { TYPE_SLOT, TypeText } from './components/TypeText'
import { UnsavedTabsDialog } from './components/UnsavedTabsDialog'
import { AccountTypesDialog } from './components/AccountTypesDialog'
import { AccountTypeForm } from './components/AccountTypeForm'
import { FindBar } from './components/FindBar'
import { PageStrip } from './components/PageStrip'
import { AddressBar } from './components/AddressBar'
import { SettingsScreen, type SettingsSection } from './components/SettingsScreen'
import { McpScreen } from './components/McpScreen'
import { MetricsPanel } from './components/MetricsPanel'
import { AccountsScreen } from './components/AccountsScreen'
import { ProxyPicker } from './components/ProxyPicker'
import { ProxiesScreen } from './components/ProxiesScreen'
import { CookieDialog } from './components/CookieDialog'
import { ActivityBar, type Feature } from './components/ActivityBar'
import { Sidebar } from './components/Sidebar'
import { TabArea } from './components/TabArea'
import { IntroScreen } from './components/IntroScreen'
import { TabSettings } from './components/TabSettings'
import { CommandPalette, type PaletteCommand } from './components/CommandPalette'
import { CookieIcon, SearchIcon } from './components/icons'
import { DownloadsDialog } from './components/DownloadsDialog'
import { useDownloads } from './hooks/useDownloads'
import { TrashDialog } from './components/TrashDialog'
import { UndoBar } from './components/UndoBar'
import { formatMemory } from './format'
import { UpdateDialog } from './components/UpdateDialog'
import { UpdateSettings } from './components/UpdateSettings'
import { WhatsNewDialog } from './components/WhatsNewDialog'
import { CredentialBar } from './components/CredentialBar'
import { LockScreen } from './components/LockScreen'
import { SecurityScreen } from './components/SecurityScreen'
import { VaultErrorScreen } from './components/VaultErrorScreen'
import { openBrowsers, type OpenBrowser } from './browser-list'
import { useVault } from './hooks/useVault'
import { useAccountData } from './hooks/useAccountData'
import { useProxies } from './hooks/useProxies'
import { useMetrics } from './hooks/useMetrics'
import { useAiActivity } from './hooks/useAiActivity'
import { useTabs } from './hooks/useTabs'
import { useUpdateState } from './hooks/useUpdateState'
import { accountDisplayName, accountShortName } from '../../shared/account-name'

type Modal =
  { kind: 'type'; type?: AccountType } | { kind: 'account'; typeId?: number; account?: Account }

/** Số thông báo mới nhất trong bảng thả xuống; cũ hơn thì xem ở "Xem tất cả thông báo". */
const PANEL_ITEMS = 50
/** Nút chuông ở cột tính năng. */
const BELL = '.activity-button[aria-haspopup="dialog"]'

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
  const { proxies } = useProxies()
  const snapshot = useTabs()
  const ai = useAiActivity()
  const aiById = useMemo(() => new Map(ai.tabs.map((tab) => [tab.browserId, tab] as const)), [ai])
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
  // Lọc thanh bên và chọn nhiều (Ctrl/Shift + bấm, Ctrl+A).
  const [filter, setFilter] = useState('')
  const [picked, setPicked] = useState<ReadonlySet<number>>(() => new Set())
  // Tài khoản đang khớp bộ lọc thanh bên; tài khoản bị ẩn không bị đếm hay đóng theo (đợt 4, mục 6A).
  const [matching, setMatching] = useState<ReadonlySet<number> | null>(null)
  // Màn Quản lý tài khoản (thay vùng trang web); typeId null = loại đầu tiên.
  /** Hộp Cookie đang mở cho tài khoản này (đổi tab thì tự ẩn). */
  const [cookieFor, setCookieFor] = useState<number | null>(null)
  // proxyId: mở từ số tài khoản ở màn Quản lý proxy (lọc sẵn theo proxy đó).
  const [accountsScreen, setAccountsScreen] = useState<{
    typeId: number | null
    proxyId?: number
    /** "Chọn tất cả kết quả" ở Ctrl+K, "Tới quản lý tài khoản" ở thanh bên; n đổi mỗi lần để màn dựng lại với lựa chọn mới. */
    search?: { text: string; ids: number[]; only: boolean; n: number }
  } | null>(null)
  /** Hộp Loại tài khoản (mở từ màn Quản lý tài khoản). */
  const [typesOpen, setTypesOpen] = useState(false)
  // Màn Quản lý proxy; selectId: mở từ proxy của một tài khoản (chọn sẵn dòng đó).
  const [proxyScreen, setProxyScreen] = useState<{ selectId: number | null; n: number } | null>(
    null,
  )

  // Chuông thông báo: bảng thả xuống, và màn "Xem tất cả" (accountId: "Xem lịch sử" của một tài khoản).
  const [notificationsOpen, setNotificationsOpen] = useState(false)
  const [notificationsScreen, setNotificationsScreen] = useState<{
    accountId: number | null
  } | null>(null)
  const activityPage = useActivity(PANEL_ITEMS)
  const alertsPage = useAlerts()
  /** Số trên chuông: cảnh báo mới và việc AI làm từ lần mở bảng trước. */
  const unseenNotifications = (activityPage?.unseen ?? 0) + (alertsPage?.unseen ?? 0)
  // Đang mở bảng mà có việc mới thì cũng là đã thấy.
  const newWhileOpen = notificationsOpen && unseenNotifications > 0
  useEffect(() => {
    if (newWhileOpen) void window.api.markActivitySeen().catch(() => undefined)
  }, [newWhileOpen])
  useEffect(() => {
    if (!notificationsOpen) return
    const close = (event: Event): void => {
      if (!(event.target as Element | null)?.closest?.(`.noti-panel, .menu-list, ${BELL}`))
        setNotificationsOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [notificationsOpen])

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
  // Trang đang xem có thể đã lưu thành tài khoản khác với tài khoản của trình duyệt.
  const activeSave = activeTab?.pageSaves[activeTab.activePageId]
  const pageAccount =
    activeSave?.kind === 'account'
      ? (accounts.find((account) => account.id === activeSave.accountId) ?? null)
      : activeAccount
  const labelFor = (accountId: number): string =>
    accountDisplayName(
      accounts.find((account) => account.id === accountId) ?? {
        id: accountId,
        nickname: '',
        username: null,
      },
    )

  const close = (): void => setModal(null)
  const done = (): void => {
    setModal(null)
    void reload()
  }

  // Xóa = chuyển vào Thùng rác, không hỏi lại; thanh ở đáy thanh bên cho "Hoàn tác" (mục 5A).
  const [undo, setUndo] = useState<{
    id: number
    message: string
    /** Câu có icon loại, hiện thay cho `message`. */
    content?: ReactNode
    restore: () => Promise<unknown>
  } | null>(null)
  const showUndo = (message: string, restore: () => Promise<unknown>, content?: ReactNode): void =>
    setUndo((prev) => ({ id: (prev?.id ?? 0) + 1, message, content, restore }))
  const trashAccounts = async (list: Account[]): Promise<void> => {
    if (list.length === 0) return
    const ids = list.map((a) => a.id)
    await window.api.removeAccounts(ids)
    setPicked((prev) => new Set([...prev].filter((id) => !ids.includes(id))))
    void reload()
    showUndo(
      list.length === 1
        ? t('undo.account', { name: accountShortName(list[0]!) })
        : t('undo.many', { count: list.length }),
      async () => {
        await window.api.restoreAccounts(ids)
        await reload()
      },
    )
  }
  const trashType = async (type: AccountType): Promise<void> => {
    await window.api.removeAccountType(type.id)
    void reload()
    showUndo(
      t('undo.type', { name: type.name }),
      async () => {
        await window.api.restoreAccountType(type.id)
        await reload()
      },
      <TypeText text={t('undo.type', { name: TYPE_SLOT })} type={type} />,
    )
  }

  const undoBar = undo && (
    <UndoBar
      key={undo.id}
      message={undo.message}
      content={undo.content}
      onUndo={undo.restore}
      onDismiss={() => setUndo(null)}
    />
  )

  const [paletteOpen, setPaletteOpen] = useState(false)
  // Ctrl+L / F6 / Alt+D: tăng để AddressBar nhảy vào ô địa chỉ.
  const [addressFocus, setAddressFocus] = useState(0)
  // Gợi ý hoặc menu chuột phải của ô địa chỉ đang mở: ẩn trang web để nó không che.
  const [addressPopup, setAddressPopup] = useState(false)
  /** Thanh tìm đang mở cho trang nào; `n` tăng mỗi lần bấm Ctrl+F. */
  const [find, setFind] = useState<{ browserId: number; pageId: number; n: number } | null>(null)
  const [findResult, setFindResult] = useState<FindResult | null>(null)
  const [credentialPopup, setCredentialPopup] = useState(false)
  const [pickerPopup, setPickerPopup] = useState(false)
  const [proxyPopup, setProxyPopup] = useState(false)
  /** Đang hỏi trước khi bỏ "Trống" còn tab chưa lưu; `to` null là đóng mọi tài khoản ở `from`. */
  const [leaving, setLeaving] = useState<{ from: number[]; to: Account | null } | null>(null)
  const [savePopup, setSavePopup] = useState(false)

  // Ctrl+K: trong giao diện bắt bằng keydown, trong trang web thì main chuyển qua onShortcut.
  useEffect(() => {
    const onKey = (event: KeyboardEvent): void => {
      const key = event.key.toLowerCase()
      const ctrl = (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey
      if (ctrl && key === 'k') {
        event.preventDefault()
        setPaletteOpen(true)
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
      else if (name === 'palette') setPaletteOpen(true)
    })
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
  // Trạng thái tab theo tài khoản: chấm ở thanh bên và bộ lọc Đang mở / Đang ngủ.
  const statusById = useMemo(
    () => new Map(snapshot.tabs.map((tab) => [tab.id, tab.status] as const)),
    [snapshot.tabs],
  )
  const tabStatusFor = useCallback(
    (accountId: number): TabStatus | null => statusById.get(accountId) ?? null,
    [statusById],
  )
  const slotById = useMemo(
    () => new Map(snapshot.tabs.map((tab) => [tab.id, tab.slot] as const)),
    [snapshot.tabs],
  )
  const slotFor = useCallback(
    (accountId: number): number | null => slotById.get(accountId) ?? null,
    [slotById],
  )
  const memoryById = useMemo(
    () => new Map((metricsSample?.tabs ?? []).map((tab) => [tab.accountId, tab.memoryKB] as const)),
    [metricsSample],
  )
  const memoryFor = useCallback(
    (accountId: number): number | null => memoryById.get(accountId) ?? null,
    [memoryById],
  )
  /** Về vùng trang web: đóng mọi màn đang thay chỗ nó. */
  const closeScreens = useCallback(() => {
    setAccountsScreen(null)
    setProxyScreen(null)
    setNotificationsScreen(null)
  }, [])
  // Bảng nổi "AI đang dùng N tab": bấm tên thì về vùng trang web và tới tab đó.
  useEffect(
    () =>
      window.api.onGoToAiTab((browserId) => {
        closeScreens()
        setNotificationsOpen(false)
        setSettingsOpen(false)
        setDownloadsOpen(false)
        setTrashOpen(false)
        void (
          browserId < 0 ? window.api.activateTab(browserId) : window.api.openTab(browserId)
        ).catch(() => undefined)
      }),
    [closeScreens],
  )
  // Các màn bảng có thanh đáy (số đang chọn, "Chọn tất cả"): bảng nổi nằm trên thanh đó.
  const hasBottomBar =
    accountsScreen !== null || proxyScreen !== null || notificationsScreen !== null
  useEffect(() => {
    void window.api.raiseAiPanel(hasBottomBar).catch(() => undefined)
  }, [hasBottomBar])
  const closeAccountsScreen = useCallback(() => setAccountsScreen(null), [])
  const closeProxyScreen = useCallback(() => setProxyScreen(null), [])
  const openProxyScreen = (selectId: number | null): void => {
    closeScreens()
    setProxyScreen((prev) => ({ selectId, n: (prev?.n ?? 0) + 1 }))
  }
  /** Mở màn Quản lý tài khoản với các tài khoản này được chọn sẵn; bỏ bộ lọc để thấy đủ; `only`: chỉ hiện chúng. */
  const manageAccounts = (ids: number[], text = '', only = false): void => {
    closeScreens()
    setAccountsScreen((prev) => ({
      typeId: null,
      search: { text, ids, only, n: (prev?.search?.n ?? 0) + 1 },
    }))
  }
  // Chuông thông báo (docs/plans/chuong-thong-bao.md).
  const notificationsHere = {
    accountIds: new Set(accounts.map((a) => a.id)),
    proxyIds: new Set(proxies.map((p) => p.id)),
  }
  const toggleNotifications = (): void => {
    if (!notificationsOpen) void window.api.markActivitySeen().catch(() => undefined)
    setNotificationsOpen(!notificationsOpen)
  }
  const setActivityRead = (ids: number[] | null, read: boolean): void => {
    if (ids?.length !== 0) void window.api.setActivityRead(ids, read).catch(() => undefined)
  }
  const removeActivity = (id: number): void => {
    void window.api.removeActivity(id).catch(() => undefined)
  }
  const openActivity = (item: ActivityItem): void => {
    setNotificationsOpen(false)
    if (!item.read) setActivityRead([item.id], true)
    const to = activityDestination(item, notificationsHere)
    if (to?.kind === 'accounts') manageAccounts(to.ids, '', to.ids.length > 1)
    else if (to?.kind === 'proxies') openProxyScreen(to.id)
    else if (to?.kind === 'trash') setTrashOpen(true)
  }
  /** Tới proxy có cảnh báo, hoặc mở tài khoản bị đăng xuất để đăng nhập lại. */
  const openAlert = ({ kind, targetId }: Pick<AlertItem, 'kind' | 'targetId'>): void => {
    setNotificationsOpen(false)
    if (kind !== 'signedOut') return openProxyScreen(targetId)
    closeScreens()
    void window.api.openTab(targetId).catch(() => undefined)
  }
  // Bấm thông báo Windows: đóng hộp thoại đang mở rồi tới đúng chỗ.
  const openAlertRef = useRef(openAlert)
  useEffect(() => {
    openAlertRef.current = openAlert
  })
  useEffect(
    () =>
      window.api.onOpenAlert((alert) => {
        setSettingsOpen(false)
        setDownloadsOpen(false)
        setTrashOpen(false)
        if (alert) return openAlertRef.current(alert)
        void window.api.markActivitySeen().catch(() => undefined)
        setNotificationsOpen(true)
      }),
    [],
  )
  const showNotifications = (accountId: number | null): void => {
    setNotificationsOpen(false)
    closeScreens()
    setNotificationsScreen({ accountId })
  }
  const activeFeature: Feature | null = notificationsOpen
    ? 'notifications'
    : settingsOpen
      ? 'settings'
      : downloadsOpen
        ? 'downloads'
        : trashOpen
          ? 'trash'
          : accountsScreen
            ? 'accounts'
            : proxyScreen
              ? 'proxies'
              : notificationsScreen
                ? 'notifications'
                : null
  const selectFeature = (feature: Feature): void => {
    if (feature === 'notifications') return toggleNotifications()
    setNotificationsOpen(false)
    if (feature === 'accounts') {
      setProxyScreen(null)
      setNotificationsScreen(null)
      setAccountsScreen((prev) => (prev ? null : { typeId: null }))
    } else if (feature === 'proxies') {
      if (proxyScreen) setProxyScreen(null)
      else openProxyScreen(null)
    } else if (feature === 'downloads') setDownloadsOpen(true)
    else if (feature === 'trash') setTrashOpen(true)
    else if (feature === 'lock') {
      if (vault.pinEnabled) lock()
    } else openSettings(section)
  }

  const blanks = useMemo(() => snapshot.tabs.filter((tab) => tab.blank), [snapshot.tabs])
  const browsers = useMemo(() => openBrowsers(snapshot), [snapshot])
  const viewedBrowser = browsers.find((browser) => browser.slot === activeTab?.slot)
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

  // Bỏ khỏi lựa chọn các tài khoản không còn (đã xóa, đổi từ MCP).
  const pickedIds = useMemo(
    () =>
      accounts
        .filter((a) => picked.has(a.id) && (matching === null || matching.has(a.id)))
        .map((a) => a.id),
    [accounts, picked, matching],
  )
  const pickedSet = useMemo(() => new Set(pickedIds), [pickedIds])

  /** Đổi proxy cho cả trình duyệt; có tài khoản thì là proxy của tài khoản. */
  const pickProxy = (tab: TabState, proxyId: number | null): void => {
    const saved = tab.blank
      ? window.api.setBlankProxy(tab.id, proxyId)
      : window.api.updateAccounts([tab.id], { proxyId }).then(() => reload())
    void saved.catch(() => undefined)
  }

  const commands: PaletteCommand[] = [
    { id: 'add-type', label: t('sidebar.addType'), run: () => setModal({ kind: 'type' }) },
    // Không dùng mã PIN thì không có khóa app.
    ...(vault.pinEnabled ? [{ id: 'lock', label: t('lock.lockNow'), run: lock }] : []),
    { id: 'mcp', label: t('mcp.open'), run: () => openSettings('mcp') },
    { id: 'metrics', label: t('metrics.open'), run: () => openSettings('metrics') },
    { id: 'security', label: t('security.open'), run: () => openSettings('security') },
    { id: 'settings', label: t('settings.title'), run: () => openSettings('general') },
    { id: 'trash', label: t('trash.title'), run: () => setTrashOpen(true) },
    { id: 'downloads', label: t('downloads.title'), run: () => setDownloadsOpen(true) },
    { id: 'proxies', label: t('proxies.title'), run: () => openProxyScreen(null) },
    { id: 'notifications', label: t('notifications.title'), run: () => showNotifications(null) },
  ]

  const cookieOpen = activeTab !== null && cookieFor === activeTab.id
  const dialogOpen =
    modal !== null ||
    typesOpen ||
    whatsNew !== null ||
    showUpdate ||
    paletteOpen ||
    settingsOpen ||
    trashOpen ||
    downloadsOpen ||
    notificationsOpen ||
    credentialPopup ||
    pickerPopup ||
    proxyPopup ||
    leavingPages.length > 0 ||
    savePopup ||
    cookieOpen
  const pageHidden = dialogOpen || addressPopup

  // Phím tắt như Chrome (docs/plans/phim-tat-chrome.md): chỉ khi đang ở vùng trang web, không có hộp nào mở.
  const shownTab = accountsScreen || proxyScreen || notificationsScreen ? null : activeTab
  const shortcutTab = dialogOpen ? null : shownTab
  const shortcutId = shortcutTab?.id ?? null
  const shortcutPage = shortcutTab?.activePageId ?? null
  // Sang trang khác thì đóng thanh tìm, như Chrome (mỗi tab một thanh).
  if (find && (find.browserId !== shownTab?.id || find.pageId !== shownTab.activePageId))
    setFind(null)
  const findOpen = find !== null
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
  useEffect(() => window.api.onFindResult(setFindResult), [])
  useEffect(() => {
    if (!findOpen) return
    return () => void window.api.stopFind(false).catch(() => undefined)
  }, [findOpen])

  return (
    <TypesContext.Provider value={types}>
      <div className="app">
        <ActivityBar
          active={activeFeature}
          activeDownloads={activeDownloads}
          showLock={vault.pinEnabled}
          unseenNotifications={notificationsOpen ? 0 : unseenNotifications}
          onSelect={selectFeature}
        />
        <aside className="sidebar theme-sidebar">
          <Sidebar
            types={types}
            accounts={accounts}
            selectedAccountId={snapshot.activeId}
            slotFor={slotFor}
            tabStatusFor={tabStatusFor}
            aiFor={(browserId) => aiById.get(browserId) ?? null}
            onCloseBrowsers={(list) => {
              for (const a of list) void window.api.closeTab(a.id)
            }}
            onManageAccounts={(list) => manageAccounts(list.map((a) => a.id))}
            onSetAlwaysOn={(list, alwaysOn) => {
              void window.api
                .updateAccounts(
                  list.map((a) => a.id),
                  { alwaysOn },
                )
                .then(() => reload())
                .catch(() => undefined)
            }}
            onSelectAccount={(account) => {
              // = "Bật" + "Đi tới": mở và chuyển sang; rời màn Quản lý tài khoản/proxy nếu đang mở.
              closeScreens()
              void window.api.openTab(account.id)
            }}
            blanks={blanks}
            onOpenBlank={(type) => {
              closeScreens()
              void window.api.openBlankBrowser(type.id).catch(() => undefined)
            }}
            onSelectBlank={(tab) => {
              closeScreens()
              void window.api.activateTab(tab.id)
            }}
            onCloseBlank={(tab) => askCloseTabs([tab.id])}
            browsers={browsers}
            onSelectBrowser={selectBrowser}
            onCloseBrowser={(browser) => askCloseTabs(browser.ids)}
            onOpenHere={openHere}
            onRenameBrowser={(id, name) => window.api.renameBrowser(id, name)}
            filter={filter}
            onFilterChange={setFilter}
            selectedIds={pickedSet}
            onSelectionChange={setPicked}
            onMatchingChange={setMatching}
          >
            <button
              type="button"
              className="btn palette-trigger"
              aria-keyshortcuts="Control+K"
              onClick={() => setPaletteOpen(true)}
            >
              <SearchIcon />
              <span className="palette-trigger-label">{t('palette.trigger')}</span>
              <kbd className="kbd">Ctrl K</kbd>
            </button>
          </Sidebar>
          {pickedIds.length > 0 && (
            <div className="selection-bar" role="region" aria-label={t('selection.label')}>
              <span className="selection-bar-count" role="status">
                {t('selection.count', { count: pickedIds.length })}
              </span>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  for (const id of pickedIds) void window.api.closeTab(id)
                }}
              >
                {t('sidebar.menu.close')}
              </button>
              <button type="button" className="btn btn-ghost" onClick={() => setPicked(new Set())}>
                {t('selection.clear')}
              </button>
            </div>
          )}
          {!typesOpen && undoBar}
          <div className="sidebar-footer">
            <span className="sidebar-ram">
              {metricsSample
                ? t('sidebar.ram', {
                    value: formatMemory(metricsSample.appMemoryKB, i18n.language),
                  })
                : ''}
            </span>
          </div>
        </aside>
        <main className="main">
          {accountsScreen ? (
            <AccountsScreen
              key={`${accountsScreen.typeId ?? 'first'}:${accountsScreen.proxyId ?? ''}:${accountsScreen.search?.n ?? ''}`}
              types={types}
              accounts={accounts}
              proxies={proxies}
              initialTypeId={accountsScreen.typeId}
              initialProxyId={accountsScreen.proxyId ?? null}
              initialSearch={accountsScreen.search ?? null}
              onOpenProxy={openProxyScreen}
              onHistory={(account) => showNotifications(account.id)}
              statusFor={tabStatusFor}
              memoryFor={memoryFor}
              onOpenAccount={(account) => {
                setAccountsScreen(null)
                void window.api.openTab(account.id)
              }}
              onOpenHere={openHere}
              isHere={(id) => viewedBrowser?.ids.includes(id) ?? false}
              onEditAccount={(account) => setModal({ kind: 'account', account })}
              onTrashAccounts={trashAccounts}
              onAddAccount={(typeId) => setModal({ kind: 'account', typeId: typeId ?? undefined })}
              onManageTypes={() => setTypesOpen(true)}
              onDataChanged={reload}
              onClose={closeAccountsScreen}
              pinEnabled={vault.pinEnabled}
            />
          ) : proxyScreen ? (
            <ProxiesScreen
              key={proxyScreen.n}
              proxies={proxies}
              accounts={accounts}
              blanks={blanks}
              initialSelectId={proxyScreen.selectId}
              pinEnabled={vault.pinEnabled}
              onShowAccounts={(proxyId) => {
                setProxyScreen(null)
                setAccountsScreen({ typeId: null, proxyId })
              }}
              onAccountsChanged={() => {
                void reload()
              }}
              onClose={closeProxyScreen}
            />
          ) : notificationsScreen ? (
            <NotificationsScreen
              key={notificationsScreen.accountId ?? 'all'}
              account={
                notificationsScreen.accountId === null
                  ? null
                  : {
                      id: notificationsScreen.accountId,
                      name: accountShortName(
                        accounts.find((a) => a.id === notificationsScreen.accountId) ?? {
                          id: notificationsScreen.accountId,
                          nickname: '',
                          username: null,
                        },
                      ),
                    }
              }
              onClearAccount={() => showNotifications(null)}
              canOpen={(item) => activityDestination(item, notificationsHere) !== null}
              onOpen={openActivity}
              onSetRead={setActivityRead}
              onRemove={removeActivity}
              onClose={closeScreens}
            />
          ) : snapshot.tabs.length === 0 ? (
            <IntroScreen backgroundCount={0} />
          ) : (
            <>
              {activeTab && (
                <PageStrip
                  tab={activeTab}
                  strip={viewedBrowser?.strip ?? []}
                  types={types}
                  accounts={accounts}
                  aiFor={(id) => aiById.get(id) ?? null}
                  onActivate={(id, pageId) => {
                    void window.api.activatePage(id, pageId)
                  }}
                  onClose={(id, pageId) => {
                    // Tab cuối của "Trống" đóng là mất đăng nhập: hỏi như khi đóng ở thanh bên.
                    const tab = snapshot.tabs.find((item) => item.id === id)
                    if (tab?.blank && tab.pages.length === 1) askCloseTabs([id])
                    else void window.api.closePage(id, pageId).catch(() => undefined)
                  }}
                  onNewPage={() => {
                    void window.api.openNewTab(activeTab.id)
                  }}
                />
              )}
              {activeTab && (
                <div className="toolbar">
                  <AddressBar
                    tab={activeTab}
                    readOnly={
                      activeTab.blank?.typeId !== null &&
                      (activeTab.pages.find((p) => p.id === activeTab.activePageId)?.home ?? false)
                    }
                    accountPicker={
                      (pageAccount || activeTab.blank) && (
                        <AccountPicker
                          types={types}
                          accounts={accounts}
                          current={pageAccount}
                          slotFor={slotFor}
                          viewedSlot={activeTab.slot}
                          onPick={(account) => pickAccount(activeTab, account)}
                          onPopupChange={setPickerPopup}
                        />
                      )
                    }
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
                    suggest={(text) => window.api.suggestAddress(activeTab.id, text)}
                    onOpenInNewPage={(text) => {
                      void window.api.openPageFromInput(activeTab.id, text)
                    }}
                    onPasteAndGo={() => {
                      void window.api.pasteAndGo(activeTab.id)
                    }}
                    focusSignal={addressFocus}
                    onPopupChange={setAddressPopup}
                    onResetZoom={() => {
                      void window.api.zoomTab(activeTab.id, 'reset')
                    }}
                  />
                  <ProxyPicker
                    key={activeTab.id}
                    proxies={proxies}
                    current={
                      activeTab.blank ? activeTab.blank.proxyId : (activeAccount?.proxyId ?? null)
                    }
                    onPick={(proxyId) => pickProxy(activeTab, proxyId)}
                    onManage={() => openProxyScreen(null)}
                    onPopupChange={setProxyPopup}
                  />
                  <button
                    type="button"
                    className="btn btn-icon btn-sm toolbar-cookie"
                    aria-label={t('cookies.button')}
                    title={t('cookies.button')}
                    onClick={() => setCookieFor(activeTab.id)}
                  >
                    <CookieIcon />
                  </button>
                  {activeSave?.kind === 'unsaved' && (
                    <SaveAccount
                      tab={activeTab}
                      types={types}
                      accounts={accounts}
                      onSaved={() => void reload()}
                      onPopupChange={setSavePopup}
                    />
                  )}
                  {pageAccount && activeSave?.kind !== 'unsaved' && (
                    <CredentialBar account={pageAccount} onPopupChange={setCredentialPopup} />
                  )}
                </div>
              )}
              {activeTab && find && (
                <FindBar
                  key={find.pageId}
                  focusSignal={find.n}
                  result={findResult}
                  onFind={(text, forward) => {
                    void window.api.findInPage(find.browserId, text, forward).catch(() => undefined)
                  }}
                  onClose={() => {
                    void window.api.stopFind(true).catch(() => undefined)
                    setFind(null)
                  }}
                />
              )}
              {activeTab ? (
                <TabArea
                  hidden={pageHidden}
                  pageKey={`${activeTab.id}:${activeTab.activePageId}`}
                />
              ) : (
                // Chỉ có tab chạy nền (ví dụ tài khoản luôn chạy tự mở), chưa xem tab nào: trước đây vùng
                // chính trắng trơn (rà soát giao diện đợt 2, mục 17).
                <IntroScreen backgroundCount={snapshot.tabs.length} />
              )}
            </>
          )}
        </main>

        {notificationsOpen && (
          <NotificationPanel
            items={activityPage?.items ?? null}
            alerts={alertsPage?.items}
            onOpenAlert={openAlert}
            onDismissAlert={(item) => {
              void window.api.dismissAlert(item.kind, item.targetId).catch(() => undefined)
            }}
            onOpen={openActivity}
            onSetRead={setActivityRead}
            onRemove={removeActivity}
            onSeeAll={() => showNotifications(null)}
            onClose={() => {
              setNotificationsOpen(false)
              document.querySelector<HTMLElement>(BELL)?.focus()
            }}
          />
        )}

        {cookieOpen && activeTab && (
          <CookieDialog
            accountId={activeTab.id}
            accountName={activeTab.blank ? t('sidebar.blank') : labelFor(activeTab.id)}
            pageUrl={activeTab.url}
            pages={activeTab.pages}
            activePageId={activeTab.activePageId}
            onClose={() => {
              setCookieFor(null)
              // Cookie vừa sửa thì "Sửa lần cuối" của tài khoản cũng đổi.
              void reload()
            }}
          />
        )}

        {leaving && leavingPages.length > 0 && (
          <UnsavedTabsDialog
            pages={leavingPages}
            switchTo={leaving.to}
            onConfirm={() =>
              leaving.to ? switchAccount(leaving.from[0]!, leaving.to) : closeTabs(leaving.from)
            }
            onCancel={() => setLeaving(null)}
          />
        )}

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
              manageAccounts(
                found.map((account) => account.id),
                query,
              )
            }}
            onClose={() => setPaletteOpen(false)}
          />
        )}
        {typesOpen && (
          <AccountTypesDialog
            types={types}
            countFor={(typeId) => accounts.filter((a) => a.typeId === typeId).length}
            onAdd={() => setModal({ kind: 'type' })}
            onEdit={(type) => setModal({ kind: 'type', type })}
            onDelete={(type) => {
              void trashType(type)
            }}
            onReorder={(ids) => {
              void window.api
                .reorderAccountTypes(ids)
                .catch(() => undefined)
                .then(() => reload())
            }}
            onClose={() => setTypesOpen(false)}
            undo={undoBar}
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
            proxies={proxies}
            onDone={done}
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
    </TypesContext.Provider>
  )
}
