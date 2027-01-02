// Các phần của main mà IPC dùng. CHỈ CLAUDE sửa file này.
import type { TabManager } from '../tabs'
import type {
  Account,
  AccountColumnKey,
  AccountImportCookie,
  AccountImportCookieEdit,
  AccountImportPreview,
  AccountImportRowResult,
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
  MusePart,
  MuseUsage,
  ProxyCheckResult,
  ProxyImportDecisions,
  ProxyImportPreview,
  ProxyImportResult,
  ProxyInput,
  ProxyServer,
  SaveAnswers,
  SaveCheck,
  SaveResult,
  SaveTarget,
  TabLifecycleSettings,
} from '../../shared/types'
import type { ActivityPage, ActivityQuery } from '../../shared/activity'
import type { AlertKind, AlertsPage } from '../../shared/alerts'
import type { DownloadManager } from '../downloads'
import type { AccountExportResult, ProxyExportResult } from '../../shared/ipc-contract'
import type { Repository } from '../../shared/repository-contract'
import type { Security } from '../security'
import type { ThemeController } from '../theme'
import type { VideoInfoResult, VideoRequest, VideoSite, VideoState } from '../../shared/videos'
import type { VideoCookiesController } from '../video-cookies'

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

/** Tìm chữ trong trang và con trỏ bàn phím (main/page-keys.ts, main/page-find.ts). */
export interface PageKeysController {
  find(browserId: number, text: string, forward: boolean): void
  stopFind(): void
  /** Đưa con trỏ về trang đang xem. */
  focusPage(): void
  /** Giữ con trỏ ở khung app lúc tab vừa mở của trình duyệt này đang tải. */
  focusAddress(browserId: number): void
}

/** Mã QR đang hiện (main/page-menu-setup.ts). Ném NotFoundError nếu không còn. */
export interface QrController {
  copyQr(): Promise<void>
  saveQr(): Promise<void>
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

/** Tiện ích Tải video (main/videos-setup.ts). */
export interface VideosController {
  state(): VideoState
  /** Chạy nền. */
  installKit(): void
  cancelKit(): void
  info(url: string, cookies: boolean): Promise<VideoInfoResult>
  /** Link trong clipboard; null nếu không phải link. */
  pasteLink(): Promise<string | null>
  start(request: VideoRequest): Promise<number[]>
  thumbnail(id: number): string | null
  playlistThumbnail(url: string, cookies: boolean, id: string): Promise<string | null>
  cancel(id: number): void
  retry(id: number): void
  remove(ids: readonly number[]): void
  clear(): number
  open(id: number): Promise<void>
  showInFolder(id: number): void
  sites(): Promise<VideoSite[]>
  cookies: VideoCookiesController
}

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

/** Mọi thứ các kênh IPC cần, main/index.ts dựng một lần. Thêm nhóm kênh mới thì thêm một dòng ở đây. */
export interface IpcDeps {
  repo: Repository
  isTrustedUrl: (url: string) => boolean
  tabs: TabController
  metrics: MetricsController
  mcp: McpSettingsController
  updates: UpdatesController
  security: SecurityController
  partitions: PartitionCleaner
  lifecycle: LifecycleController
  downloads: DownloadsController
  videos: VideosController
  typeIcons: TypeIconsController
  columns: AccountColumnsController
  cookies: CookiesController
  address: AddressController
  proxies: ProxiesController
  accountImport: AccountImportController
  accountExport: AccountExportController
  blanks: BlankController
  ai: AiController
  muse: MuseController
  theme: Pick<ThemeController, 'state' | 'set'>
  pageKeys: PageKeysController
  qr: QrController
  activity: ActivityController
  alerts: AlertsController
  background: AppBehaviorController
}

/** Đăng ký một kênh đã qua kiểm tra người gửi và khóa app (chỉ ../ipc.ts tạo ra hàm này). */
export type Handle = (channel: string, fn: (...args: unknown[]) => unknown) => void
