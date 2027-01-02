import { vi } from 'vitest'
import { API_CALLS, API_EVENTS } from '../../shared/ipc-api'
import type { AppApi } from '../../shared/ipc-contract'
import { DEFAULT_ACCOUNT_COLUMNS } from '../../shared/account-columns'
import { resolveTheme, type ThemeChoice } from '../../shared/theme'
import type { AccountColumnKey, TabLifecycleSettings, VaultStatus } from '../../shared/types'

/** VaultStatus mẫu cho test (mặc định: đã mở khóa). */
export function vaultStatus(patch: Partial<VaultStatus> = {}): VaultStatus {
  return {
    state: 'unlocked',
    retryAfterMs: 0,
    autoLockMinutes: 15,
    usernameUnlock: true,
    usernameUnlockAvailable: false,
    pinEnabled: true,
    canDisablePin: true,
    ...patch,
  }
}

const noVideoCookies = { site: 'youtube.com', saved: null, accounts: [] }

const mocks = (names: object, make: () => unknown): Record<string, unknown> =>
  Object.fromEntries(Object.keys(names).map((name) => [name, make()]))

/**
 * `window.api` giả cho test: mọi hàm là vi.fn. Hàm mới tự có mặc định (gọi thì trả `undefined`, nghe thì trả
 * hàm hủy); chỉ thêm vào dưới đây khi giao diện cần dữ liệu khác `undefined`.
 */
export function createMockApi(overrides: Partial<AppApi> = {}): AppApi {
  const defaults: Partial<AppApi> = {
    listAccountTypes: vi.fn().mockResolvedValue([]),
    listAccounts: vi.fn().mockResolvedValue([]),
    searchAccounts: vi.fn().mockResolvedValue([]),
    suggestNickname: vi.fn().mockResolvedValue('Cáo'),
    revealAccountPassword: vi.fn().mockResolvedValue(null),
    revealProxyPassword: vi.fn().mockResolvedValue(null),
    pickCookieFile: vi.fn().mockResolvedValue(null),
    saveCookieRecordsFile: vi.fn().mockResolvedValue(null),
    removeAccounts: vi.fn().mockResolvedValue(0),
    updateAccounts: vi.fn().mockResolvedValue(0),
    getCookieCounts: vi.fn().mockResolvedValue({}),
    copyCookies: vi.fn().mockResolvedValue(0),
    saveAccountCookiesFile: vi.fn().mockResolvedValue(null),
    listCookies: vi.fn().mockResolvedValue([]),
    removeCookies: vi.fn().mockResolvedValue(1),
    undoRemoveCookies: vi.fn().mockResolvedValue({ imported: 1, failed: 0 }),
    importCookiesText: vi.fn().mockResolvedValue({ imported: 0, failed: 0 }),
    importCookiesFile: vi.fn().mockResolvedValue(null),
    exportCookiesText: vi.fn().mockResolvedValue(0),
    exportCookiesFile: vi.fn().mockResolvedValue(null),
    previewAccountImportText: vi.fn().mockResolvedValue({ sessionId: 's', rows: [] }),
    previewAccountImportFile: vi.fn().mockResolvedValue(null),
    getAccountImportCookies: vi.fn().mockResolvedValue([]),
    saveAccountImportCookie: vi.fn().mockResolvedValue({ cookies: [], rows: [] }),
    removeAccountImportCookies: vi.fn().mockResolvedValue({ cookies: [], rows: [] }),
    undoRemoveAccountImportCookies: vi.fn().mockResolvedValue({ cookies: [], rows: [] }),
    importAccountImportCookiesText: vi
      .fn()
      .mockResolvedValue({ cookies: [], rows: [], imported: 0 }),
    importAccountImportCookiesFile: vi.fn().mockResolvedValue(null),
    exportAccountImportCookiesText: vi.fn().mockResolvedValue(0),
    exportAccountImportCookiesFile: vi.fn().mockResolvedValue(null),
    importAccountRow: vi.fn().mockResolvedValue({ ok: false, reason: 'failed' }),
    copyAccountImportErrors: vi.fn().mockResolvedValue(0),
    saveAccountImportSample: vi.fn().mockResolvedValue(false),
    getActivity: vi.fn().mockResolvedValue({ items: [], unseen: 0 }),
    getAlerts: vi.fn(() => Promise.resolve({ items: [], unseen: 0 })),
    getAlertToasts: vi.fn(() => Promise.resolve(true)),
    getAppBehavior: vi.fn(() =>
      Promise.resolve({
        closeToTray: true,
        startWithWindows: false,
        startupMode: 'continue' as const,
        startupAccounts: [],
      }),
    ),
    setAppBehavior: vi.fn(() =>
      Promise.resolve({
        closeToTray: true,
        startWithWindows: false,
        startupMode: 'continue' as const,
        startupAccounts: [],
      }),
    ),
    setAlertToasts: vi.fn((enabled: boolean) => Promise.resolve(enabled)),
    listMuseUsage: vi.fn().mockResolvedValue([]),
    getAccountColumns: vi.fn().mockResolvedValue([...DEFAULT_ACCOUNT_COLUMNS]),
    setAccountColumns: vi.fn((keys: AccountColumnKey[]) => Promise.resolve(keys)),
    listTrash: vi.fn().mockResolvedValue({ types: [], accounts: [] }),
    restoreAccounts: vi.fn().mockResolvedValue(0),
    purgeAccounts: vi.fn().mockResolvedValue(0),
    purgeAccountType: vi.fn().mockResolvedValue(0),
    emptyTrash: vi.fn().mockResolvedValue(0),
    listTabs: vi.fn().mockResolvedValue({ tabs: [], activeId: null, pageOrder: [] }),
    suggestAddress: vi.fn().mockResolvedValue({ history: [], search: [] }),
    openBlankBrowser: vi.fn().mockResolvedValue(-1),
    checkSaveAccount: vi.fn().mockResolvedValue({ signIn: 'in', existing: null, move: 'no' }),
    saveAccountFromPage: vi.fn().mockResolvedValue({ accountId: 17, moved: false }),
    runPageShortcut: vi.fn().mockResolvedValue(true),
    getAiActivity: vi.fn().mockResolvedValue({ tabs: [], shownId: null }),
    getTabLifecycle: vi.fn().mockResolvedValue({
      sleepAfterMinutes: 20,
      closeAfterMinutes: 60,
      ramCapPercent: 50,
      rotationMinutes: 5,
    }),
    setTabLifecycle: vi.fn((s: TabLifecycleSettings) => Promise.resolve(s)),
    getMetrics: vi.fn().mockResolvedValue(null),
    exportMetricsCsv: vi.fn().mockResolvedValue(null),
    openTestTabs: vi.fn().mockResolvedValue(0),
    pickAccountTypeIcon: vi.fn().mockResolvedValue(null),
    getMcpStatus: vi.fn().mockResolvedValue({
      enabled: false,
      running: false,
      port: 47821,
      url: 'http://127.0.0.1:47821/mcp',
      token: 'test-token',
      bridge: { command: 'C:\\Tabby\\Tabby.exe', args: ['--mcp-stdio'] },
      error: null,
    }),
    listMcpAudit: vi.fn().mockResolvedValue([]),
    getUpdateState: vi.fn().mockResolvedValue({ status: 'idle' }),
    checkForUpdates: vi.fn().mockResolvedValue({ status: 'idle' }),
    getAppVersion: vi.fn().mockResolvedValue('0.15.0'),
    getTheme: vi.fn().mockResolvedValue({ choice: 'modern', theme: 'modern' }),
    setTheme: vi.fn((choice: ThemeChoice) =>
      Promise.resolve({ choice, theme: resolveTheme(choice, false) }),
    ),
    getWhatsNew: vi.fn().mockResolvedValue(null),
    getLockSnapshot: vi.fn().mockResolvedValue(null),
    getVaultStatus: vi.fn().mockResolvedValue(vaultStatus()),
    lockVault: vi.fn().mockResolvedValue(vaultStatus({ state: 'pin' })),
    changePin: vi.fn().mockResolvedValue(true),
    disablePin: vi.fn().mockResolvedValue({ ok: true, status: vaultStatus({ pinEnabled: false }) }),
    enablePin: vi.fn().mockResolvedValue(vaultStatus()),
    resetVault: vi.fn().mockResolvedValue(vaultStatus()),
    getTotpCode: vi.fn().mockResolvedValue({ code: '123456', secondsLeft: 20 }),
    listDownloads: vi.fn().mockResolvedValue([]),
    clearDownloads: vi.fn().mockResolvedValue(0),
    getVideoState: vi.fn().mockResolvedValue({ kit: { status: 'ready' }, jobs: [] }),
    getVideoThumbnail: vi.fn().mockResolvedValue(null),
    getPlaylistThumbnail: vi.fn().mockResolvedValue(null),
    pasteVideoLink: vi.fn().mockResolvedValue(null),
    startVideo: vi.fn().mockResolvedValue([1]),
    getVideoSites: vi.fn().mockResolvedValue([]),
    getVideoCookies: vi.fn().mockResolvedValue(noVideoCookies),
    saveVideoCookies: vi.fn().mockResolvedValue({ ok: false, reason: 'invalid' }),
    saveVideoCookiesFile: vi.fn().mockResolvedValue(null),
    saveVideoCookiesFromAccount: vi.fn().mockResolvedValue({ ok: false, reason: 'noneForSite' }),
    setVideoCookiesAi: vi.fn().mockResolvedValue(noVideoCookies),
    removeVideoCookies: vi.fn().mockResolvedValue(noVideoCookies),
    listProxies: vi.fn().mockResolvedValue([]),
    removeProxies: vi.fn().mockResolvedValue(0),
    checkProxies: vi.fn().mockResolvedValue([]),
    previewProxyImportFile: vi.fn().mockResolvedValue(null),
    exportProxiesFile: vi.fn().mockResolvedValue({ status: 'canceled' }),
    exportAccountsFile: vi.fn().mockResolvedValue({ status: 'canceled' }),
  }
  return {
    ...mocks(API_CALLS, () => vi.fn().mockResolvedValue(undefined)),
    ...mocks(API_EVENTS, () => vi.fn(() => () => undefined)),
    ...defaults,
    ...overrides,
  } as AppApi
}
