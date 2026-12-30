// Hợp đồng IPC giữa renderer và main. CHỈ CLAUDE sửa file này.
import type { ActivityPage, ActivityQuery } from './activity'
import type { AlertKind, AlertsPage } from './alerts'
import type {
  AiActivitySnapshot,
  AiOverlayPart,
  AppBehavior,
  AppBehaviorPatch,
  Account,
  AccountColumnKey,
  AccountImportCookie,
  AccountImportCookieEdit,
  AccountImportPreview,
  AccountImportRowResult,
  AccountLifecyclePatch,
  AccountPatch,
  AccountSecretsPatch,
  AccountType,
  AccountTypePatch,
  AddressSuggestions,
  BulkAccountPatch,
  CookieExportFormat,
  CookieImportResult,
  CookieKey,
  CookieRecord,
  CopyField,
  DownloadEntry,
  FindResult,
  LockSnapshot,
  McpAuditEntry,
  McpStatus,
  MetricsSample,
  MuseUsage,
  NewAccount,
  NewAccountType,
  ProxyCheckResult,
  ProxyImportDecisions,
  ProxyImportPreview,
  ProxyImportResult,
  ProxyInput,
  ProxyServer,
  Rect,
  SaveAnswers,
  SaveCheck,
  SaveResult,
  SaveTarget,
  TabLifecycleSettings,
  TabsSnapshot,
  TotpCode,
  Trash,
  UpdateState,
  VaultStatus,
  WhatsNew,
} from './types'
import type { ThemeChoice, ThemeState } from './theme'

export const IPC = {
  accountTypesList: 'accountTypes:list',
  accountTypesCreate: 'accountTypes:create',
  accountTypesUpdate: 'accountTypes:update',
  accountTypesRemove: 'accountTypes:remove',
  accountsList: 'accounts:list',
  accountsSearch: 'accounts:search',
  accountsCreate: 'accounts:create',
  accountsUpdate: 'accounts:update',
  accountsRemove: 'accounts:remove',
  accountsRemoveMany: 'accounts:removeMany',
  /** Sửa nhiều tài khoản một lần (bảng quản lý tài khoản). */
  accountsUpdateMany: 'accounts:updateMany',
  /** Cột đang hiện của bảng quản lý tài khoản: một bộ chung cho cả bảng. */
  accountColumnsGet: 'accountColumns:get',
  accountColumnsSet: 'accountColumns:set',
  /** Số cookie của trang chủ loại, theo tài khoản (không gửi giá trị cookie). */
  accountsCookieCounts: 'accounts:cookieCounts',
  /** Theo dõi tài khoản Muse (hạn mức, video, tác vụ) và đọc lại từ trang. */
  museList: 'muse:list',
  museRead: 'muse:read',
  /** Chuông thông báo: việc thêm, sửa, xóa tài khoản, proxy, cookie. */
  activityList: 'activity:list',
  activitySeen: 'activity:seen',
  activitySetRead: 'activity:setRead',
  activityRemove: 'activity:remove',
  alertsList: 'alerts:list',
  alertsDismiss: 'alerts:dismiss',
  alertsToastGet: 'alerts:toastGet',
  alertsToastSet: 'alerts:toastSet',
  /** Thu xuống khay, tự chạy cùng Windows. */
  appBehaviorGet: 'app:behaviorGet',
  appBehaviorSet: 'app:behaviorSet',
  /** Main tự chép cookie vào clipboard (không tự xóa). */
  accountsCopyCookies: 'accounts:copyCookies',
  /** Như trên, lưu ra file. */
  accountsSaveCookies: 'accounts:saveCookies',
  /** Hộp Cookie trên tab (chủ dự án duyệt 2026-12-21): giao diện xem/sửa được giá trị cookie. */
  cookiesList: 'cookies:list',
  cookiesSave: 'cookies:save',
  cookiesRemove: 'cookies:remove',
  /** Hoàn tác lần xóa cookie gần nhất (main giữ cookie đã xóa trong bộ nhớ tới khi khóa app). */
  cookiesUndoRemove: 'cookies:undoRemove',
  cookiesImportText: 'cookies:importText',
  cookiesImportFile: 'cookies:importFile',
  cookiesExportText: 'cookies:exportText',
  cookiesExportFile: 'cookies:exportFile',
  /** Cookie nháp của tài khoản sắp tạo (hộp Thêm tài khoản): main chỉ đọc file và ghi file. */
  cookiesPickFile: 'cookies:pickFile',
  cookiesSaveRecordsFile: 'cookies:saveRecordsFile',
  /**
   * Nhập tài khoản từ CSV / bảng dán từ Excel (2026-12-22). Main đọc file, giữ mật khẩu; giao diện
   * nhận bản xem trước không có mật khẩu, giá trị cookie chỉ khi mở hộp xem cookie của một dòng.
   */
  accountImportPreviewText: 'accountImport:previewText',
  accountImportPreviewFile: 'accountImport:previewFile',
  accountImportCookies: 'accountImport:cookies',
  accountImportCookieSave: 'accountImport:cookieSave',
  accountImportCookiesRemove: 'accountImport:cookiesRemove',
  accountImportCookiesUndoRemove: 'accountImport:cookiesUndoRemove',
  accountImportCookiesImportText: 'accountImport:cookiesImportText',
  accountImportCookiesImportFile: 'accountImport:cookiesImportFile',
  accountImportCookiesExportText: 'accountImport:cookiesExportText',
  accountImportCookiesExportFile: 'accountImport:cookiesExportFile',
  accountImportRow: 'accountImport:row',
  accountImportCopyErrors: 'accountImport:copyErrors',
  accountImportSaveSample: 'accountImport:saveSample',
  accountImportDiscard: 'accountImport:discard',
  /** Xuất tài khoản ra CSV (2026-12-22): main kiểm tra PIN, dựng file, mở hộp lưu file. */
  accountsExportFile: 'accounts:exportFile',
  trashList: 'trash:list',
  accountsRestore: 'accounts:restore',
  accountTypesRestore: 'accountTypes:restore',
  accountsPurge: 'accounts:purge',
  accountTypesPurge: 'accountTypes:purge',
  trashEmpty: 'trash:empty',
  accountsReorder: 'accounts:reorder',
  accountTypesReorder: 'accountTypes:reorder',
  tabsList: 'tabs:list',
  tabsOpen: 'tabs:open',
  tabsOpenBackground: 'tabs:openBackground',
  tabsSuggest: 'tabs:suggest',
  tabsOpenPageInput: 'tabs:openPageInput',
  tabsPasteAndGo: 'tabs:pasteAndGo',
  tabsSwitchAccount: 'tabs:switchAccount',
  tabsOpenIn: 'tabs:openIn',
  tabsOpenBlank: 'tabs:openBlank',
  tabsCheckSave: 'tabs:checkSave',
  tabsSaveAccount: 'tabs:saveAccount',
  tabsSetBlankProxy: 'tabs:setBlankProxy',
  tabsClose: 'tabs:close',
  tabsActivate: 'tabs:activate',
  tabsNavigate: 'tabs:navigate',
  tabsBack: 'tabs:back',
  tabsForward: 'tabs:forward',
  tabsReload: 'tabs:reload',
  tabsOpenNewTab: 'tabs:openNewTab',
  tabsRenameBrowser: 'tabs:renameBrowser',
  tabsActivatePage: 'tabs:activatePage',
  tabsClosePage: 'tabs:closePage',
  tabsPageShortcut: 'tabs:pageShortcut',
  findStart: 'find:start',
  findStop: 'find:stop',
  tabsZoom: 'tabs:zoom',
  tabsSetArea: 'tabs:setArea',
  tabsFocusPage: 'tabs:focusPage',
  tabsOpenTest: 'tabs:openTest',
  metricsLatest: 'metrics:latest',
  accountTypesSetMcp: 'accountTypes:setMcp',
  accountTypesSetPageControl: 'accountTypes:setPageControl',
  accountTypesSetAiNotes: 'accountTypes:setAiNotes',
  /** Icon riêng: `lucide:<tên>` hoặc null (icon tự động). */
  accountTypesSetIcon: 'accountTypes:setIcon',
  accountTypesSetIconBg: 'accountTypes:setIconBg',
  /** Chọn file ảnh làm icon riêng (hộp chọn file ở main). */
  accountTypesPickIcon: 'accountTypes:pickIcon',
  accountsSetMcp: 'accounts:setMcp',
  mcpStatus: 'mcp:status',
  mcpSetEnabled: 'mcp:setEnabled',
  mcpSetPort: 'mcp:setPort',
  mcpRegenerateToken: 'mcp:regenerateToken',
  mcpAudit: 'mcp:audit',
  metricsExportCsv: 'metrics:exportCsv',
  updatesState: 'updates:state',
  updatesDownload: 'updates:download',
  updatesInstall: 'updates:install',
  /** Kiểm tra cập nhật ngay (mục Cập nhật trong Cài đặt), trả trạng thái sau khi kiểm tra. */
  updatesCheck: 'updates:check',
  /** Số phiên bản app đang chạy. */
  appVersion: 'app:version',
  /** Ngôn ngữ giao diện (renderer báo lúc mở và khi đổi), để trang do main tạo theo đúng ngôn ngữ. */
  appSetLanguage: 'app:setLanguage',
  themeGet: 'theme:get',
  themeSet: 'theme:set',
  whatsNewGet: 'whatsNew:get',
  whatsNewDismiss: 'whatsNew:dismiss',
  vaultStatus: 'vault:status',
  vaultSetup: 'vault:setup',
  vaultUnlock: 'vault:unlock',
  vaultLock: 'vault:lock',
  vaultChangePin: 'vault:changePin',
  vaultSetAutoLock: 'vault:setAutoLock',
  vaultUnlockUsernames: 'vault:unlockUsernames',
  /** Ảnh nền mờ của màn khóa tạm (null khi đã mở hoặc không chụp được). */
  vaultLockSnapshot: 'vault:lockSnapshot',
  vaultSetUsernameUnlock: 'vault:setUsernameUnlock',
  vaultDisablePin: 'vault:disablePin',
  vaultEnablePin: 'vault:enablePin',
  /** Chỉ khi `osFailed`: xóa bí mật không mở được và tạo kho mới. */
  vaultReset: 'vault:reset',
  accountsSetSecrets: 'accounts:setSecrets',
  /** Nút mắt (chủ dự án chọn 1A, 2026-12-25): xem lại mật khẩu đã lưu. */
  accountsRevealPassword: 'accounts:revealPassword',
  proxiesRevealPassword: 'proxies:revealPassword',
  accountsSuggestNickname: 'accounts:suggestNickname',
  accountsCopy: 'accounts:copy',
  accountsTotp: 'accounts:totp',
  accountsSetLifecycle: 'accounts:setLifecycle',
  aiState: 'ai:state',
  aiStop: 'ai:stop',
  aiResume: 'ai:resume',
  aiGoTo: 'ai:goTo',
  aiOverlaySize: 'ai:overlaySize',
  aiMovePanel: 'ai:movePanel',
  aiRaisePanel: 'ai:raisePanel',
  tabsLifecycleGet: 'tabs:lifecycleGet',
  tabsLifecycleSet: 'tabs:lifecycleSet',
  downloadsList: 'downloads:list',
  downloadsPause: 'downloads:pause',
  downloadsResume: 'downloads:resume',
  downloadsCancel: 'downloads:cancel',
  downloadsOpen: 'downloads:open',
  downloadsShowInFolder: 'downloads:showInFolder',
  downloadsRemove: 'downloads:remove',
  downloadsClear: 'downloads:clear',
  proxiesList: 'proxies:list',
  proxiesCreate: 'proxies:create',
  proxiesUpdate: 'proxies:update',
  proxiesRemove: 'proxies:remove',
  /** Kiểm tra proxy đã lưu (cập nhật trạng thái, IP ra ngoài, độ trễ). */
  proxiesCheck: 'proxies:check',
  /** Kiểm tra proxy đang nhập trong hộp Thêm/Sửa (chưa lưu). */
  proxiesTest: 'proxies:test',
  proxiesImportText: 'proxies:importText',
  proxiesImportFile: 'proxies:importFile',
  proxiesImportCommit: 'proxies:importCommit',
  /** Xuất file có mật khẩu: phải nhập đúng mã PIN. */
  proxiesExportFile: 'proxies:exportFile',
} as const

/** Kênh vẫn gọi được khi app đang khóa. Mọi kênh khác trả LockedError. */
export const IPC_WHEN_LOCKED: ReadonlySet<string> = new Set([
  IPC.vaultStatus,
  IPC.vaultSetup,
  IPC.vaultUnlock,
  IPC.vaultLock,
  IPC.vaultUnlockUsernames,
  IPC.vaultLockSnapshot,
  IPC.vaultReset,
  IPC.updatesState,
  IPC.updatesDownload,
  IPC.updatesInstall,
  IPC.whatsNewGet,
  IPC.whatsNewDismiss,
  IPC.appSetLanguage,
  IPC.themeGet,
])

/** Kênh main → renderer (không phải invoke). */
export const IPC_EVENTS = {
  tabsChanged: 'tabs:changed',
  metricsSample: 'metrics:sample',
  /** Dữ liệu loại/tài khoản bị đổi từ ngoài giao diện (MCP): renderer tải lại danh sách. */
  dataChanged: 'data:changed',
  updatesChanged: 'updates:changed',
  /** Khóa/mở khóa (kể cả tự khóa): renderer hiện hoặc bỏ màn khóa. */
  vaultChanged: 'vault:changed',
  /** Phím tắt bấm khi trang web của tab đang giữ bàn phím (main bắt rồi chuyển cho giao diện). */
  shortcut: 'app:shortcut',
  /** Số chỗ khớp của lần tìm trong trang (FindResult), null khi thôi tìm hoặc trang vừa đổi. */
  findResult: 'find:result',
  /** Danh sách tải đổi (lượt mới, tiến độ tối đa 2 lần/giây, xong, hủy). */
  downloadsChanged: 'downloads:changed',
  /** Số cookie của một tài khoản đang mở vừa đổi (accountId, số cookie). */
  cookieCountChanged: 'cookies:countChanged',
  /** Số liệu một tài khoản Muse vừa đổi (đang đọc, đọc xong). */
  museChanged: 'muse:changed',
  /** Có thông báo mới hoặc vừa đổi đã đọc / chưa đọc: renderer tải lại. */
  activityChanged: 'activity:changed',
  /** Cảnh báo "Cần xử lý" vừa thêm, mất hoặc đổi: renderer tải lại. */
  alertsChanged: 'alerts:changed',
  /** Bấm thông báo Windows: tới cảnh báo đó, hoặc null = mở bảng thông báo. */
  alertsOpen: 'alerts:open',
  /** Danh sách proxy đổi (kiểm tra xong, tab báo proxy lỗi): renderer tải lại. */
  proxiesChanged: 'proxies:changed',
  /** AI bắt đầu, đổi việc, xong hoặc bị dừng ở một tab. */
  aiChanged: 'ai:changed',
  /** Bấm tên tab ở bảng nổi: giao diện về vùng trang web rồi mở tab đó (browserId). */
  aiGoTo: 'ai:goToTab',
  /** Theme vừa đổi (người dùng, AI hoặc Windows). */
  themeChanged: 'theme:changed',
} as const

/**
 * Thao tác dữ liệu, chạy đồng bộ trong main (src/main/db.ts hiện thực).
 * Mọi hàm chỉ thấy bản ghi chưa xóa mềm (deleted_at IS NULL).
 */
export interface Repository {
  listAccountTypes(): AccountType[]
  createAccountType(input: NewAccountType): AccountType
  /** Ném NotFoundError nếu không có hoặc đã xóa. */
  updateAccountType(id: number, patch: AccountTypePatch): AccountType
  /** Xóa mềm loại và mọi tài khoản của nó. Ném NotFoundError nếu không có. */
  removeAccountType(id: number): void
  /** Không truyền typeId thì trả mọi tài khoản. Sắp theo sort_order rồi id. */
  listAccounts(typeId?: number): Account[]
  /**
   * Tìm không phân biệt hoa thường, có dấu hay không dấu: đúng ID, hoặc trong tên, tên đăng nhập,
   * ghi chú, nhãn (`accountMatches` ở shared/text.ts). Chuỗi rỗng trả [].
   */
  searchAccounts(query: string): Account[]
  /** Ném NotFoundError nếu typeId không có hoặc đã xóa. */
  createAccount(input: NewAccount): Account
  updateAccount(id: number, patch: AccountPatch): Account
  /** Thông tin tài khoản vừa đổi ở chỗ khác (cookie): đổi "Sửa lần cuối". */
  touchAccounts(ids: number[]): void
  /**
   * Tên con vật sẽ được điền nếu để trống tên gợi nhớ (chưa giữ chỗ). Tên hệ thống đã điền thì không
   * bao giờ dùng lại, kể cả khi tài khoản đã đổi tên hoặc xóa vĩnh viễn. '' nếu không có danh sách tên.
   */
  suggestNickname(): string
  /** Điền tên cho mọi tài khoản đang trống tên gợi nhớ (cả trong Thùng rác); trả số đã điền. */
  fillNicknames(): number
  removeAccount(id: number): void
  /**
   * Sửa nhiều tài khoản trong một transaction; bỏ qua id không có hoặc đã xóa. Ném NotFoundError
   * (không đổi gì) nếu `typeId` không có. Trả các tài khoản đã sửa.
   */
  updateAccounts(ids: number[], patch: BulkAccountPatch): Account[]
  /** Chuyển nhiều tài khoản vào Thùng rác; bỏ qua id không có hoặc đã xóa. Trả số đã chuyển. */
  removeAccounts(ids: number[]): number
  /** Loại và tài khoản đã xóa, mới xóa trước. */
  listTrash(): Trash
  /** Khôi phục tài khoản (kèm loại của nó nếu loại cũng đã xóa). Trả số đã khôi phục. */
  restoreAccounts(ids: number[]): number
  /** Khôi phục loại và các tài khoản bị xóa cùng lúc với loại. Ném NotFoundError nếu không có trong Thùng rác. */
  restoreAccountType(id: number): void
  /** Xóa vĩnh viễn tài khoản đang trong Thùng rác (bỏ qua tài khoản chưa xóa). Trả uid đã xóa. */
  purgeAccounts(ids: number[]): string[]
  /** Xóa vĩnh viễn loại đang trong Thùng rác và mọi tài khoản của nó. Trả uid đã xóa. */
  purgeAccountType(id: number): string[]
  /** Xóa vĩnh viễn mọi thứ trong Thùng rác. Trả uid đã xóa. */
  emptyTrash(): string[]
  /** Sắp xếp lại tài khoản của một loại; `ids` phải đúng là mọi tài khoản đang có của loại. */
  reorderAccounts(typeId: number, ids: number[]): void
  /** Sắp xếp lại các loại; `ids` phải đúng là mọi loại đang có. */
  reorderAccountTypes(ids: number[]): void
  /** Bật/tắt MCP cho cả loại (mặc định bật). Ném NotFoundError nếu không có. */
  setAccountTypeMcp(id: number, enabled: boolean): AccountType
  /** Bật/tắt cho AI thao tác trên trang của cả loại (mặc định bật). Ném NotFoundError nếu không có. */
  setAccountTypePageControl(id: number, enabled: boolean): AccountType
  setAccountTypeAiNotes(id: number, notes: string): AccountType
  /** Icon riêng của loại (`lucide:<tên>` hoặc PNG data URL), null = icon tự động. Ném NotFoundError. */
  setAccountTypeIcon(id: number, icon: string | null): AccountType
  /** Màu nền ô icon (`#rrggbb`) hoặc null = không nền. Ném NotFoundError. */
  setAccountTypeIconBg(id: number, color: string | null): AccountType
  /** Favicon tự lấy của loại (PNG data URL) hoặc null. */
  setAccountTypeAutoIcon(id: number, icon: string | null): void
  /** Bật/tắt MCP riêng một tài khoản (mặc định bật; chỉ có tác dụng khi loại đã bật). */
  setAccountMcp(id: number, enabled: boolean): Account
  /** Ghim "luôn chạy" và thời gian ngủ/đóng riêng. Ném NotFoundError nếu không có. */
  setAccountLifecycle(id: number, patch: AccountLifecyclePatch): Account
}

/** Hàm xóa vĩnh viễn: trong main trả uid (để xóa dữ liệu trang), giao diện chỉ nhận số đã xóa. */
type PurgeKeys = 'purgeAccounts' | 'purgeAccountType' | 'emptyTrash'

/** API renderer gọi qua `window.api` (preload). Giống Repository nhưng bất đồng bộ. */
/** Chỉ main gọi (favicon tự động), giao diện không có. */
type MainOnlyKeys = 'setAccountTypeAutoIcon' | 'updateAccounts' | 'fillNicknames' | 'touchAccounts'

export type AccApi = {
  [K in Exclude<keyof Repository, PurgeKeys | MainOnlyKeys>]: (
    ...args: Parameters<Repository[K]>
  ) => Promise<ReturnType<Repository[K]>>
} & {
  /** Xóa vĩnh viễn (kể cả cookie, dữ liệu đăng nhập của trang). Trả số tài khoản đã xóa. */
  [K in PurgeKeys]: (...args: Parameters<Repository[K]>) => Promise<number>
} & {
  /** Mở hộp chọn file ảnh (PNG, JPG, ICO, WEBP ≤ 512 KB) làm icon riêng; null nếu hủy. */
  pickAccountTypeIcon: (id: number) => Promise<AccountType | null>
  /** Sửa nhiều tài khoản một lần; trả số tài khoản đã sửa. */
  updateAccounts: (ids: number[], patch: BulkAccountPatch) => Promise<number>
  /** Cột đang hiện của bảng quản lý tài khoản, một bộ chung (chưa lưu thì cột mặc định). */
  getAccountColumns: () => Promise<AccountColumnKey[]>
  /** Lưu cột (bỏ khóa lạ); trả danh sách đã lưu. */
  setAccountColumns: (keys: AccountColumnKey[]) => Promise<AccountColumnKey[]>
  /** Số cookie (của tên miền trang chủ loại) cho mọi tài khoản của loại: accountId → số. */
  getCookieCounts: (typeId: number) => Promise<Record<number, number>>
  /** Cookie của tài khoản đang mở vừa đổi: số cookie mới, đếm như `getCookieCounts`. */
  onCookieCount: (listener: (accountId: number, count: number) => void) => () => void
  /** Số liệu mọi tài khoản Muse. */
  /** Thông báo, mới nhất trước, và số trên chuông. */
  getActivity: (query: ActivityQuery) => Promise<ActivityPage>
  /** Vừa mở bảng thông báo: số trên chuông về 0 (chấm chưa đọc vẫn còn). */
  markActivitySeen: () => Promise<void>
  /** null = mọi thông báo. */
  setActivityRead: (ids: number[] | null, read: boolean) => Promise<void>
  removeActivity: (id: number) => Promise<void>
  onActivityChanged: (listener: () => void) => () => void
  /** Cảnh báo "Cần xử lý" đang có. */
  getAlerts: () => Promise<AlertsPage>
  /** Gỡ một cảnh báo; chỉ hiện lại khi lỗi hết rồi bị lại, hoặc sang mức gấp hơn. */
  dismissAlert: (kind: AlertKind, targetId: number) => Promise<void>
  onAlertsChanged: (listener: () => void) => () => void
  /** Người dùng bấm thông báo Windows; null = có nhiều cảnh báo. */
  onOpenAlert: (
    listener: (alert: { kind: AlertKind; targetId: number } | null) => void,
  ) => () => void
  /** Có hiện thông báo Windows cho cảnh báo không. */
  getAlertToasts: () => Promise<boolean>
  setAlertToasts: (enabled: boolean) => Promise<boolean>
  /** Thu xuống khay khi bấm X, tự chạy cùng Windows. */
  getAppBehavior: () => Promise<AppBehavior>
  setAppBehavior: (patch: AppBehaviorPatch) => Promise<AppBehavior>
  listMuseUsage: () => Promise<MuseUsage[]>
  /** Đọc lại hạn mức rồi các khung chat (chạy nền); kết quả tới qua `onMuseUsage`. */
  readMuseUsage: (accountIds: number[]) => Promise<void>
  /** Trả hàm hủy đăng ký. */
  onMuseUsage: (listener: (usage: MuseUsage) => void) => () => void
  /** Chép cookie của tài khoản vào clipboard theo dạng chọn; trả số cookie đã chép. */
  copyCookies: (accountId: number, format: CookieExportFormat) => Promise<number>
  /** Như `copyCookies`, main mở hộp lưu file rồi ghi; null nếu hủy. */
  saveAccountCookiesFile: (accountId: number, format: CookieExportFormat) => Promise<number | null>
  /** Mọi cookie của tài khoản (có giá trị), xếp theo tên miền rồi tên. */
  listCookies: (accountId: number) => Promise<CookieRecord[]>
  /** Thêm/sửa một cookie; `original` = cookie trước khi sửa (null = thêm mới). */
  saveCookie: (accountId: number, cookie: CookieRecord, original: CookieKey | null) => Promise<void>
  /** Xóa các cookie còn trong phiên; trả số cookie đã xóa. */
  removeCookies: (accountId: number, keys: CookieKey[]) => Promise<number>
  /** Đặt lại các cookie của lần xóa gần nhất ở tài khoản này. */
  undoRemoveCookies: (accountId: number) => Promise<CookieImportResult>
  /** Nhập từ chữ dán vào (JSON Cookie-Editor hoặc Netscape cookies.txt). */
  importCookiesText: (accountId: number, text: string) => Promise<CookieImportResult>
  /** Main mở hộp chọn file rồi nhập; null nếu hủy. */
  importCookiesFile: (accountId: number) => Promise<CookieImportResult | null>
  /** Main đọc lại các cookie `keys` trong phiên rồi chép vào clipboard; trả số cookie. */
  exportCookiesText: (
    accountId: number,
    keys: CookieKey[],
    format: CookieExportFormat,
  ) => Promise<number>
  /** Main mở hộp lưu file rồi ghi; trả số cookie, null nếu hủy. */
  exportCookiesFile: (
    accountId: number,
    keys: CookieKey[],
    format: CookieExportFormat,
  ) => Promise<number | null>
  /** Hộp chọn file cookie, chưa nhập vào đâu; null nếu hủy. */
  pickCookieFile: () => Promise<CookieRecord[] | null>
  /** Hộp lưu file cho cookie nháp; trả số cookie, null nếu hủy. */
  saveCookieRecordsFile: (
    records: CookieRecord[],
    format: CookieExportFormat,
  ) => Promise<number | null>
  /** Hộp nhập tài khoản: đọc chữ dán vào (CSV hoặc bảng Excel), so trùng, mở phiên nhập mới. */
  previewAccountImportText: (text: string) => Promise<AccountImportPreview>
  /** Main mở hộp chọn file (.csv, .tsv, .txt ≤ 20 MB) rồi đọc như trên; null nếu hủy. */
  previewAccountImportFile: () => Promise<AccountImportPreview | null>
  /** Cookie của một dòng (có giá trị) cho hộp Cookie của dòng. */
  getAccountImportCookies: (sessionId: string, index: number) => Promise<AccountImportCookie[]>
  /** Thêm (`id` null) hoặc sửa một cookie của dòng chưa nhập. Không đổi file của người dùng. */
  saveAccountImportCookie: (
    sessionId: string,
    index: number,
    cookie: CookieRecord,
    id: number | null,
  ) => Promise<AccountImportCookieEdit>
  removeAccountImportCookies: (
    sessionId: string,
    index: number,
    ids: number[],
  ) => Promise<AccountImportCookieEdit>
  /** Đặt lại cookie của lần xóa gần nhất ở dòng này. */
  undoRemoveAccountImportCookies: (
    sessionId: string,
    index: number,
  ) => Promise<AccountImportCookieEdit>
  /** Thêm cookie vào dòng (cùng tên, tên miền, đường dẫn thì thay); `imported` = số cookie đọc được. */
  importAccountImportCookiesText: (
    sessionId: string,
    index: number,
    text: string,
  ) => Promise<AccountImportCookieEdit & { imported: number }>
  importAccountImportCookiesFile: (
    sessionId: string,
    index: number,
  ) => Promise<(AccountImportCookieEdit & { imported: number }) | null>
  exportAccountImportCookiesText: (
    sessionId: string,
    index: number,
    ids: number[],
    format: CookieExportFormat,
  ) => Promise<number>
  exportAccountImportCookiesFile: (
    sessionId: string,
    index: number,
    ids: number[],
    format: CookieExportFormat,
  ) => Promise<number | null>
  /** Nhập một dòng hợp lệ: tạo tài khoản, lưu mật khẩu mã hóa, nạp cookie. Không mở tab. */
  importAccountRow: (sessionId: string, index: number) => Promise<AccountImportRowResult>
  /** Main chép các dòng lỗi (ô gốc, kể cả mật khẩu) + lý do vào clipboard; trả số dòng. */
  copyAccountImportErrors: (sessionId: string, reasons: Record<number, string>) => Promise<number>
  /** Main tạo file mẫu (mỗi loại một dòng) và mở hộp lưu file; false nếu hủy. */
  saveAccountImportSample: () => Promise<boolean>
  /** Hộp nhập đóng: main bỏ mật khẩu và cookie của phiên. */
  discardAccountImport: (sessionId: string) => Promise<void>
  /**
   * Xuất các tài khoản `ids` (theo đúng thứ tự) ra CSV khuôn file nhập, có mật khẩu chữ thường:
   * main kiểm tra PIN, rồi mở hộp lưu file. `pin` null chỉ khi không dùng mã PIN (giao diện đã hỏi
   * xác nhận). Giao diện không nhận mật khẩu hay cookie.
   */
  exportAccountsFile: (ids: number[], pin: string | null) => Promise<AccountExportResult>
}

/** Kết quả xuất tài khoản. */
export type AccountExportResult =
  | {
      status: 'saved'
      count: number
      /** Cookie bị bỏ vì file nhập sẽ không nhận. */
      droppedCookies: number
      /** Tài khoản để trống ô Cookies vì quá nhiều cookie. */
      skippedCookieRows: number
    }
  | { status: 'canceled' }
  | { status: 'wrongPin'; retryAfterMs: number }

/** Điều khiển tab từ giao diện. Mọi id là accountId. */
export interface TabsApi {
  listTabs: () => Promise<TabsSnapshot>
  /** Mở tab cho tài khoản (đã mở thì chỉ chuyển sang) và đưa lên trước. */
  openTab: (accountId: number) => Promise<void>
  /** Mở tab ở nền (đã mở thì đánh thức / tải lại), không chuyển sang. Màn Quản lý tài khoản. */
  openTabInBackground: (accountId: number) => Promise<void>
  /** Gợi ý khi gõ ở ô địa chỉ: trang đã vào của tài khoản + gợi ý tìm kiếm Google. */
  suggestAddress: (accountId: number, text: string) => Promise<AddressSuggestions>
  /** Alt+Enter: mở chữ ô địa chỉ thành trang mới của tài khoản (không phải địa chỉ thì tìm Google). */
  openPageFromInput: (accountId: number, text: string) => Promise<void>
  /** "Dán và đi tới": main đọc clipboard rồi điều hướng trang đang xem. */
  pasteAndGo: (accountId: number) => Promise<void>
  /**
   * Đổi tài khoản của tab đang xem ở `fromId` sang `toId`: chỉ tab đó đổi, giữ đúng chỗ. `toId` đang mở
   * thì chuyển tới chỗ đang mở.
   */
  switchAccount: (fromId: number, toId: number) => Promise<void>
  /** Mở tài khoản thành tab của trình duyệt đang có `browserId`; đang mở ở nơi khác thì dời sang. */
  openTabIn: (accountId: number, browserId: number) => Promise<void>
  /** Mở trình duyệt "Trống" ở trang chủ của loại; trả id (số âm). */
  openBlankBrowser: (typeId: number) => Promise<number>
  /** Xem trước khi lưu trang thành tài khoản: đã đăng nhập chưa, đã có chưa, có phải chuyển không. */
  checkSaveAccount: (browserId: number, pageId: number, target: SaveTarget) => Promise<SaveCheck>
  /** Lưu trang thành tài khoản. Main kiểm tra lại: còn điều chưa hỏi thì ném ValidationError. */
  saveAccountFromPage: (
    browserId: number,
    pageId: number,
    target: SaveTarget,
    answers: SaveAnswers,
  ) => Promise<SaveResult>
  /** Proxy của cả trình duyệt "Trống", mọi tab tải lại; null = không dùng (tài khoản: `updateAccounts`). */
  setBlankProxy: (browserId: number, proxyId: number | null) => Promise<void>
  closeTab: (accountId: number) => Promise<void>
  activateTab: (accountId: number) => Promise<void>
  /** Chữ ô địa chỉ: trông như địa chỉ thì mở (thiếu http(s):// thì thêm https://), còn lại tìm trên Google. Chỉ http/https. */
  navigateTab: (accountId: number, url: string) => Promise<void>
  goBack: (accountId: number) => Promise<void>
  goForward: (accountId: number) => Promise<void>
  reload: (accountId: number) => Promise<void>
  /** Mở Google ở tab "Trống" mới trong trình duyệt của `accountId` và chuyển sang (nút +). */
  openNewTab: (accountId: number) => Promise<void>
  /** Đặt tên trình duyệt đang có `browserId`; '' là về tên mặc định. */
  renameBrowser: (browserId: number, name: string) => Promise<void>
  /** Chuyển sang một tab ở dải tab: tài khoản của nó và trang (id lấy từ TabState.pages). */
  activatePage: (accountId: number, pageId: number) => Promise<void>
  /** Đóng một tab. Trang chủ chỉ đóng được khi tài khoản hết tab khác và trình duyệt còn tài khoản khác. */
  closePage: (accountId: number, pageId: number) => Promise<void>
  /**
   * Phím tắt tab trang của trình duyệt đang xem; làm xong thì con trỏ về trang (tab mới thì về khung app,
   * cho ô địa chỉ). Trả false khi không có gì để làm (chỉ còn trang chủ, đủ số tab...).
   */
  runPageShortcut: (browserId: number, action: PageShortcut) => Promise<boolean>
  /** Tìm chữ ở trang đang xem; cùng chữ thì tới chỗ sau/trước, chữ trống thì thôi tìm. */
  findInPage: (browserId: number, text: string, forward: boolean) => Promise<void>
  /** Thôi tìm; `focusPage`: đưa con trỏ về trang. */
  stopFind: (focusPage: boolean) => Promise<void>
  /** Trả hàm hủy đăng ký. */
  onFindResult: (listener: (result: FindResult | null) => void) => () => void
  /** Phóng to ('in'), thu nhỏ ('out') hoặc về 100% ('reset') trang đang xem; mức được nhớ theo trang web. */
  zoomTab: (accountId: number, action: 'in' | 'out' | 'reset') => Promise<void>
  /** Vùng đặt trang web; null = ẩn trang (ví dụ khi đang mở hộp thoại). */
  setTabArea: (rect: Rect | null) => Promise<void>
  /** Đưa con trỏ về trang đang xem; gọi khi trang đã hiện lại (trang đang ẩn không giữ được con trỏ). */
  focusPage: () => Promise<void>
  /** Trả hàm hủy đăng ký. */
  onTabsChanged: (listener: (snapshot: TabsSnapshot) => void) => () => void
  /** AI đang dùng tab nào (src/main/mcp/activity.ts). */
  getAiActivity: () => Promise<AiActivitySnapshot>
  /** Trả hàm hủy đăng ký. */
  onAiActivity: (listener: (snapshot: AiActivitySnapshot) => void) => () => void
  /** Dừng AI ở các tab này; null = mọi tab, kể cả tab AI định mở thêm. */
  stopAi: (browserIds: number[] | null) => Promise<void>
  resumeAi: (browserIds: number[] | null) => Promise<void>
  goToAiTab: (browserId: number) => Promise<void>
  /** Trả hàm hủy đăng ký. */
  onGoToAiTab: (listener: (browserId: number) => void) => () => void
  /** Bảng nổi và dòng báo tự đo cỡ của mình (px). */
  setAiOverlaySize: (part: AiOverlayPart, size: { width: number; height: number }) => Promise<void>
  moveAiPanel: (dx: number, dy: number) => Promise<void>
  /** Màn bảng có thanh đáy: đưa bảng nổi lên trên thanh đó. */
  raiseAiPanel: (raised: boolean) => Promise<void>
  /** Cài đặt ngủ/đóng tab, trần RAM, luân phiên. */
  getTabLifecycle: () => Promise<TabLifecycleSettings>
  /** Lưu và áp dụng ngay (lần kiểm tra kế tiếp, tối đa 30 giây). */
  setTabLifecycle: (settings: TabLifecycleSettings) => Promise<TabLifecycleSettings>
  /** Phím tắt của app do main bắt. Trả hàm hủy đăng ký. */
  onShortcut: (listener: (name: AppShortcut) => void) => () => void
}

/** Phím tắt main chuyển cho giao diện. */
export type AppShortcut = 'palette' | 'address' | 'find' | PageShortcut

/** Phím tắt tab trang như Chrome (src/main/shortcuts.ts, `pageShortcut`). */
export const PAGE_SHORTCUTS = [
  'newPage',
  'closePage',
  'nextPage',
  'previousPage',
  'reopenPage',
  'goBack',
  'goForward',
  'goHome',
  'reload',
  'hardReload',
  'page1',
  'page2',
  'page3',
  'page4',
  'page5',
  'page6',
  'page7',
  'page8',
  'lastPage',
] as const
export type PageShortcut = (typeof PAGE_SHORTCUTS)[number]

/** Chữ tìm trong trang dài tối đa. */
export const MAX_FIND_TEXT = 500

/** Đo RAM. */
export interface MetricsApi {
  /** Lần đo mới nhất (null nếu chưa đo lần nào). */
  getMetrics: () => Promise<MetricsSample | null>
  /** Mỗi 5 giây main gửi một lần đo. Trả hàm hủy đăng ký. */
  onMetrics: (listener: (sample: MetricsSample) => void) => () => void
  /** Mở hộp thoại lưu file và ghi lịch sử đo (tối đa 1 giờ gần nhất) ra CSV. Trả đường dẫn, hoặc null nếu người dùng hủy. */
  exportMetricsCsv: () => Promise<string | null>
  /** Mở tab cho tối đa n tài khoản đang có mà chưa mở (theo thứ tự ở thanh bên), n từ 1 đến 60. Trả số tab đã mở thêm. */
  openTestTabs: (n: number) => Promise<number>
}

/** Cài đặt MCP (để Claude/AI agent điều khiển app) và nhật ký. */
export interface McpApi {
  getMcpStatus: () => Promise<McpStatus>
  /** Bật/tắt server. Bật mà cổng bận thì `running` = false và `error` có lý do. */
  setMcpEnabled: (enabled: boolean) => Promise<McpStatus>
  /** Cổng 1024–65535; server đang chạy thì chạy lại ở cổng mới. */
  setMcpPort: (port: number) => Promise<McpStatus>
  /** Tạo mã mới; mã cũ hết hiệu lực ngay. */
  regenerateMcpToken: () => Promise<McpStatus>
  /** Nhật ký mới nhất trước, tối đa `limit` (1–1000, mặc định 200) dòng. */
  listMcpAudit: (limit?: number) => Promise<McpAuditEntry[]>
  /** Agent đổi loại/tài khoản qua MCP. Trả hàm hủy đăng ký. */
  onDataChanged: (listener: () => void) => () => void
}

/** Cập nhật app và màn "Có gì mới". */
export interface UpdatesApi {
  getUpdateState: () => Promise<UpdateState>
  /** Trả hàm hủy đăng ký. */
  onUpdateState: (listener: (state: UpdateState) => void) => () => void
  /** Người dùng bấm "Cập nhật": tải bản mới (chỉ khi đang `available` hoặc `error`). */
  downloadUpdate: () => Promise<void>
  /** Khởi động lại và cài ngay (chỉ khi `downloaded`). Không gọi thì bản mới cài khi thoát app. */
  installUpdate: () => Promise<void>
  /** Mục Cập nhật trong Cài đặt: kiểm tra bản mới ngay, trả trạng thái sau khi kiểm tra (`idle` = đang dùng bản mới nhất, hoặc bản chạy từ mã nguồn). */
  checkForUpdates: () => Promise<UpdateState>
  /** Số phiên bản app đang chạy, ví dụ "0.15.0". */
  getAppVersion: () => Promise<string>
  /** Báo main ngôn ngữ giao diện ('vi' | 'en'), dùng cho trang lỗi proxy (rà soát giao diện đợt 3). */
  setUiLanguage: (lang: 'vi' | 'en') => Promise<void>
  /** Theme đang dùng (docs/plans/theme.md); gọi được cả khi app đang khóa. */
  getTheme: () => Promise<ThemeState>
  /** Đổi theme: áp ngay và nhớ. */
  setTheme: (choice: ThemeChoice) => Promise<ThemeState>
  /** Trả hàm hủy đăng ký. */
  onThemeChanged: (listener: (state: ThemeState) => void) => () => void
  /** Mục "Có gì mới" cần hiện cho version đang chạy, hoặc null (đã xem, cài mới, hay không có mục). */
  getWhatsNew: () => Promise<WhatsNew | null>
  /** Ghi nhận đã xem "Có gì mới" của version đang chạy. */
  dismissWhatsNew: () => Promise<void>
}

/** Mã PIN (mật khẩu duy nhất), khóa app, và bí mật của tài khoản. */
export interface VaultApi {
  getVaultStatus: () => Promise<VaultStatus>
  /** Trả hàm hủy đăng ký. */
  onVaultStatus: (listener: (status: VaultStatus) => void) => () => void
  /** Chỉ khi `setup`: đặt mã PIN (đúng 6 chữ số) và mở khóa. */
  setupVault: (pin: string) => Promise<VaultStatus>
  /** Mở bằng mã PIN (khi `locked` hoặc `pin`). Sai thì giữ trạng thái (có thể kèm `retryAfterMs`). */
  unlockVault: (pin: string) => Promise<VaultStatus>
  /** Khi `pin`: mở bằng 3 tên đăng nhập khác nhau đang có (không phân biệt hoa thường). Sai tính như PIN sai. */
  unlockWithUsernames: (usernames: string[]) => Promise<VaultStatus>
  /** Ảnh nền mờ cho màn khóa tạm: khung app và trang đang xem lúc khóa. null khi không có. */
  getLockSnapshot: () => Promise<LockSnapshot | null>
  /** Bật/tắt cách mở bằng 3 tên đăng nhập. */
  setUsernameUnlock: (enabled: boolean) => Promise<VaultStatus>
  /** Khóa tạm ngay: trang web bị ẩn nhưng tab vẫn chạy. */
  lockVault: () => Promise<VaultStatus>
  /** Đổi mã PIN. false nếu PIN hiện tại sai. PIN mới đúng 6 chữ số. */
  changePin: (oldPin: string, newPin: string) => Promise<boolean>
  /** Tắt mã PIN (Windows giữ khóa). `ok` false nếu PIN sai (tính như mở khóa sai). */
  disablePin: (pin: string) => Promise<{ ok: boolean; status: VaultStatus }>
  /** Bật mã PIN (đúng 6 chữ số) khi đang không dùng PIN. */
  enablePin: (pin: string) => Promise<VaultStatus>
  /** Khi `osFailed`: xóa mật khẩu, 2FA, mật khẩu proxy, token MCP đã lưu và tạo kho mới. */
  resetVault: () => Promise<VaultStatus>
  /** 0 (tắt) đến 1440 phút. */
  setAutoLockMinutes: (minutes: number) => Promise<VaultStatus>
  /** Lưu/xóa mật khẩu, khóa 2FA. Trả tài khoản sau khi đổi (`hasPassword`, `hasTotp`). */
  setAccountSecrets: (id: number, patch: AccountSecretsPatch) => Promise<Account>
  /** Mật khẩu đã lưu, chỉ khi người dùng bấm nút mắt; null nếu chưa lưu. MCP không có đường này. */
  revealAccountPassword: (id: number) => Promise<string | null>
  /** Main ghi clipboard và tự xóa sau 30 giây. Ném NotFoundError nếu trường chưa có. */
  copyAccountField: (id: number, field: CopyField) => Promise<void>
  /** Mã 2FA hiện tại. Ném NotFoundError nếu chưa lưu khóa 2FA. */
  getTotpCode: (id: number) => Promise<TotpCode>
}

/**
 * Tải file: mọi tab tự lưu vào Downloads\Tabby\ với tên `ID_tên gốc`; một danh sách chung
 * (200 dòng mới nhất). Mọi id là id của lượt tải.
 */
export interface DownloadsApi {
  listDownloads: () => Promise<DownloadEntry[]>
  /** Trả hàm hủy đăng ký. */
  onDownloads: (listener: (list: DownloadEntry[]) => void) => () => void
  pauseDownload: (id: number) => Promise<void>
  resumeDownload: (id: number) => Promise<void>
  cancelDownload: (id: number) => Promise<void>
  /**
   * Mở file đã tải. File chạy được (`dangerous`) phải gọi với `confirmed` = true sau khi
   * người dùng xác nhận; không thì ném ConfirmRequiredError. File mất thì ném NotFoundError.
   */
  openDownload: (id: number, confirmed?: boolean) => Promise<void>
  /** Mở Explorer, chọn sẵn file (file mất thì mở thư mục Tabby). */
  showDownloadInFolder: (id: number) => Promise<void>
  /** Bỏ khỏi danh sách (file giữ nguyên); đang tải thì hủy. */
  removeDownload: (id: number) => Promise<void>
  /** Bỏ mọi dòng không còn tải khỏi danh sách (file giữ nguyên). Trả số dòng đã bỏ. */
  clearDownloads: () => Promise<number>
}

/** Kết quả xuất file proxy. */
export type ProxyExportResult =
  | { status: 'saved'; count: number }
  | { status: 'canceled' }
  | { status: 'wrongPin'; retryAfterMs: number }

/**
 * Proxy riêng từng tài khoản (màn Quản lý proxy). Chỉ lưu trên máy này. Mật khẩu proxy không bao
 * giờ gửi sang giao diện. Gắn proxy cho tài khoản: `updateAccounts(ids, { proxyId })`.
 */
export interface ProxiesApi {
  listProxies: () => Promise<ProxyServer[]>
  /** Ném ValidationError nếu đã có proxy cùng giao thức, host, cổng, tên đăng nhập. */
  createProxy: (input: ProxyInput) => Promise<ProxyServer>
  /** `password` bỏ trống (undefined) = giữ mật khẩu cũ. Tab đang dùng proxy tải lại. */
  updateProxy: (id: number, input: ProxyInput) => Promise<ProxyServer>
  /** Mật khẩu proxy đã lưu, chỉ khi người dùng bấm nút mắt; null nếu chưa lưu. */
  revealProxyPassword: (id: number) => Promise<string | null>
  /** Xóa; tài khoản đang dùng về "không dùng proxy" (tab tải lại). Trả số proxy đã xóa. */
  removeProxies: (ids: number[]) => Promise<number>
  /** Kiểm tra (song song vài cái một lúc), lưu kết quả; trả danh sách sau khi kiểm tra. */
  checkProxies: (ids: number[]) => Promise<ProxyServer[]>
  /** Kiểm tra cấu hình chưa lưu. `id` = proxy đang sửa (mật khẩu bỏ trống thì dùng mật khẩu đã lưu). */
  testProxy: (input: ProxyInput, id: number | null) => Promise<ProxyCheckResult>
  /** Đọc chữ dán (nhiều dòng), chưa ghi gì. */
  previewProxyImport: (text: string) => Promise<ProxyImportPreview>
  /** Main mở hộp chọn file .txt (≤ 1 MB) rồi đọc; null nếu hủy. */
  previewProxyImportFile: () => Promise<ProxyImportPreview | null>
  commitProxyImport: (token: string, decisions: ProxyImportDecisions) => Promise<ProxyImportResult>
  /** Main kiểm tra PIN, mở hộp lưu file rồi ghi mọi proxy (có mật khẩu). */
  /** `pin` null chỉ khi không dùng mã PIN (giao diện đã hỏi xác nhận). */
  exportProxiesFile: (pin: string | null) => Promise<ProxyExportResult>
  /** Trả hàm hủy đăng ký. */
  onProxiesChanged: (listener: () => void) => () => void
}

/** Toàn bộ `window.api`. */
export type AppApi = AccApi &
  TabsApi &
  MetricsApi &
  McpApi &
  UpdatesApi &
  VaultApi &
  DownloadsApi &
  ProxiesApi

export class NotFoundError extends Error {
  override name = 'NotFoundError'
}

/** App đang khóa (chưa nhập mã PIN hoặc đang khóa tạm). */
export class LockedError extends Error {
  override name = 'LockedError'
  constructor(message = 'Tabby is locked') {
    super(message)
  }
}
