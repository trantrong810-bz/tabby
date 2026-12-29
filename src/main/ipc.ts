// Đăng ký kênh IPC. Kiểm tra người gửi + dữ liệu vào ở đây. CHỈ CLAUDE sửa file này.
import type { IpcMain, IpcMainInvokeEvent } from 'electron'
import {
  IPC,
  IPC_WHEN_LOCKED,
  LockedError,
  MAX_FIND_TEXT,
  PAGE_SHORTCUTS,
  type Repository,
} from '../shared/ipc-contract'
import {
  validateActivityIds,
  validateAlertKind,
  validateActivityQuery,
  validateBrowserIds,
  validateOffset,
  validateOverlayPart,
  validateOverlaySize,
  validateAccountPatch,
  validateAccountTypePatch,
  validateBrowserId,
  validateBrowserName,
  validateId,
  validateNewAccount,
  validateNewAccountType,
  validateTypeIcon,
  validateIconBg,
  validateOptionalTypeId,
  resolveAddressInput,
  validateAddressText,
  validateQuery,
  validateRect,
  validateSaveAnswers,
  validateSaveTarget,
  validateAuditLimit,
  validateAiNotes,
  validateBoolean,
  validatePort,
  validateTestTabCount,
  validatePinAttempt,
  validateAutoLockMinutes,
  validateSecretsPatch,
  validateCopyField,
  validatePin,
  validateIdList,
  validateMusePart,
  validateUsernameAttempt,
  validateAccountLifecyclePatch,
  validateTabLifecycleSettings,
  validateAppBehaviorPatch,
  validateBulkAccountPatch,
  validateAccountColumns,
  ValidationError,
} from '../shared/validation'
import type {
  Account,
  AccountColumnKey,
  AccountSecretsPatch,
  AddressSuggestions,
  AiActivitySnapshot,
  AiOverlayPart,
  AppBehavior,
  AppBehaviorPatch,
  CookieExportFormat,
  CookieImportResult,
  CookieKey,
  CookieRecord,
  SaveAnswers,
  SaveCheck,
  SaveResult,
  SaveTarget,
  TabLifecycleSettings,
} from '../shared/types'
import type { ActivityPage, ActivityQuery } from '../shared/activity'
import type { AlertKind, AlertsPage } from '../shared/alerts'
import type { Security } from './security'
import {
  parseCookieImport,
  validateCookieExportFormat,
  validateCookieIds,
  validateCookieKeys,
  validateCookieKey,
  validateCookieRecord,
  validateCookieRecords,
} from '../shared/cookies'
import type { TabManager } from './tabs'
import type { AccountExportResult, ProxyExportResult } from '../shared/ipc-contract'
import { validateExportIds } from '../shared/account-export'
import type {
  ProxyCheckResult,
  ProxyImportDecisions,
  ProxyImportPreview,
  ProxyImportResult,
  ProxyInput,
  MusePart,
  MuseUsage,
  ProxyServer,
} from '../shared/types'
import { validateImportDecisions, validateImportToken, validateProxyInput } from '../shared/proxies'
import type { DownloadManager } from './downloads'
import type {
  AccountImportCookie,
  AccountImportCookieEdit,
  AccountImportPreview,
  AccountImportRowResult,
} from '../shared/types'
import {
  MAX_IMPORT_ROWS,
  validateImportReasons,
  validateImportSessionId,
} from '../shared/account-import'
import { isThemeChoice, THEME_CHOICES } from '../shared/theme'
import type { ThemeController } from './theme'
import { isZoomAction } from './zoom'

/** Phần TabManager mà IPC dùng. */
export type TabController = Pick<
  TabManager,
  | 'switchAccount'
  | 'openIn'
  | 'show'
  | 'snapshot'
  | 'open'
  | 'ensureRunning'
  | 'openPage'
  | 'close'
  | 'closeMany'
  | 'activate'
  | 'navigate'
  | 'goBack'
  | 'goForward'
  | 'reload'
  | 'openNewTab'
  | 'renameBrowser'
  | 'showPage'
  | 'closeInStrip'
  | 'runPageShortcut'
  | 'zoom'
  | 'setArea'
  | 'has'
>

/** Trình duyệt "Trống" (main/blank-browsers.ts). */
export interface BlankController {
  open(typeId: number): number
  /** Lưu trang của trình duyệt bất kỳ thành tài khoản (main/save-account.ts). */
  check(browserId: number, pageId: number, target: SaveTarget): Promise<SaveCheck>
  save(
    browserId: number,
    pageId: number,
    target: SaveTarget,
    answers: SaveAnswers,
  ): Promise<SaveResult>
  /** Ném NotFoundError nếu không có trình duyệt hoặc proxy đó. */
  setProxy(browserId: number, proxyId: number | null): Promise<void>
}

/** Tìm chữ trong trang và con trỏ bàn phím (main/index.ts, main/page-find.ts). */
export interface PageKeysController {
  find(browserId: number, text: string, forward: boolean): void
  stopFind(): void
  /** Đưa con trỏ về trang đang xem. */
  focusPage(): void
  /** Giữ con trỏ ở khung app lúc tab vừa mở của trình duyệt này đang tải. */
  focusAddress(browserId: number): void
}

/** Dấu hiệu AI và nút Dừng AI (main/mcp/activity.ts, main/ai-overlay.ts). */
export interface AiController {
  state(): AiActivitySnapshot
  /** null = mọi tab. */
  stop(browserIds: number[] | null): void
  resume(browserIds: number[] | null): void
  goTo(browserId: number): void
  setSize(part: AiOverlayPart, size: { width: number; height: number }): void
  movePanel(dx: number, dy: number): void
  raisePanel(raised: boolean): void
}

/** Theo dõi tài khoản Muse (main/muse-watcher.ts). */
export interface MuseController {
  list(): MuseUsage[]
  /** Đọc lại phần được chọn, chạy nền; bỏ qua id không phải tài khoản Muse. */
  request(accountIds: number[], parts: MusePart[]): void
}

/** Chuông thông báo (main/activity-log.ts, main/activity-recorder.ts). */
export interface ActivityController {
  list(query: ActivityQuery): ActivityPage
  markSeen(): void
  setRead(ids: number[] | null, read: boolean): void
  remove(id: number): void
  /** Mọi thứ đổi trong `fn` là do người dùng làm. */
  asUser<T>(fn: () => T): T
  /** Vừa lưu mật khẩu hoặc khóa 2FA. */
  secretsChanged(accountId: number, patch: AccountSecretsPatch): void
}

/** Cảnh báo "Cần xử lý" (main/alerts.ts). */
export interface AlertsController {
  page(): AlertsPage
  dismiss(kind: AlertKind, targetId: number): void
  /** Có hiện thông báo Windows không. */
  toasts(): boolean
  setToasts(enabled: boolean): boolean
}

/** Thu xuống khay, tự chạy cùng Windows (main/tray.ts). */
export interface AppBehaviorController {
  behavior(): AppBehavior
  set(patch: AppBehaviorPatch): AppBehavior
}

/** Đo RAM: lần đo mới nhất và xuất CSV (main tự mở hộp thoại lưu). */
export interface MetricsController {
  latest(): unknown
  exportCsv(): Promise<string | null>
}

/** Điều khiển MCP server (main/mcp/controller.ts). */
export interface McpSettingsController {
  status(): unknown
  setEnabled(enabled: boolean): Promise<unknown>
  setPort(port: number): Promise<unknown>
  regenerateToken(): unknown
  audit(limit: number): unknown
}

/** Cập nhật app và "Có gì mới" (main/updates.ts). */
export interface UpdatesController {
  state(): unknown
  download(): Promise<void>
  install(): void
  whatsNew(): unknown
  dismissWhatsNew(): void
  /** Kiểm tra bản mới ngay, trả trạng thái sau khi kiểm tra. */
  check(): Promise<unknown>
  /** Số phiên bản app đang chạy. */
  version(): string
  /** Ngôn ngữ giao diện, cho trang lỗi proxy. */
  setLanguage(lang: 'vi' | 'en'): void
}

/** Xóa dữ liệu trang web (cookie, cache…) của tài khoản bị xóa vĩnh viễn (main/partitions.ts). */
export interface PartitionCleaner {
  clear(uids: string[]): Promise<void>
}

/** Cài đặt ngủ/đóng tab (main/lifecycle.ts). */
export interface LifecycleController {
  get(): TabLifecycleSettings
  set(settings: TabLifecycleSettings): TabLifecycleSettings
  /** Tài khoản vừa đổi ghim/thời gian: ghim thì mở tab ở nền ngay. */
  accountChanged(account: Account): void
}

/** Danh sách tải (main/downloads.ts). */
export type DownloadsController = Pick<
  DownloadManager,
  'list' | 'pause' | 'resume' | 'cancel' | 'open' | 'showInFolder' | 'remove' | 'clearFinished'
>

/** Icon loại tài khoản (main/type-icons.ts). */
export interface TypeIconsController {
  /** Mở hộp chọn file ảnh; trả PNG 64×64 data URL, null nếu người dùng hủy. Ném ValidationError nếu file không dùng được. */
  pickFile(): Promise<string | null>
  /** Lấy lại favicon tự động của loại (chạy nền, không chờ). */
  refresh(typeId: number): void
}

/** Cột của bảng quản lý tài khoản, lưu theo loại (main/account-columns.ts). */
export interface AccountColumnsController {
  get(): AccountColumnKey[]
  set(keys: AccountColumnKey[]): AccountColumnKey[]
}

/** Cookie của tài khoản cho màn Quản lý tài khoản (main/cookies.ts). */
/** Ô địa chỉ kiểu Chrome (gợi ý, dán và đi tới). */
export interface AddressController {
  suggest(accountId: number, text: string): Promise<AddressSuggestions>
  /** Chữ trong clipboard (main đọc; giao diện không nhận về). */
  clipboardText(): Promise<string>
}

export interface CookiesController {
  counts(typeId: number): Promise<Record<number, number>>
  /** Ném NotFoundError nếu tài khoản không có hoặc đã xóa. Trả số cookie đã chép. */
  copy(accountId: number, format: CookieExportFormat): Promise<number>
  /** Như `copy`, lưu ra file; null nếu hủy. */
  copyToFile(accountId: number, format: CookieExportFormat): Promise<number | null>
  /** Hộp Cookie trên tab. Mọi hàm ném NotFoundError nếu tài khoản không có hoặc đã xóa. */
  list(accountId: number): Promise<CookieRecord[]>
  save(accountId: number, cookie: CookieRecord, original: CookieKey | null): Promise<void>
  remove(accountId: number, keys: CookieKey[]): Promise<number>
  undoRemove(accountId: number): Promise<CookieImportResult>
  importRecords(accountId: number, records: CookieRecord[]): Promise<CookieImportResult>
  /** Hộp chọn file (≤ 2 MB), rồi nhập; null nếu hủy. */
  importFile(accountId: number): Promise<CookieImportResult | null>
  exportText(accountId: number, keys: CookieKey[], format: CookieExportFormat): Promise<number>
  exportFile(
    accountId: number,
    keys: CookieKey[],
    format: CookieExportFormat,
  ): Promise<number | null>
  /** Cookie nháp của tài khoản sắp tạo: đọc file, lưu file; null nếu hủy. */
  pickFile(): Promise<CookieRecord[] | null>
  saveRecords(records: CookieRecord[], format: CookieExportFormat): Promise<number | null>
}

/** Số thứ tự dòng của phiên nhập: 1–5000. */
function validateImportIndex(v: unknown): number {
  const index = validateId(v, 'index')
  if (index > MAX_IMPORT_ROWS) throw new ValidationError('index', 'is out of range')
  return index
}

/** Nhập tài khoản từ CSV (main/account-import.ts). */
export interface AccountImportController {
  previewText(text: string): Promise<AccountImportPreview>
  previewFile(): Promise<AccountImportPreview | null>
  cookies(sessionId: string, index: number): AccountImportCookie[]
  saveCookie(
    sessionId: string,
    index: number,
    cookie: CookieRecord,
    id: number | null,
  ): AccountImportCookieEdit
  removeCookies(sessionId: string, index: number, ids: number[]): AccountImportCookieEdit
  undoRemoveCookies(sessionId: string, index: number): AccountImportCookieEdit
  addCookies(
    sessionId: string,
    index: number,
    records: CookieRecord[],
  ): AccountImportCookieEdit & { imported: number }
  /** Hộp chọn file (≤ 2 MB); null nếu hủy. */
  addCookiesFile(
    sessionId: string,
    index: number,
  ): Promise<(AccountImportCookieEdit & { imported: number }) | null>
  exportCookiesText(
    sessionId: string,
    index: number,
    ids: number[],
    format: CookieExportFormat,
  ): Promise<number>
  exportCookiesFile(
    sessionId: string,
    index: number,
    ids: number[],
    format: CookieExportFormat,
  ): Promise<number | null>
  importRow(sessionId: string, index: number): Promise<AccountImportRowResult>
  copyErrors(sessionId: string, reasons: Record<number, string>): Promise<number>
  saveSample(): Promise<boolean>
  discard(sessionId: string): void
}

/** Xuất tài khoản ra CSV (main/account-export.ts). */
export interface AccountExportController {
  exportFile(ids: number[], pin: string | null): Promise<AccountExportResult>
}

/** Proxy riêng từng tài khoản (main/proxy-service.ts). */
export interface ProxiesController {
  list(): ProxyServer[]
  create(input: ProxyInput): ProxyServer
  update(id: number, input: ProxyInput): Promise<ProxyServer>
  /** null nếu chưa lưu mật khẩu. Ném NotFoundError nếu không có proxy. */
  revealPassword(id: number): string | null
  remove(ids: number[]): Promise<number>
  check(ids: number[]): Promise<ProxyServer[]>
  test(input: ProxyInput, id: number | null): Promise<ProxyCheckResult>
  previewText(text: string): ProxyImportPreview
  previewFile(): Promise<ProxyImportPreview | null>
  commit(token: string, decisions: ProxyImportDecisions): ProxyImportResult
  exportFile(pin: string | null): Promise<ProxyExportResult>
  /** Tài khoản vừa đổi proxy: áp lại cho tab đang mở. */
  accountsChanged(accountIds: number[]): Promise<void>
}

/** Phần Security (main/security.ts) mà IPC dùng. */
export type SecurityController = Pick<
  Security,
  | 'status'
  | 'isUnlocked'
  | 'setup'
  | 'unlock'
  | 'lock'
  | 'changePin'
  | 'setAutoLockMinutes'
  | 'unlockWithUsernames'
  | 'lockSnapshot'
  | 'setUsernameUnlock'
  | 'disablePin'
  | 'enablePin'
  | 'resetVault'
  | 'setSecrets'
  | 'revealPassword'
  | 'copy'
  | 'totp'
>

export class UntrustedSenderError extends Error {
  override name = 'UntrustedSenderError'
}

/**
 * Chỉ trang giao diện của app được gọi IPC; trang web trong tab tài khoản (đợt 3) không có preload,
 * nhưng vẫn kiểm tra người gửi để chặn nếu sau này có lỗi cấu hình.
 */
export function registerIpc(
  ipcMain: Pick<IpcMain, 'handle'>,
  repo: Repository,
  isTrustedUrl: (url: string) => boolean,
  tabs: TabController,
  metrics: MetricsController,
  mcp: McpSettingsController,
  updates: UpdatesController,
  security: SecurityController,
  partitions: PartitionCleaner,
  lifecycle: LifecycleController,
  downloads: DownloadsController,
  typeIcons: TypeIconsController,
  columns: AccountColumnsController,
  cookies: CookiesController,
  address: AddressController,
  proxies: ProxiesController,
  accountImport: AccountImportController,
  accountExport: AccountExportController,
  blanks: BlankController,
  ai: AiController,
  muse: MuseController,
  theme: Pick<ThemeController, 'state' | 'set'>,
  pageKeys: PageKeysController,
  activity: ActivityController,
  alerts: AlertsController,
  background: AppBehaviorController,
): void {
  const handle = (channel: string, fn: (...args: unknown[]) => unknown): void => {
    ipcMain.handle(channel, (event: IpcMainInvokeEvent, ...args: unknown[]) => {
      const url = event.senderFrame?.url
      if (!url || !isTrustedUrl(url))
        throw new UntrustedSenderError(`untrusted sender for ${channel}`)
      // Khóa: chỉ các kênh mở khóa/cập nhật chạy được (giao diện đang hiện màn khóa).
      if (!IPC_WHEN_LOCKED.has(channel) && !security.isUnlocked()) throw new LockedError()
      return activity.asUser(() => fn(...args))
    })
  }

  handle(IPC.accountTypesList, () => repo.listAccountTypes())
  handle(IPC.accountTypesCreate, (input) => {
    const created = repo.createAccountType(validateNewAccountType(input))
    typeIcons.refresh(created.id)
    return created
  })
  handle(IPC.accountTypesUpdate, (id, patch) => {
    const checked = validateAccountTypePatch(patch)
    const updated = repo.updateAccountType(validateId(id), checked)
    if (checked.homeUrl !== undefined) typeIcons.refresh(updated.id)
    return updated
  })
  handle(IPC.accountTypesSetIcon, (id, icon) =>
    repo.setAccountTypeIcon(validateId(id), validateTypeIcon(icon)),
  )
  handle(IPC.accountTypesSetIconBg, (id, color) =>
    repo.setAccountTypeIconBg(validateId(id), validateIconBg(color)),
  )
  handle(IPC.accountTypesPickIcon, async (id) => {
    const typeId = validateId(id)
    const icon = await typeIcons.pickFile()
    return icon === null ? null : repo.setAccountTypeIcon(typeId, validateTypeIcon(icon))
  })
  handle(IPC.accountTypesRemove, (id) => {
    const typeId = validateId(id)
    const accountIds = repo.listAccounts(typeId).map((a) => a.id)
    const blankIds = tabs
      .snapshot()
      .tabs.filter((tab) => tab.blank?.typeId === typeId)
      .map((tab) => tab.id)
    repo.removeAccountType(typeId)
    tabs.closeMany([...accountIds, ...blankIds])
  })
  handle(IPC.accountsList, (typeId) => repo.listAccounts(validateOptionalTypeId(typeId)))
  handle(IPC.accountsSearch, (query) => repo.searchAccounts(validateQuery(query)))
  handle(IPC.accountsSuggestNickname, () => repo.suggestNickname())
  handle(IPC.accountsCreate, (input) => repo.createAccount(validateNewAccount(input)))
  handle(IPC.accountsUpdate, (id, patch) =>
    repo.updateAccount(validateId(id), validateAccountPatch(patch)),
  )
  handle(IPC.accountsRemove, (id) => {
    const accountId = validateId(id)
    repo.removeAccount(accountId)
    tabs.close(accountId)
  })

  handle(IPC.accountsRemoveMany, (ids) => {
    const list = validateIdList(ids)
    const count = repo.removeAccounts(list)
    tabs.closeMany(list)
    return count
  })
  handle(IPC.accountsUpdateMany, (ids, patch) => {
    const list = validateIdList(ids)
    const checked = validateBulkAccountPatch(patch)
    const changed = repo.updateAccounts(list, checked)
    for (const account of changed) lifecycle.accountChanged(account)
    if (checked.proxyId !== undefined) void proxies.accountsChanged(changed.map((a) => a.id))
    return changed.length
  })
  handle(IPC.accountColumnsGet, () => columns.get())
  handle(IPC.accountColumnsSet, (keys) => columns.set(validateAccountColumns(keys)))
  handle(IPC.accountsCookieCounts, (typeId) => cookies.counts(validateId(typeId, 'typeId')))
  handle(IPC.activityList, (query) => activity.list(validateActivityQuery(query)))
  handle(IPC.activitySeen, () => activity.markSeen())
  handle(IPC.activitySetRead, (ids, read) =>
    activity.setRead(validateActivityIds(ids), validateBoolean(read)),
  )
  handle(IPC.activityRemove, (id) => activity.remove(validateId(id)))
  handle(IPC.alertsList, () => alerts.page())
  handle(IPC.alertsDismiss, (kind, id) => alerts.dismiss(validateAlertKind(kind), validateId(id)))
  handle(IPC.alertsToastGet, () => alerts.toasts())
  handle(IPC.alertsToastSet, (enabled) => alerts.setToasts(validateBoolean(enabled)))
  handle(IPC.appBehaviorGet, () => background.behavior())
  handle(IPC.appBehaviorSet, (patch) => background.set(validateAppBehaviorPatch(patch)))
  handle(IPC.museList, () => muse.list())
  handle(IPC.museRead, (ids, part) => muse.request(validateIdList(ids), [validateMusePart(part)]))
  handle(IPC.accountsCopyCookies, (id, format) =>
    cookies.copy(validateId(id), validateCookieExportFormat(format)),
  )
  handle(IPC.accountsSaveCookies, (id, format) =>
    cookies.copyToFile(validateId(id), validateCookieExportFormat(format)),
  )
  // Hộp Cookie mở được cả ở trình duyệt "Trống" (id âm).
  handle(IPC.cookiesList, (id) => cookies.list(validateBrowserId(id)))
  handle(IPC.cookiesSave, (id, cookie, original) =>
    cookies.save(
      validateBrowserId(id),
      validateCookieRecord(cookie),
      original === null || original === undefined ? null : validateCookieKey(original),
    ),
  )
  handle(IPC.cookiesRemove, (id, keys) =>
    cookies.remove(validateBrowserId(id), validateCookieKeys(keys)),
  )
  handle(IPC.cookiesUndoRemove, (id) => cookies.undoRemove(validateBrowserId(id)))
  handle(IPC.cookiesImportText, (id, text) =>
    cookies.importRecords(validateBrowserId(id), parseCookieImport(text)),
  )
  handle(IPC.cookiesImportFile, (id) => cookies.importFile(validateBrowserId(id)))
  handle(IPC.cookiesExportText, (id, keys, format) =>
    cookies.exportText(
      validateBrowserId(id),
      validateCookieKeys(keys),
      validateCookieExportFormat(format),
    ),
  )
  handle(IPC.cookiesExportFile, (id, keys, format) =>
    cookies.exportFile(
      validateBrowserId(id),
      validateCookieKeys(keys),
      validateCookieExportFormat(format),
    ),
  )
  handle(IPC.cookiesPickFile, () => cookies.pickFile())
  handle(IPC.cookiesSaveRecordsFile, (records, format) =>
    cookies.saveRecords(validateCookieRecords(records), validateCookieExportFormat(format)),
  )
  // Nhập tài khoản: chữ dán vào kiểm tra cỡ trong parser (≤ 20 MB); dòng là số thứ tự 1–5000.
  handle(IPC.accountImportPreviewText, (text) => {
    if (typeof text !== 'string') throw new ValidationError('text', 'must be a string')
    return accountImport.previewText(text)
  })
  handle(IPC.accountImportPreviewFile, () => accountImport.previewFile())
  handle(IPC.accountImportCookies, (sessionId, index) =>
    accountImport.cookies(validateImportSessionId(sessionId), validateImportIndex(index)),
  )
  // Hộp Cookie của một dòng chưa nhập: cookie kiểm tra như ở hộp Cookie của tài khoản.
  handle(IPC.accountImportCookieSave, (sessionId, index, cookie, id) =>
    accountImport.saveCookie(
      validateImportSessionId(sessionId),
      validateImportIndex(index),
      validateCookieRecord(cookie),
      id === null || id === undefined ? null : validateId(id),
    ),
  )
  handle(IPC.accountImportCookiesRemove, (sessionId, index, ids) =>
    accountImport.removeCookies(
      validateImportSessionId(sessionId),
      validateImportIndex(index),
      validateCookieIds(ids),
    ),
  )
  handle(IPC.accountImportCookiesUndoRemove, (sessionId, index) =>
    accountImport.undoRemoveCookies(validateImportSessionId(sessionId), validateImportIndex(index)),
  )
  handle(IPC.accountImportCookiesImportText, (sessionId, index, text) =>
    accountImport.addCookies(
      validateImportSessionId(sessionId),
      validateImportIndex(index),
      parseCookieImport(text),
    ),
  )
  handle(IPC.accountImportCookiesImportFile, (sessionId, index) =>
    accountImport.addCookiesFile(validateImportSessionId(sessionId), validateImportIndex(index)),
  )
  handle(IPC.accountImportCookiesExportText, (sessionId, index, ids, format) =>
    accountImport.exportCookiesText(
      validateImportSessionId(sessionId),
      validateImportIndex(index),
      validateCookieIds(ids),
      validateCookieExportFormat(format),
    ),
  )
  handle(IPC.accountImportCookiesExportFile, (sessionId, index, ids, format) =>
    accountImport.exportCookiesFile(
      validateImportSessionId(sessionId),
      validateImportIndex(index),
      validateCookieIds(ids),
      validateCookieExportFormat(format),
    ),
  )
  handle(IPC.accountImportRow, (sessionId, index) =>
    accountImport.importRow(validateImportSessionId(sessionId), validateImportIndex(index)),
  )
  handle(IPC.accountImportCopyErrors, (sessionId, reasons) =>
    accountImport.copyErrors(validateImportSessionId(sessionId), validateImportReasons(reasons)),
  )
  handle(IPC.accountImportSaveSample, () => accountImport.saveSample())
  handle(IPC.accountImportDiscard, (sessionId) =>
    accountImport.discard(validateImportSessionId(sessionId)),
  )
  handle(IPC.accountsExportFile, (ids, pin) =>
    accountExport.exportFile(validateExportIds(ids), pin === null ? null : validatePinAttempt(pin)),
  )
  handle(IPC.trashList, () => repo.listTrash())
  handle(IPC.accountsRestore, (ids) => repo.restoreAccounts(validateIdList(ids)))
  handle(IPC.accountTypesRestore, (id) => repo.restoreAccountType(validateId(id)))
  // Xóa vĩnh viễn: xóa dòng trong DB (kể cả mật khẩu/2FA đã mã hóa) rồi xóa dữ liệu trang web.
  const purged = async (uids: string[]): Promise<number> => {
    await partitions.clear(uids)
    return uids.length
  }
  handle(IPC.accountsPurge, (ids) => purged(repo.purgeAccounts(validateIdList(ids))))
  handle(IPC.accountTypesPurge, (id) => purged(repo.purgeAccountType(validateId(id))))
  handle(IPC.trashEmpty, () => purged(repo.emptyTrash()))
  handle(IPC.accountsReorder, (typeId, ids) =>
    repo.reorderAccounts(validateId(typeId, 'typeId'), validateIdList(ids)),
  )
  handle(IPC.accountTypesReorder, (ids) => repo.reorderAccountTypes(validateIdList(ids)))

  handle(IPC.tabsList, () => tabs.snapshot())
  handle(IPC.tabsOpen, (id) => tabs.show(validateId(id)))
  handle(IPC.tabsOpenBackground, (id) => tabs.ensureRunning(validateId(id)))
  handle(IPC.tabsSuggest, (id, text) =>
    address.suggest(validateBrowserId(id), validateAddressText(text)),
  )
  handle(IPC.tabsOpenPageInput, (id, text) => {
    tabs.openPage(validateBrowserId(id), resolveAddressInput(text))
  })
  handle(IPC.tabsPasteAndGo, async (id) => {
    const accountId = validateBrowserId(id)
    tabs.navigate(accountId, resolveAddressInput(await address.clipboardText()))
  })
  handle(IPC.tabsSwitchAccount, (fromId, toId) =>
    tabs.switchAccount(validateBrowserId(fromId, 'fromId'), validateId(toId, 'toId')),
  )
  handle(IPC.tabsOpenIn, (id, browserId) =>
    tabs.openIn(validateId(id), validateBrowserId(browserId, 'browserId')),
  )
  handle(IPC.tabsOpenBlank, (typeId) => blanks.open(validateId(typeId, 'typeId')))
  handle(IPC.tabsCheckSave, (browserId, pageId, target) =>
    blanks.check(
      validateBrowserId(browserId, 'browserId'),
      validateId(pageId, 'pageId'),
      validateSaveTarget(target),
    ),
  )
  handle(IPC.tabsSaveAccount, (browserId, pageId, target, answers) =>
    blanks
      .save(
        validateBrowserId(browserId, 'browserId'),
        validateId(pageId, 'pageId'),
        validateSaveTarget(target),
        validateSaveAnswers(answers),
      )
      .then((result) => {
        // Nút Lưu vừa mất: đưa con trỏ về trang đang xem.
        pageKeys.focusPage()
        return result
      }),
  )
  handle(IPC.tabsSetBlankProxy, (browserId, proxyId) =>
    blanks.setProxy(
      validateBrowserId(browserId, 'browserId'),
      proxyId === null ? null : validateId(proxyId, 'proxyId'),
    ),
  )
  handle(IPC.tabsClose, (id) => tabs.close(validateBrowserId(id)))
  handle(IPC.tabsActivate, (id) => tabs.activate(validateBrowserId(id)))
  // Ô địa chỉ: không phải địa chỉ thì tìm trên Google (MCP vẫn chỉ nhận địa chỉ, xem mcp/tools.ts).
  handle(IPC.tabsNavigate, (id, url) =>
    tabs.navigate(validateBrowserId(id), resolveAddressInput(url)),
  )
  handle(IPC.tabsBack, (id) => tabs.goBack(validateBrowserId(id)))
  handle(IPC.tabsForward, (id) => tabs.goForward(validateBrowserId(id)))
  handle(IPC.tabsReload, (id) => tabs.reload(validateBrowserId(id)))
  handle(IPC.tabsOpenNewTab, (id) => {
    tabs.openNewTab(validateBrowserId(id))
  })
  handle(IPC.tabsRenameBrowser, (id, name) =>
    tabs.renameBrowser(validateBrowserId(id), validateBrowserName(name)),
  )
  handle(IPC.tabsActivatePage, (id, pageId) =>
    tabs.showPage(validateBrowserId(id), validateId(pageId)),
  )
  handle(IPC.tabsClosePage, (id, pageId) => {
    if (!tabs.closeInStrip(validateBrowserId(id), validateId(pageId)))
      throw new Error('the home page of an account cannot be closed')
  })
  handle(IPC.tabsPageShortcut, (id, action) => {
    const shortcut = PAGE_SHORTCUTS.find((name) => name === action)
    if (!shortcut) throw new ValidationError('action', 'is not a page shortcut')
    const browserId = validateBrowserId(id)
    if (!tabs.runPageShortcut(browserId, shortcut)) return false
    // Tab mới là một "Trống" khác, không còn là `browserId`.
    if (shortcut === 'newPage') pageKeys.focusAddress(tabs.snapshot().activeId ?? browserId)
    else pageKeys.focusPage()
    return true
  })
  handle(IPC.findStart, (id, text, forward) => {
    if (typeof text !== 'string' || text.length > MAX_FIND_TEXT)
      throw new ValidationError('text', `must be text of at most ${MAX_FIND_TEXT} characters`)
    pageKeys.find(validateBrowserId(id), text, validateBoolean(forward))
  })
  handle(IPC.findStop, (focusPage) => {
    const focus = validateBoolean(focusPage)
    pageKeys.stopFind()
    if (focus) pageKeys.focusPage()
  })
  handle(IPC.tabsZoom, (id, action) => {
    if (!isZoomAction(action)) throw new ValidationError('action', 'must be in, out or reset')
    tabs.zoom(validateBrowserId(id), action)
  })
  handle(IPC.tabsSetArea, (rect) => tabs.setArea(validateRect(rect)))
  handle(IPC.aiState, () => ai.state())
  handle(IPC.aiStop, (ids) => ai.stop(validateBrowserIds(ids)))
  handle(IPC.aiResume, (ids) => ai.resume(validateBrowserIds(ids)))
  handle(IPC.aiGoTo, (id) => ai.goTo(validateBrowserId(id)))
  handle(IPC.aiOverlaySize, (part, size) =>
    ai.setSize(validateOverlayPart(part), validateOverlaySize(size)),
  )
  handle(IPC.aiMovePanel, (dx, dy) =>
    ai.movePanel(validateOffset(dx, 'dx'), validateOffset(dy, 'dy')),
  )
  handle(IPC.aiRaisePanel, (raised) => ai.raisePanel(validateBoolean(raised)))
  handle(IPC.tabsLifecycleGet, () => lifecycle.get())
  handle(IPC.tabsLifecycleSet, (settings) => lifecycle.set(validateTabLifecycleSettings(settings)))
  handle(IPC.accountsSetLifecycle, (id, patch) => {
    const account = repo.setAccountLifecycle(validateId(id), validateAccountLifecyclePatch(patch))
    lifecycle.accountChanged(account)
    return account
  })
  handle(IPC.downloadsList, () => downloads.list())
  handle(IPC.downloadsPause, (id) => downloads.pause(validateId(id)))
  handle(IPC.downloadsResume, (id) => downloads.resume(validateId(id)))
  handle(IPC.downloadsCancel, (id) => downloads.cancel(validateId(id)))
  handle(IPC.downloadsOpen, (id, confirmed) =>
    downloads.open(validateId(id), validateBoolean(confirmed, 'confirmed')),
  )
  handle(IPC.downloadsShowInFolder, (id) => downloads.showInFolder(validateId(id)))
  handle(IPC.downloadsRemove, (id) => downloads.remove(validateId(id)))
  handle(IPC.downloadsClear, () => downloads.clearFinished())
  handle(IPC.proxiesList, () => proxies.list())
  handle(IPC.proxiesCreate, (input) => proxies.create(validateProxyInput(input)))
  handle(IPC.proxiesUpdate, (id, input) =>
    proxies.update(validateId(id), validateProxyInput(input)),
  )
  handle(IPC.proxiesRevealPassword, (id) => proxies.revealPassword(validateId(id)))
  handle(IPC.proxiesRemove, (ids) => proxies.remove(validateIdList(ids)))
  handle(IPC.proxiesCheck, (ids) => proxies.check(validateIdList(ids)))
  handle(IPC.proxiesTest, (input, id) =>
    proxies.test(validateProxyInput(input), id === null ? null : validateId(id)),
  )
  handle(IPC.proxiesImportText, (text) => {
    if (typeof text !== 'string') throw new ValidationError('text', 'must be a string')
    return proxies.previewText(text)
  })
  handle(IPC.proxiesImportFile, () => proxies.previewFile())
  handle(IPC.proxiesImportCommit, (token, decisions) =>
    proxies.commit(validateImportToken(token), validateImportDecisions(decisions)),
  )
  handle(IPC.proxiesExportFile, (pin) =>
    proxies.exportFile(pin === null ? null : validatePinAttempt(pin)),
  )
  handle(IPC.tabsOpenTest, (n) => {
    const count = validateTestTabCount(n)
    const typeOrder = new Map(repo.listAccountTypes().map((t, i) => [t.id, i]))
    const candidates = repo
      .listAccounts()
      .filter((a) => typeOrder.has(a.typeId) && !tabs.has(a.id))
      .sort((a, b) => typeOrder.get(a.typeId)! - typeOrder.get(b.typeId)!)
      .slice(0, count)
    for (const a of candidates) tabs.open(a.id)
    return candidates.length
  })
  handle(IPC.metricsLatest, () => metrics.latest())
  handle(IPC.metricsExportCsv, () => metrics.exportCsv())

  handle(IPC.accountTypesSetMcp, (id, enabled) =>
    repo.setAccountTypeMcp(validateId(id), validateBoolean(enabled)),
  )
  handle(IPC.accountTypesSetPageControl, (id, enabled) =>
    repo.setAccountTypePageControl(validateId(id), validateBoolean(enabled)),
  )
  handle(IPC.accountTypesSetAiNotes, (id, notes) =>
    repo.setAccountTypeAiNotes(validateId(id), validateAiNotes(notes)),
  )
  handle(IPC.accountsSetMcp, (id, enabled) =>
    repo.setAccountMcp(validateId(id), validateBoolean(enabled)),
  )
  handle(IPC.mcpStatus, () => mcp.status())
  handle(IPC.mcpSetEnabled, (enabled) => mcp.setEnabled(validateBoolean(enabled)))
  handle(IPC.mcpSetPort, (port) => mcp.setPort(validatePort(port)))
  handle(IPC.mcpRegenerateToken, () => mcp.regenerateToken())
  handle(IPC.mcpAudit, (limit) => mcp.audit(validateAuditLimit(limit)))

  handle(IPC.updatesState, () => updates.state())
  handle(IPC.updatesDownload, () => updates.download())
  handle(IPC.updatesInstall, () => updates.install())
  handle(IPC.updatesCheck, () => updates.check())
  handle(IPC.appVersion, () => updates.version())
  handle(IPC.appSetLanguage, (lang) => {
    if (lang !== 'vi' && lang !== 'en') throw new ValidationError('lang', "must be 'vi' or 'en'")
    updates.setLanguage(lang)
  })
  handle(IPC.themeGet, () => theme.state())
  handle(IPC.themeSet, (choice) => {
    if (!isThemeChoice(choice))
      throw new ValidationError('theme', `must be one of ${THEME_CHOICES.join(', ')}`)
    return theme.set(choice)
  })
  handle(IPC.whatsNewGet, () => updates.whatsNew())
  handle(IPC.whatsNewDismiss, () => updates.dismissWhatsNew())

  handle(IPC.vaultStatus, () => security.status())
  handle(IPC.vaultSetup, (pin) => security.setup(validatePin(pin)))
  handle(IPC.vaultUnlock, (pin) => security.unlock(validatePinAttempt(pin)))
  handle(IPC.vaultLock, () => security.lock())
  handle(IPC.vaultChangePin, (oldPin, newPin) =>
    security.changePin(validatePinAttempt(oldPin, 'oldPin'), validatePin(newPin, 'newPin')),
  )
  handle(IPC.vaultSetAutoLock, (minutes) =>
    security.setAutoLockMinutes(validateAutoLockMinutes(minutes)),
  )
  handle(IPC.vaultLockSnapshot, () => security.lockSnapshot())
  handle(IPC.vaultDisablePin, (pin) => security.disablePin(validatePinAttempt(pin)))
  handle(IPC.vaultEnablePin, (pin) => security.enablePin(validatePin(pin)))
  handle(IPC.vaultReset, () => security.resetVault())
  handle(IPC.vaultUnlockUsernames, (names) =>
    security.unlockWithUsernames(validateUsernameAttempt(names)),
  )
  handle(IPC.vaultSetUsernameUnlock, (enabled) =>
    security.setUsernameUnlock(validateBoolean(enabled)),
  )
  handle(IPC.accountsSetSecrets, (id, patch) => {
    const accountId = validateId(id)
    const checked = validateSecretsPatch(patch)
    const account = security.setSecrets(accountId, checked)
    activity.secretsChanged(accountId, checked)
    return account
  })
  handle(IPC.accountsRevealPassword, (id) => security.revealPassword(validateId(id)))
  handle(IPC.accountsCopy, (id, field) => security.copy(validateId(id), validateCopyField(field)))
  handle(IPC.accountsTotp, (id) => security.totp(validateId(id)))
}
