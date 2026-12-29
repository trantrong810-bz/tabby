// API an toàn cho giao diện. CHỈ CLAUDE sửa file này.
// Chỉ expose các hàm gọi kênh cố định; không expose ipcRenderer hay bất cứ API Node nào.
import { contextBridge, ipcRenderer } from 'electron'
import type {
  AiActivitySnapshot,
  DownloadEntry,
  FindResult,
  MetricsSample,
  MuseUsage,
  TabsSnapshot,
  UpdateState,
  VaultStatus,
} from '../shared/types'
import type { AlertKind } from '../shared/alerts'
import type { ThemeState } from '../shared/theme'
import { IPC, IPC_EVENTS, type AppApi, type AppShortcut } from '../shared/ipc-contract'

const api: AppApi = {
  listAccountTypes: () => ipcRenderer.invoke(IPC.accountTypesList),
  createAccountType: (input) => ipcRenderer.invoke(IPC.accountTypesCreate, input),
  updateAccountType: (id, patch) => ipcRenderer.invoke(IPC.accountTypesUpdate, id, patch),
  removeAccountType: (id) => ipcRenderer.invoke(IPC.accountTypesRemove, id),
  listAccounts: (typeId) => ipcRenderer.invoke(IPC.accountsList, typeId),
  searchAccounts: (query) => ipcRenderer.invoke(IPC.accountsSearch, query),
  createAccount: (input) => ipcRenderer.invoke(IPC.accountsCreate, input),
  suggestNickname: () => ipcRenderer.invoke(IPC.accountsSuggestNickname),
  updateAccount: (id, patch) => ipcRenderer.invoke(IPC.accountsUpdate, id, patch),
  removeAccount: (id) => ipcRenderer.invoke(IPC.accountsRemove, id),
  removeAccounts: (ids) => ipcRenderer.invoke(IPC.accountsRemoveMany, ids),
  updateAccounts: (ids, patch) => ipcRenderer.invoke(IPC.accountsUpdateMany, ids, patch),
  getAccountColumns: () => ipcRenderer.invoke(IPC.accountColumnsGet),
  setAccountColumns: (keys) => ipcRenderer.invoke(IPC.accountColumnsSet, keys),
  getCookieCounts: (typeId) => ipcRenderer.invoke(IPC.accountsCookieCounts, typeId),
  onCookieCount: (listener) => {
    const wrapped = (_event: unknown, accountId: number, count: number): void =>
      listener(accountId, count)
    ipcRenderer.on(IPC_EVENTS.cookieCountChanged, wrapped)
    return () => {
      ipcRenderer.removeListener(IPC_EVENTS.cookieCountChanged, wrapped)
    }
  },
  getActivity: (query) => ipcRenderer.invoke(IPC.activityList, query),
  markActivitySeen: () => ipcRenderer.invoke(IPC.activitySeen),
  setActivityRead: (ids, read) => ipcRenderer.invoke(IPC.activitySetRead, ids, read),
  removeActivity: (id) => ipcRenderer.invoke(IPC.activityRemove, id),
  getAlerts: () => ipcRenderer.invoke(IPC.alertsList),
  dismissAlert: (kind, targetId) => ipcRenderer.invoke(IPC.alertsDismiss, kind, targetId),
  getAlertToasts: () => ipcRenderer.invoke(IPC.alertsToastGet),
  setAlertToasts: (enabled) => ipcRenderer.invoke(IPC.alertsToastSet, enabled),
  getAppBehavior: () => ipcRenderer.invoke(IPC.appBehaviorGet),
  setAppBehavior: (patch) => ipcRenderer.invoke(IPC.appBehaviorSet, patch),
  onAlertsChanged: (listener) => {
    const wrapped = (): void => listener()
    ipcRenderer.on(IPC_EVENTS.alertsChanged, wrapped)
    return () => {
      ipcRenderer.removeListener(IPC_EVENTS.alertsChanged, wrapped)
    }
  },
  onOpenAlert: (listener) => {
    const wrapped = (_event: unknown, alert: { kind: AlertKind; targetId: number } | null): void =>
      listener(alert)
    ipcRenderer.on(IPC_EVENTS.alertsOpen, wrapped)
    return () => {
      ipcRenderer.removeListener(IPC_EVENTS.alertsOpen, wrapped)
    }
  },
  onActivityChanged: (listener) => {
    const wrapped = (): void => listener()
    ipcRenderer.on(IPC_EVENTS.activityChanged, wrapped)
    return () => {
      ipcRenderer.removeListener(IPC_EVENTS.activityChanged, wrapped)
    }
  },
  listMuseUsage: () => ipcRenderer.invoke(IPC.museList),
  readMuseUsage: (ids, part) => ipcRenderer.invoke(IPC.museRead, ids, part),
  onMuseUsage: (listener) => {
    const wrapped = (_event: unknown, usage: MuseUsage): void => listener(usage)
    ipcRenderer.on(IPC_EVENTS.museChanged, wrapped)
    return () => {
      ipcRenderer.removeListener(IPC_EVENTS.museChanged, wrapped)
    }
  },
  copyCookies: (id, format) => ipcRenderer.invoke(IPC.accountsCopyCookies, id, format),
  saveAccountCookiesFile: (id, format) => ipcRenderer.invoke(IPC.accountsSaveCookies, id, format),
  listCookies: (id) => ipcRenderer.invoke(IPC.cookiesList, id),
  saveCookie: (id, cookie, original) => ipcRenderer.invoke(IPC.cookiesSave, id, cookie, original),
  removeCookies: (id, keys) => ipcRenderer.invoke(IPC.cookiesRemove, id, keys),
  undoRemoveCookies: (id) => ipcRenderer.invoke(IPC.cookiesUndoRemove, id),
  importCookiesText: (id, text) => ipcRenderer.invoke(IPC.cookiesImportText, id, text),
  pickCookieFile: () => ipcRenderer.invoke(IPC.cookiesPickFile),
  saveCookieRecordsFile: (records, format) =>
    ipcRenderer.invoke(IPC.cookiesSaveRecordsFile, records, format),
  importCookiesFile: (id) => ipcRenderer.invoke(IPC.cookiesImportFile, id),
  exportCookiesText: (id, keys, format) =>
    ipcRenderer.invoke(IPC.cookiesExportText, id, keys, format),
  exportCookiesFile: (id, keys, format) =>
    ipcRenderer.invoke(IPC.cookiesExportFile, id, keys, format),
  previewAccountImportText: (text) => ipcRenderer.invoke(IPC.accountImportPreviewText, text),
  previewAccountImportFile: () => ipcRenderer.invoke(IPC.accountImportPreviewFile),
  getAccountImportCookies: (sessionId, index) =>
    ipcRenderer.invoke(IPC.accountImportCookies, sessionId, index),
  saveAccountImportCookie: (sessionId, index, cookie, id) =>
    ipcRenderer.invoke(IPC.accountImportCookieSave, sessionId, index, cookie, id),
  removeAccountImportCookies: (sessionId, index, ids) =>
    ipcRenderer.invoke(IPC.accountImportCookiesRemove, sessionId, index, ids),
  undoRemoveAccountImportCookies: (sessionId, index) =>
    ipcRenderer.invoke(IPC.accountImportCookiesUndoRemove, sessionId, index),
  importAccountImportCookiesText: (sessionId, index, text) =>
    ipcRenderer.invoke(IPC.accountImportCookiesImportText, sessionId, index, text),
  importAccountImportCookiesFile: (sessionId, index) =>
    ipcRenderer.invoke(IPC.accountImportCookiesImportFile, sessionId, index),
  exportAccountImportCookiesText: (sessionId, index, ids, format) =>
    ipcRenderer.invoke(IPC.accountImportCookiesExportText, sessionId, index, ids, format),
  exportAccountImportCookiesFile: (sessionId, index, ids, format) =>
    ipcRenderer.invoke(IPC.accountImportCookiesExportFile, sessionId, index, ids, format),
  importAccountRow: (sessionId, index) =>
    ipcRenderer.invoke(IPC.accountImportRow, sessionId, index),
  copyAccountImportErrors: (sessionId, reasons) =>
    ipcRenderer.invoke(IPC.accountImportCopyErrors, sessionId, reasons),
  saveAccountImportSample: () => ipcRenderer.invoke(IPC.accountImportSaveSample),
  discardAccountImport: (sessionId) => ipcRenderer.invoke(IPC.accountImportDiscard, sessionId),
  exportAccountsFile: (ids, pin) => ipcRenderer.invoke(IPC.accountsExportFile, ids, pin),
  listTrash: () => ipcRenderer.invoke(IPC.trashList),
  restoreAccounts: (ids) => ipcRenderer.invoke(IPC.accountsRestore, ids),
  restoreAccountType: (id) => ipcRenderer.invoke(IPC.accountTypesRestore, id),
  purgeAccounts: (ids) => ipcRenderer.invoke(IPC.accountsPurge, ids),
  purgeAccountType: (id) => ipcRenderer.invoke(IPC.accountTypesPurge, id),
  emptyTrash: () => ipcRenderer.invoke(IPC.trashEmpty),
  reorderAccounts: (typeId, ids) => ipcRenderer.invoke(IPC.accountsReorder, typeId, ids),
  reorderAccountTypes: (ids) => ipcRenderer.invoke(IPC.accountTypesReorder, ids),
  setAccountTypeMcp: (id, enabled) => ipcRenderer.invoke(IPC.accountTypesSetMcp, id, enabled),
  setAccountTypePageControl: (id, enabled) =>
    ipcRenderer.invoke(IPC.accountTypesSetPageControl, id, enabled),
  setAccountTypeAiNotes: (id, notes) => ipcRenderer.invoke(IPC.accountTypesSetAiNotes, id, notes),
  setAccountTypeIcon: (id, icon) => ipcRenderer.invoke(IPC.accountTypesSetIcon, id, icon),
  setAccountTypeIconBg: (id, color) => ipcRenderer.invoke(IPC.accountTypesSetIconBg, id, color),
  pickAccountTypeIcon: (id) => ipcRenderer.invoke(IPC.accountTypesPickIcon, id),
  setAccountMcp: (id, enabled) => ipcRenderer.invoke(IPC.accountsSetMcp, id, enabled),
  setAccountLifecycle: (id, patch) => ipcRenderer.invoke(IPC.accountsSetLifecycle, id, patch),
  getMcpStatus: () => ipcRenderer.invoke(IPC.mcpStatus),
  setMcpEnabled: (enabled) => ipcRenderer.invoke(IPC.mcpSetEnabled, enabled),
  setMcpPort: (port) => ipcRenderer.invoke(IPC.mcpSetPort, port),
  regenerateMcpToken: () => ipcRenderer.invoke(IPC.mcpRegenerateToken),
  listMcpAudit: (limit) => ipcRenderer.invoke(IPC.mcpAudit, limit),
  onDataChanged: (listener) => {
    const wrapped = (): void => listener()
    ipcRenderer.on(IPC_EVENTS.dataChanged, wrapped)
    return () => ipcRenderer.removeListener(IPC_EVENTS.dataChanged, wrapped)
  },
  listTabs: () => ipcRenderer.invoke(IPC.tabsList),
  openTab: (id) => ipcRenderer.invoke(IPC.tabsOpen, id),
  openTabInBackground: (id) => ipcRenderer.invoke(IPC.tabsOpenBackground, id),
  suggestAddress: (id, text) => ipcRenderer.invoke(IPC.tabsSuggest, id, text),
  openPageFromInput: (id, text) => ipcRenderer.invoke(IPC.tabsOpenPageInput, id, text),
  pasteAndGo: (id) => ipcRenderer.invoke(IPC.tabsPasteAndGo, id),
  openTabIn: (id, browserId) => ipcRenderer.invoke(IPC.tabsOpenIn, id, browserId),
  switchAccount: (fromId, toId) => ipcRenderer.invoke(IPC.tabsSwitchAccount, fromId, toId),
  openBlankBrowser: (typeId) => ipcRenderer.invoke(IPC.tabsOpenBlank, typeId),
  checkSaveAccount: (browserId, pageId, target) =>
    ipcRenderer.invoke(IPC.tabsCheckSave, browserId, pageId, target),
  saveAccountFromPage: (browserId, pageId, target, answers) =>
    ipcRenderer.invoke(IPC.tabsSaveAccount, browserId, pageId, target, answers),
  setBlankProxy: (browserId, proxyId) =>
    ipcRenderer.invoke(IPC.tabsSetBlankProxy, browserId, proxyId),
  closeTab: (id) => ipcRenderer.invoke(IPC.tabsClose, id),
  activateTab: (id) => ipcRenderer.invoke(IPC.tabsActivate, id),
  navigateTab: (id, url) => ipcRenderer.invoke(IPC.tabsNavigate, id, url),
  goBack: (id) => ipcRenderer.invoke(IPC.tabsBack, id),
  goForward: (id) => ipcRenderer.invoke(IPC.tabsForward, id),
  reload: (id) => ipcRenderer.invoke(IPC.tabsReload, id),
  openNewTab: (id) => ipcRenderer.invoke(IPC.tabsOpenNewTab, id),
  renameBrowser: (id, name) => ipcRenderer.invoke(IPC.tabsRenameBrowser, id, name),
  activatePage: (id, pageId) => ipcRenderer.invoke(IPC.tabsActivatePage, id, pageId),
  closePage: (id, pageId) => ipcRenderer.invoke(IPC.tabsClosePage, id, pageId),
  runPageShortcut: (id, action) => ipcRenderer.invoke(IPC.tabsPageShortcut, id, action),
  findInPage: (id, text, forward) => ipcRenderer.invoke(IPC.findStart, id, text, forward),
  stopFind: (focusPage) => ipcRenderer.invoke(IPC.findStop, focusPage),
  onFindResult: (listener) => {
    const wrapped = (_event: unknown, result: FindResult | null): void => listener(result)
    ipcRenderer.on(IPC_EVENTS.findResult, wrapped)
    return () => {
      ipcRenderer.removeListener(IPC_EVENTS.findResult, wrapped)
    }
  },
  zoomTab: (id, action) => ipcRenderer.invoke(IPC.tabsZoom, id, action),
  setTabArea: (rect) => ipcRenderer.invoke(IPC.tabsSetArea, rect),
  getAiActivity: () => ipcRenderer.invoke(IPC.aiState),
  onAiActivity: (listener) => {
    const wrapped = (_event: unknown, snapshot: AiActivitySnapshot): void => listener(snapshot)
    ipcRenderer.on(IPC_EVENTS.aiChanged, wrapped)
    return () => {
      ipcRenderer.removeListener(IPC_EVENTS.aiChanged, wrapped)
    }
  },
  stopAi: (ids) => ipcRenderer.invoke(IPC.aiStop, ids),
  resumeAi: (ids) => ipcRenderer.invoke(IPC.aiResume, ids),
  goToAiTab: (id) => ipcRenderer.invoke(IPC.aiGoTo, id),
  onGoToAiTab: (listener) => {
    const wrapped = (_event: unknown, id: number): void => listener(id)
    ipcRenderer.on(IPC_EVENTS.aiGoTo, wrapped)
    return () => {
      ipcRenderer.removeListener(IPC_EVENTS.aiGoTo, wrapped)
    }
  },
  setAiOverlaySize: (part, size) => ipcRenderer.invoke(IPC.aiOverlaySize, part, size),
  moveAiPanel: (dx, dy) => ipcRenderer.invoke(IPC.aiMovePanel, dx, dy),
  raiseAiPanel: (raised) => ipcRenderer.invoke(IPC.aiRaisePanel, raised),
  getTabLifecycle: () => ipcRenderer.invoke(IPC.tabsLifecycleGet),
  setTabLifecycle: (settings) => ipcRenderer.invoke(IPC.tabsLifecycleSet, settings),
  onTabsChanged: (listener) => {
    // Không đưa event của Electron cho giao diện, chỉ đưa dữ liệu.
    const wrapped = (_event: unknown, snapshot: TabsSnapshot): void => listener(snapshot)
    ipcRenderer.on(IPC_EVENTS.tabsChanged, wrapped)
    return () => {
      ipcRenderer.removeListener(IPC_EVENTS.tabsChanged, wrapped)
    }
  },
  onShortcut: (listener) => {
    const wrapped = (_event: unknown, name: AppShortcut): void => listener(name)
    ipcRenderer.on(IPC_EVENTS.shortcut, wrapped)
    return () => {
      ipcRenderer.removeListener(IPC_EVENTS.shortcut, wrapped)
    }
  },
  getMetrics: () => ipcRenderer.invoke(IPC.metricsLatest),
  onMetrics: (listener) => {
    const wrapped = (_event: unknown, sample: MetricsSample): void => listener(sample)
    ipcRenderer.on(IPC_EVENTS.metricsSample, wrapped)
    return () => {
      ipcRenderer.removeListener(IPC_EVENTS.metricsSample, wrapped)
    }
  },
  exportMetricsCsv: () => ipcRenderer.invoke(IPC.metricsExportCsv),
  openTestTabs: (n) => ipcRenderer.invoke(IPC.tabsOpenTest, n),
  getUpdateState: () => ipcRenderer.invoke(IPC.updatesState),
  onUpdateState: (listener) => {
    const wrapped = (_event: unknown, state: UpdateState): void => listener(state)
    ipcRenderer.on(IPC_EVENTS.updatesChanged, wrapped)
    return () => {
      ipcRenderer.removeListener(IPC_EVENTS.updatesChanged, wrapped)
    }
  },
  downloadUpdate: () => ipcRenderer.invoke(IPC.updatesDownload),
  installUpdate: () => ipcRenderer.invoke(IPC.updatesInstall),
  checkForUpdates: () => ipcRenderer.invoke(IPC.updatesCheck),
  getAppVersion: () => ipcRenderer.invoke(IPC.appVersion),
  setUiLanguage: (lang) => ipcRenderer.invoke(IPC.appSetLanguage, lang),
  getTheme: () => ipcRenderer.invoke(IPC.themeGet),
  setTheme: (choice) => ipcRenderer.invoke(IPC.themeSet, choice),
  onThemeChanged: (listener) => {
    const wrapped = (_event: unknown, state: ThemeState): void => listener(state)
    ipcRenderer.on(IPC_EVENTS.themeChanged, wrapped)
    return () => {
      ipcRenderer.removeListener(IPC_EVENTS.themeChanged, wrapped)
    }
  },
  getWhatsNew: () => ipcRenderer.invoke(IPC.whatsNewGet),
  dismissWhatsNew: () => ipcRenderer.invoke(IPC.whatsNewDismiss),
  getVaultStatus: () => ipcRenderer.invoke(IPC.vaultStatus),
  onVaultStatus: (listener) => {
    const wrapped = (_event: unknown, status: VaultStatus): void => listener(status)
    ipcRenderer.on(IPC_EVENTS.vaultChanged, wrapped)
    return () => {
      ipcRenderer.removeListener(IPC_EVENTS.vaultChanged, wrapped)
    }
  },
  setupVault: (pin) => ipcRenderer.invoke(IPC.vaultSetup, pin),
  unlockVault: (pin) => ipcRenderer.invoke(IPC.vaultUnlock, pin),
  lockVault: () => ipcRenderer.invoke(IPC.vaultLock),
  changePin: (oldPin, newPin) => ipcRenderer.invoke(IPC.vaultChangePin, oldPin, newPin),
  setAutoLockMinutes: (minutes) => ipcRenderer.invoke(IPC.vaultSetAutoLock, minutes),
  disablePin: (pin) => ipcRenderer.invoke(IPC.vaultDisablePin, pin),
  enablePin: (pin) => ipcRenderer.invoke(IPC.vaultEnablePin, pin),
  resetVault: () => ipcRenderer.invoke(IPC.vaultReset),
  unlockWithUsernames: (usernames) => ipcRenderer.invoke(IPC.vaultUnlockUsernames, usernames),
  getLockSnapshot: () => ipcRenderer.invoke(IPC.vaultLockSnapshot),
  setUsernameUnlock: (enabled) => ipcRenderer.invoke(IPC.vaultSetUsernameUnlock, enabled),
  setAccountSecrets: (id, patch) => ipcRenderer.invoke(IPC.accountsSetSecrets, id, patch),
  revealAccountPassword: (id) => ipcRenderer.invoke(IPC.accountsRevealPassword, id),
  copyAccountField: (id, field) => ipcRenderer.invoke(IPC.accountsCopy, id, field),
  getTotpCode: (id) => ipcRenderer.invoke(IPC.accountsTotp, id),
  listDownloads: () => ipcRenderer.invoke(IPC.downloadsList),
  onDownloads: (listener) => {
    const wrapped = (_event: unknown, list: DownloadEntry[]): void => listener(list)
    ipcRenderer.on(IPC_EVENTS.downloadsChanged, wrapped)
    return () => {
      ipcRenderer.removeListener(IPC_EVENTS.downloadsChanged, wrapped)
    }
  },
  pauseDownload: (id) => ipcRenderer.invoke(IPC.downloadsPause, id),
  resumeDownload: (id) => ipcRenderer.invoke(IPC.downloadsResume, id),
  cancelDownload: (id) => ipcRenderer.invoke(IPC.downloadsCancel, id),
  openDownload: (id, confirmed) => ipcRenderer.invoke(IPC.downloadsOpen, id, confirmed ?? false),
  showDownloadInFolder: (id) => ipcRenderer.invoke(IPC.downloadsShowInFolder, id),
  removeDownload: (id) => ipcRenderer.invoke(IPC.downloadsRemove, id),
  clearDownloads: () => ipcRenderer.invoke(IPC.downloadsClear),
  listProxies: () => ipcRenderer.invoke(IPC.proxiesList),
  createProxy: (input) => ipcRenderer.invoke(IPC.proxiesCreate, input),
  updateProxy: (id, input) => ipcRenderer.invoke(IPC.proxiesUpdate, id, input),
  revealProxyPassword: (id) => ipcRenderer.invoke(IPC.proxiesRevealPassword, id),
  removeProxies: (ids) => ipcRenderer.invoke(IPC.proxiesRemove, ids),
  checkProxies: (ids) => ipcRenderer.invoke(IPC.proxiesCheck, ids),
  testProxy: (input, id) => ipcRenderer.invoke(IPC.proxiesTest, input, id),
  previewProxyImport: (text) => ipcRenderer.invoke(IPC.proxiesImportText, text),
  previewProxyImportFile: () => ipcRenderer.invoke(IPC.proxiesImportFile),
  commitProxyImport: (token, decisions) =>
    ipcRenderer.invoke(IPC.proxiesImportCommit, token, decisions),
  exportProxiesFile: (pin) => ipcRenderer.invoke(IPC.proxiesExportFile, pin),
  onProxiesChanged: (listener) => {
    const wrapped = (): void => listener()
    ipcRenderer.on(IPC_EVENTS.proxiesChanged, wrapped)
    return () => {
      ipcRenderer.removeListener(IPC_EVENTS.proxiesChanged, wrapped)
    }
  },
}

contextBridge.exposeInMainWorld('api', api)
