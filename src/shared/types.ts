// Kiểu dữ liệu dùng chung giữa main, preload và renderer. CHỈ CLAUDE sửa file này.

export interface AccountType {
  id: number
  name: string
  homeUrl: string
  /** Màu cũ (đã bỏ khỏi giao diện từ ui-dot-3, vẫn giữ trong dữ liệu). */
  color: string | null
  /**
   * Icon riêng người dùng chọn: `lucide:<tên>` (thư viện Lucide) hoặc `data:image/png;base64,…`
   * (ảnh tải lên, đã thu về 64×64). null = dùng icon tự động.
   */
  icon: string | null
  /** Favicon tự lấy từ trang (data:image/png, 64×64); null nếu chưa có. */
  autoIcon: string | null
  /**
   * Màu nền ô icon (`#rrggbb`), nét icon luôn trắng ngà. Chỉ áp cho icon Lucide và icon chữ cái,
   * không áp cho ảnh tải lên/favicon. null = không nền (như cũ).
   */
  iconBg: string | null
  sortOrder: number
  mcpEnabled: boolean
  /**
   * Cho AI thao tác trên trang (bấm, gõ, cuộn, tải file lên) qua MCP. Tắt mặc định; chỉ có tác
   * dụng khi `mcpEnabled` cũng bật.
   */
  mcpPageControl: boolean
  /**
   * Ghi chú cho AI: cách làm việc với trang của loại này (bấm vào đâu, dấu hiệu xong là gì). MCP
   * trả kèm khi mở tab, để thêm trang mới không phải sửa code. '' nếu không có.
   */
  aiNotes: string
  /**
   * Tên cookie chứa mã người dùng của trang (vd `c_user` của Facebook). Hộp nhập tài khoản dùng để bắt
   * tài khoản trùng. '' = không có.
   */
  identityCookie: string
  updatedAt: string
}

export interface Account {
  id: number
  typeId: number
  /** Mã ngẫu nhiên, dùng làm tên partition `persist:acc-<uid>` và khi đồng bộ. Không bao giờ đổi. */
  uid: string
  /** Tên gợi nhớ, '' nếu không đặt. Hiện bằng `accountDisplayName`. */
  nickname: string
  username: string | null
  /** Ghi chú, chữ thường (không mã hóa, để tìm kiếm được). */
  notes: string
  /** Nhãn, đã cắt khoảng trắng, không trùng. */
  tags: string[]
  /** Đã lưu mật khẩu (mật khẩu không bao giờ gửi sang giao diện). */
  hasPassword: boolean
  /** Đã lưu khóa 2FA (TOTP). */
  hasTotp: boolean
  sortOrder: number
  mcpEnabled: boolean
  /** Ghim "luôn chạy": tab không ngủ, không tự đóng vì không dùng; mở sẵn khi mở khóa app. */
  alwaysOn: boolean
  /** Ngủ sau N phút không dùng, riêng tài khoản này; null = theo Cài đặt chung. */
  sleepAfterMinutes: number | null
  /** Đóng sau N phút không dùng, riêng tài khoản này; null = theo Cài đặt chung. */
  closeAfterMinutes: number | null
  /** Proxy riêng (màn Quản lý proxy); null = không dùng proxy. */
  proxyId: number | null
  /** Ngày thêm; null với tài khoản có từ trước 0.60 (chưa ghi lại). */
  createdAt: string | null
  /** Lần cuối thông tin (kể cả mật khẩu, cookie sửa trong app) đổi, không tính sắp xếp hay khôi phục. */
  updatedAt: string
}

/** Đổi cách tab của tài khoản ngủ/đóng. Không có khóa = giữ nguyên; null = theo Cài đặt chung. */
export interface AccountLifecyclePatch {
  alwaysOn?: boolean
  sleepAfterMinutes?: number | null
  closeAfterMinutes?: number | null
}

/**
 * Cài đặt chung cho tab (GĐ 2 đợt 4). Tab không dùng quá `sleepAfterMinutes` thì ngủ (đóng băng,
 * gần 0 CPU, không nhận tin), quá `closeAfterMinutes` thì đóng để trả RAM (vẫn giữ đăng nhập, bấm
 * lại thì tải lại). Luôn có closeAfterMinutes > sleepAfterMinutes.
 */
export interface TabLifecycleSettings {
  /** 1 đến 129600 (3 tháng). Mặc định 20. */
  sleepAfterMinutes: number
  /** 2 đến 129600, lớn hơn sleepAfterMinutes. Mặc định 60. */
  closeAfterMinutes: number
  /** Trần RAM của cả app, % RAM máy, 10 đến 90. Mặc định 50. */
  ramCapPercent: number
  /** Chế độ luân phiên: mỗi N phút đánh thức một tài khoản "luôn chạy" đang chờ lượt. 1 đến 60, mặc định 5. */
  rotationMinutes: number
}

export interface NewAccountType {
  name: string
  homeUrl: string
  color?: string | null
  /** Tên cookie nhận dạng; '' = không có. */
  identityCookie?: string
}

export type AccountTypePatch = Partial<NewAccountType>

export interface NewAccount {
  typeId: number
  /** Tên gợi nhớ, không bắt buộc ('' = không có). */
  nickname?: string
  username?: string | null
  notes?: string
  tags?: string[]
}

export type AccountPatch = Partial<Omit<NewAccount, 'typeId'>>

/**
 * Trạng thái tab:
 * - `active`: đang xem (một tab).
 * - `running`: chạy nền, nhận tin nhắn.
 * - `sleeping`: ngủ (đóng băng), không nhận tin; bấm vào thì chạy lại ngay.
 * - `unloaded`: đã đóng để trả RAM (không dùng lâu, vượt trần RAM hoặc chờ lượt luân phiên);
 *   vẫn giữ đăng nhập, bấm vào thì tải lại trang cuối.
 */
export type TabStatus = 'active' | 'running' | 'sleeping' | 'unloaded'

/** Một tab = một tài khoản đang mở. `id` chính là `accountId` (mỗi tài khoản tối đa một tab). */
/** Một trang (tab con) trong tài khoản (ui-dot-4). Trang chủ (`home`) luôn đứng đầu, không đóng được. */
export interface PageState {
  id: number
  home: boolean
  url: string
  title: string
  loading: boolean
}

/** Phần riêng của trình duyệt "Trống": chưa thuộc tài khoản nào (docs/plans/trinh-duyet-rieng.md, 2.5 và 4). */
export interface BlankBrowser {
  /** Loại chọn ở nút + của thanh bên; null = tab mới (nút + ở dải tab), chưa có loại. */
  typeId: number | null
  /** Proxy chọn ở thanh công cụ; null = không dùng. Lưu tài khoản thì tài khoản nhận proxy này. */
  proxyId: number | null
}

/**
 * Trang này thuộc tài khoản nào, có lưu được không (docs/design/luu-tai-khoan/flow.drawio).
 * - `account`: đang dùng tài khoản đó (của trình duyệt, hoặc đã lưu từ trang này).
 * - `unsaved`: hiện nút Lưu. `typeIds`: các loại khớp địa chỉ, loại của trình duyệt đứng đầu; rỗng = trang lạ.
 *   `own`: trang của chính loại của trình duyệt, nhưng đã đăng nhập người khác.
 * - `none`: không lưu được (trang đăng nhập Google, không phải trang web).
 */
export type PageSave =
  | { kind: 'account'; accountId: number }
  | { kind: 'unsaved'; typeIds: number[]; own: boolean }
  | { kind: 'none' }

/** Lưu vào loại có sẵn, hoặc tạo loại mới lúc lưu. */
export type SaveTarget = { typeId: number } | { name: string; homeUrl: string }

/** `out`: chắc chắn chưa đăng nhập. `maybeOut`: có vẻ chưa. `unknown`: không có dấu hiệu gì. */
export type SaveSignIn = 'in' | 'out' | 'maybeOut' | 'unknown'

/** Tình trạng trước khi lưu; chưa đổi gì. */
export interface SaveCheck {
  signIn: SaveSignIn
  /** Tài khoản đã có cùng cookie nhận dạng. `open`: đang mở ở nơi khác nên không cập nhật được. */
  existing: { accountId: number; open: boolean } | null
  /** Phải chuyển sang trình duyệt riêng mới; `warn`: không chắc cookie là đủ để giữ đăng nhập. */
  move: 'no' | 'sure' | 'warn'
}

/** Những gì người dùng (hoặc AI) đã đồng ý. */
export interface SaveAnswers {
  /** Có vẻ chưa đăng nhập nhưng vẫn lưu. */
  signIn?: true
  /** Đã có tài khoản này: `new` là lưu thành mới, số là cập nhật tài khoản đó. */
  account?: 'new' | number
  /** Đã xem cảnh báo chuyển trình duyệt. */
  move?: true
}

export interface SaveResult {
  accountId: number
  /** Đã chuyển sang trình duyệt riêng mới của tài khoản. */
  moved: boolean
}

/** Kết quả tìm chữ trong trang (Ctrl+F). */
export interface FindResult {
  matches: number
  /** Đang đứng ở chỗ thứ mấy, từ 1. */
  active: number
}

export interface TabState {
  /** = accountId; số âm là trình duyệt "Trống". */
  id: number
  /** Có khi `id` âm. */
  blank: BlankBrowser | null
  /** Theo id trang: trang thuộc tài khoản nào, có lưu được không. */
  pageSaves: Record<number, PageSave>
  /** Số thứ tự trình duyệt riêng ở thanh bên: số trống nhỏ nhất lúc mở, giữ tới khi đóng. Có thể chung. */
  slot: number
  status: TabStatus
  /** url, title, loading, canGoBack, canGoForward: của trang đang xem (`activePageId`). */
  url: string
  title: string
  loading: boolean
  canGoBack: boolean
  canGoForward: boolean
  /** Các trang theo thứ tự mở, trang chủ đầu tiên. */
  pages: PageState[]
  activePageId: number
  /** Mức zoom của trang đang xem (1 = 100%). */
  zoom: number
}

export interface TabsSnapshot {
  /** Theo thứ tự mở. Các tài khoản cùng `slot` nằm chung một trình duyệt riêng. */
  tabs: TabState[]
  activeId: number | null
  /** Id mọi trang theo thứ tự trên dải tab (trang của các tài khoản chung trình duyệt nằm xen nhau được). */
  pageOrder: number[]
  /** Tên người dùng đặt cho trình duyệt, theo `slot`. Chưa đặt tên nào thì không có. */
  browserNames?: Record<number, string>
}

/** Vùng hiển thị trang web trong cửa sổ, đơn vị px CSS (= DIP khi không zoom). */
export interface Rect {
  x: number
  y: number
  width: number
  height: number
}

/** RAM của một tab (tiến trình trang web của tài khoản), KB. */
export interface TabMemory {
  accountId: number
  label: string
  /** null nếu trang chưa có tiến trình (đang tạo). */
  pid: number | null
  memoryKB: number
}

/** Một lần đo (mỗi 5 giây). Đơn vị KB. */
export interface MetricsSample {
  /** ISO 8601. */
  time: string
  tabCount: number
  tabs: TabMemory[]
  /** Tổng RAM mọi tiến trình của app (gồm giao diện, GPU, các tab). */
  appMemoryKB: number
  freeSystemKB: number
  totalSystemKB: number
  /** Trần RAM của app (theo Cài đặt), KB. */
  ramCapKB: number
  /** Có tài khoản "luôn chạy" đang chờ lượt (chế độ luân phiên đang bật). */
  rotating: boolean
}

/** Trạng thái MCP server cho màn Cài đặt. */
export interface McpStatus {
  enabled: boolean
  /** Server đang nghe (enabled mà không chạy được thì xem `error`). */
  running: boolean
  port: number
  /** http://127.0.0.1:<port>/mcp */
  url: string
  /** Mã truy cập; agent gửi trong header `Authorization: Bearer <token>`. */
  token: string
  error: string | null
  /** Lệnh cầu nối stdio cho Claude Desktop (không chứa token: cầu nối tự đọc trên máy). */
  bridge: { command: string; args: string[] }
}

/** Một dòng nhật ký MCP (tham số đã che bí mật). */
export interface McpAuditEntry {
  id: number
  /** ISO 8601. */
  at: string
  client: string | null
  tool: string
  /** JSON tham số đã che. */
  args: string
  /** 'ok' | 'denied' | 'error: …' */
  result: string
}

/**
 * Trạng thái cập nhật app (chỉ bản cài; khi chạy dev luôn `idle`).
 * `notes` là chữ thường (đã bỏ HTML), giao diện hiện như văn bản.
 */
export type UpdateState =
  | { status: 'idle' }
  /** `manual`: bản cài MSI, không tự cập nhật được; nút "Cập nhật" mở trang tải file .msi. */
  | { status: 'available'; version: string; notes: string[]; manual?: boolean }
  | { status: 'downloading'; version: string; notes: string[]; percent: number }
  | { status: 'downloaded'; version: string }
  | { status: 'error'; version: string; notes: string[]; message: string }

/** Mục "Có gì mới" của version đang chạy, lấy từ RELEASE_NOTES.md đi kèm app. */
export interface WhatsNew {
  version: string
  notes: string[]
}

/**
 * Mở app thì hiện gì (docs/plans/khi-khoi-dong.md). `welcome`: màn chào; `continue`: các trình duyệt và
 * tab của lần trước; `accounts`: các tài khoản chọn sẵn.
 */
export const STARTUP_MODES = ['welcome', 'continue', 'accounts'] as const
export type StartupMode = (typeof STARTUP_MODES)[number]

export interface StartupChoice {
  startupMode: StartupMode
  /** Tài khoản chọn sẵn cho `accounts`, theo thứ tự; không có tài khoản đã xóa. */
  startupAccounts: number[]
}

/** Chạy nền và khi khởi động (Cài đặt › Chung). */
export interface AppBehavior extends StartupChoice {
  /** Bấm X thì thu xuống khay hệ thống thay vì thoát. */
  closeToTray: boolean
  /** Tự chạy cùng Windows; null khi không dùng được (bản chạy từ mã nguồn). */
  startWithWindows: boolean | null
}

export interface AppBehaviorPatch extends Partial<StartupChoice> {
  closeToTray?: boolean
  startWithWindows?: boolean
}

/**
 * Đổi bí mật của tài khoản (main mã hóa trước khi ghi). Không có khóa = giữ nguyên,
 * `null` hoặc chuỗi rỗng = xóa. `totpSecret` nhận khóa base32 hoặc link `otpauth://`.
 */
export interface AccountSecretsPatch {
  password?: string | null
  totpSecret?: string | null
}

/** Trường được sao chép; main tự ghi clipboard và xóa sau 30 giây. */
export type CopyField = 'username' | 'password' | 'totp'

/** Mã 2FA hiện tại. */
export interface TotpCode {
  code: string
  /** Số giây mã còn dùng được (1–30). */
  secondsLeft: number
}

/**
 * Trạng thái khóa app. Mật khẩu duy nhất là mã PIN 6 số (không có mật khẩu chính).
 * - `setup`: chưa đặt PIN (lần đầu mở app).
 * - `locked`: vừa mở app, phải nhập PIN để giải mã dữ liệu.
 * - `pin`: khóa tạm (khóa vẫn trong bộ nhớ, tab vẫn chạy): mở bằng PIN hoặc 3 tên đăng nhập.
 * - `unlocked`: đang dùng.
 * `retryAfterMs` > 0 khi sai nhiều lần (PIN và 3 tên cộng dồn), phải chờ.
 */
/**
 * Ảnh nền mờ của màn khóa tạm (data URL JPEG đã thu nhỏ, chỉ trong bộ nhớ):
 * khung app, và trang đang xem đặt tại `pageBounds` (tọa độ cửa sổ, px).
 */
export interface LockSnapshot {
  shell: string
  page: string | null
  pageBounds: Rect | null
}

export interface VaultStatus {
  /** `osFailed`: kho không PIN mà Windows không mở được khóa (dữ liệu chép từ máy khác). */
  state: 'setup' | 'locked' | 'pin' | 'unlocked' | 'osFailed'
  retryAfterMs: number
  /** Tự khóa sau N phút máy không được dùng; 0 = tắt. */
  autoLockMinutes: number
  /** Công tắc "mở bằng 3 tên đăng nhập" (mặc định bật). */
  usernameUnlock: boolean
  /** Khi `pin`: mở bằng 3 tên được không (công tắc bật và có ít nhất 3 tên đăng nhập khác nhau). */
  usernameUnlockAvailable: boolean
  /** Đang dùng mã PIN (false: Windows giữ khóa, không có khóa app). */
  pinEnabled: boolean
  /** Máy này tắt được PIN (Windows giữ được khóa). */
  canDisablePin: boolean
}

/** Tài khoản trong Thùng rác. */
export interface TrashAccount extends Account {
  deletedAt: string
  typeName: string
  /** Loại của tài khoản cũng đang trong Thùng rác (khôi phục tài khoản sẽ khôi phục cả loại). */
  typeDeleted: boolean
}

/** Loại tài khoản trong Thùng rác. */
export interface TrashType extends AccountType {
  deletedAt: string
  /** Số tài khoản của loại (đều đang trong Thùng rác). */
  accountCount: number
}

export interface Trash {
  types: TrashType[]
  accounts: TrashAccount[]
}

/**
 * Trạng thái một lượt tải file: `paused` tiếp tục được; `cancelled` là người dùng hủy; `interrupted` là lỗi
 * mạng/đĩa (thử tiếp được nếu `canResume`).
 */
export type DownloadState = 'progressing' | 'paused' | 'completed' | 'cancelled' | 'interrupted'

/** Một dòng trong danh sách tải chung (mọi tab, mới nhất trước). */
export interface DownloadEntry {
  id: number
  /** Tài khoản đã tải (null nếu không xác định được). */
  accountId: number | null
  /** Tên tài khoản lúc tải ("ID (tên) - tên đăng nhập"). */
  accountLabel: string
  /** Tên file đã lưu (`ID_tên gốc`). */
  fileName: string
  /** Đường dẫn đầy đủ trong thư mục Downloads\Tabby. */
  path: string
  /** Tên miền của trang tải (không lưu cả đường dẫn để tránh lộ token trong link). */
  host: string
  state: DownloadState
  receivedBytes: number
  /** 0 nếu trang không báo kích thước. */
  totalBytes: number
  startedAt: string
  endedAt: string | null
  /** File chạy được (.exe, .msi, .bat…): mở phải xác nhận. */
  dangerous: boolean
  /** Còn tiếp tục được (khi `paused` hoặc `interrupted`). */
  canResume: boolean
  /** File đã xong nhưng không còn trên đĩa (bị xóa/di chuyển). */
  missing: boolean
  /** Có khi không tạm dừng được (video tải bằng yt-dlp). */
  canPause?: false
}

/**
 * Cột của bảng quản lý tài khoản (ql-tai-khoan phần 1). Cột chọn và cột Thao tác luôn hiện, không
 * nằm trong danh sách này. Phần sau thêm khóa mới (cookie, proxy, muse.*).
 */
export type AccountColumnKey =
  | 'id'
  | 'nickname'
  | 'type'
  | 'username'
  | 'proxy'
  | 'museQuota'
  | 'museVideos'
  | 'museTasks'
  | 'tags'
  | 'notes'
  | 'status'
  | 'alwaysOn'
  | 'mcp'
  | 'cookies'
  | 'secrets'
  | 'memory'
  | 'createdAt'
  | 'updatedAt'

/**
 * Sửa nhiều tài khoản một lần (một transaction). Không có khóa = giữ nguyên.
 * `idle: null` = ngủ/đóng theo Cài đặt chung; `typeId` = chuyển sang loại khác (thêm vào cuối loại).
 */
export interface BulkAccountPatch {
  addTags?: string[]
  removeTags?: string[]
  notes?: string
  alwaysOn?: boolean
  idle?: { sleepAfterMinutes: number; closeAfterMinutes: number } | null
  typeId?: number
  /** Gắn proxy cho các tài khoản; null = không dùng proxy. */
  proxyId?: number | null
}

/** Dạng xuất cookie ở mọi nơi: JSON (Cookie-Editor), Netscape cookies.txt, một dòng `Cookie: a=1`. */
export type CookieExportFormat = 'json' | 'netscape' | 'header'

export type CookieSameSite = 'unspecified' | 'no_restriction' | 'lax' | 'strict'

/** Một cookie của tài khoản (hộp Cookie trên tab). Giá trị chỉ đi giữa main và hộp này, không qua MCP. */
export interface CookieRecord {
  name: string
  value: string
  /** `.facebook.com` (cả tên miền con) hoặc `m.facebook.com`. */
  domain: string
  /** true = chỉ đúng tên miền này, không tên miền con. */
  hostOnly: boolean
  path: string
  secure: boolean
  httpOnly: boolean
  sameSite: CookieSameSite
  /** true = hết khi đóng phiên (không có hạn). */
  session: boolean
  /** Giây kể từ 1970 (UTC); chỉ có khi không phải cookie phiên. */
  expirationDate?: number
}

/** Đủ để chỉ ra một cookie khi sửa/xóa. */
export interface CookieKey {
  name: string
  domain: string
  path: string
  secure: boolean
}

export interface CookieImportResult {
  imported: number
  failed: number
}

/** Một trang trong lịch sử của tài khoản, gợi ý ở ô địa chỉ. */
export interface HistorySuggestion {
  url: string
  title: string
}

/** Gợi ý ô địa chỉ: trang đã vào của tài khoản và gợi ý tìm kiếm của Google. */
export interface AddressSuggestions {
  history: HistorySuggestion[]
  search: string[]
}

/** Giao thức proxy: HTTP, HTTPS (kết nối TLS tới proxy) hoặc SOCKS5. */
export type ProxyProtocol = 'http' | 'https' | 'socks5'

/** Kết quả kiểm tra gần nhất: chưa kiểm tra, chạy được, không kết nối được. */
export type ProxyStatus = 'unknown' | 'ok' | 'bad'

/**
 * Một proxy trong danh sách dùng chung (màn Quản lý proxy). Chỉ lưu trên máy này, không đồng bộ.
 * Mật khẩu không bao giờ gửi sang giao diện, chỉ có cờ `hasPassword`.
 */
export interface ProxyServer {
  id: number
  name: string
  protocol: ProxyProtocol
  /** Tên máy hoặc IP, chữ thường. */
  host: string
  port: number
  /** '' = proxy không cần đăng nhập. */
  username: string
  hasPassword: boolean
  notes: string
  status: ProxyStatus
  /** IP ra ngoài lần kiểm tra cuối (null nếu chưa kiểm tra hoặc lỗi). */
  exitIp: string | null
  latencyMs: number | null
  checkedAt: string | null
  /** Ngày hết hạn `YYYY-MM-DD` do người dùng điền; null = không báo hết hạn. */
  expiresOn: string | null
  /** Số tài khoản (chưa xóa) đang dùng proxy này. */
  accountCount: number
  updatedAt: string
}

/**
 * Thêm/sửa một proxy. `password`: undefined = giữ nguyên (khi sửa), null hoặc '' = bỏ. `expiresOn`
 * (`YYYY-MM-DD`): undefined = giữ nguyên, null = bỏ.
 */
export interface ProxyInput {
  name: string
  protocol: ProxyProtocol
  host: string
  port: number
  username: string
  password?: string | null
  notes: string
  expiresOn?: string | null
}

export interface ProxyCheckResult {
  ok: boolean
  exitIp: string | null
  latencyMs: number | null
  /** Lý do lỗi ngắn (mã lỗi mạng), null khi chạy được. */
  error: string | null
}

/** Một dòng khi nhập nhiều proxy. Không chứa mật khẩu (dòng gốc đã che mật khẩu). */
export interface ProxyImportRow {
  /** Số dòng (từ 1) trong chữ dán/file. */
  line: number
  /** Dòng đã che mật khẩu. */
  text: string
  status: 'new' | 'duplicate' | 'invalid'
  /** Lý do dòng sai định dạng. */
  error?: string
  /** Proxy sẽ thêm/ghi đè (không có mật khẩu). */
  incoming?: { name: string; protocol: ProxyProtocol; host: string; port: number; username: string }
  /** Proxy đã có trùng (cùng giao thức, host, cổng, tên đăng nhập) hoặc dòng trước trong cùng lượt nhập. */
  existing?: { id: number | null; name: string }
}

export interface ProxyImportPreview {
  /** Mã của lượt nhập (main giữ dữ liệu, kể cả mật khẩu, trong 10 phút). */
  token: string
  rows: ProxyImportRow[]
}

/** Quyết định cho dòng trùng (theo `line`). Dòng trùng không có quyết định thì bỏ qua. */
export type ProxyImportDecisions = Record<number, 'overwrite' | 'skip'>

export interface ProxyImportResult {
  added: number
  overwritten: number
  skipped: number
  invalid: number
}

/**
 * Lỗi của một dòng trong file nhập tài khoản (mã; giao diện dịch bằng `accountImport.error.<mã>`).
 * - `missingStt`, `missingType`: thiếu cột bắt buộc.
 * - `unknownType`: tên loại không có trong app.
 * - `missingLogin`: không có Cookies, cũng không đủ Tên đăng nhập + Mật khẩu.
 * - `badField`: tên gợi nhớ/tên đăng nhập/mật khẩu/ghi chú quá dài (`detail` = tên cột).
 * - `cookiesTooLong`: cột Cookies quá 2 MB. `badCookieJson`: không phải JSON.
 * - `noCookies`: mảng rỗng. `tooManyCookies`: quá 5000 cookie.
 * - `badCookies`: có cookie sai (`detail` = số cookie sai); xem từng cookie ở hộp xem cookie.
 */
export type AccountImportError =
  | 'missingStt'
  | 'missingType'
  | 'unknownType'
  | 'missingLogin'
  | 'badField'
  | 'cookiesTooLong'
  | 'badCookieJson'
  | 'noCookies'
  | 'tooManyCookies'
  | 'badCookies'

/**
 * Một cookie của dòng sắp nhập (hộp Cookie của dòng). Giá trị chỉ gửi khi mở hộp. Cookie sai giữ
 * nguyên như trong file để sửa được, kèm `error`.
 */
export interface AccountImportCookie extends CookieRecord {
  /** Mã trong dòng, không đổi khi sửa: cookie sai có thể trùng tên hoặc không có tên. */
  id: number
  /** Lý do cookie này sai (chữ tiếng Anh của bộ kiểm tra); không có = đúng. */
  error?: string
}

/** Một dòng của file nhập, đã kiểm tra. Không có mật khẩu và giá trị cookie. */
export interface AccountImportRow {
  /** Thứ tự dòng dữ liệu trong file, từ 1, khóa của dòng khi gọi main. */
  index: number
  stt: string
  nickname: string
  typeName: string
  /** Loại khớp tên (không phân biệt hoa thường); null nếu không có. */
  typeId: number | null
  username: string
  hasPassword: boolean
  notes: string
  /** Số cookie đọc được (cả cookie sai). */
  cookieCount: number
  status: 'valid' | 'error' | 'duplicate'
  error?: AccountImportError
  /** Tên cột (badField) hoặc số cookie sai (badCookies). */
  errorDetail?: string
  /** Trùng tài khoản đã có (ID). */
  duplicateOfAccount?: number
  /** Trùng một dòng trước trong file (Stt của dòng đó). */
  duplicateOfStt?: string
  /** Không có tên đăng nhập, cookie nhận dạng hay cookie phiên để so: nhập mà không kiểm tra trùng. */
  noDuplicateCheck: boolean
}

/** Kết quả sau khi sửa cookie của một dòng sắp nhập: main kiểm tra lại dòng và so trùng cả file. */
export interface AccountImportCookieEdit {
  cookies: AccountImportCookie[]
  /** Mọi dòng của phiên: sửa một dòng có thể làm dòng khác hết trùng hoặc thành trùng. */
  rows: AccountImportRow[]
}

export interface AccountImportPreview {
  /** Mã phiên nhập: main giữ mật khẩu và cookie của phiên tới khi hộp nhập đóng. */
  sessionId: string
  rows: AccountImportRow[]
}

/** Kết quả nhập một dòng. `cookiesFailed` = số cookie trình duyệt không nhận. */
export type AccountImportRowResult =
  | { ok: true; accountId: number; cookiesFailed: number }
  | { ok: false; reason: 'duplicate'; duplicateOfAccount: number }
  | { ok: false; reason: 'failed' }

/** AI (MCP) đang làm gì trên một tab: điều khiển trang, hay chỉ đọc/chụp ảnh/chờ. */
export type AiActivityKind = 'control' | 'view'

export type AiAction =
  | 'open'
  | 'navigate'
  | 'click'
  | 'type'
  | 'press'
  | 'scroll'
  | 'upload'
  | 'zoom'
  | 'read'
  | 'look'
  | 'find'
  | 'wait'
  | 'waitVideo'
  | 'waitDownload'

/** Một trình duyệt riêng AI đang dùng, hoặc đã bị người dùng dừng AI. */
export interface AiTabActivity {
  /** Id tài khoản, hoặc id âm của trình duyệt "Trống". */
  browserId: number
  /** Trang (tab trong trình duyệt) AI dùng lần cuối; null nếu chưa mở. */
  pageId: number | null
  /** Tên hiện cho người dùng; '' là trình duyệt "Trống". */
  name: string
  kind: AiActivityKind
  action: AiAction
  /** Tên ô/nút đang thao tác hoặc chữ đang chờ (đã cắt ngắn, từ trang web nên chỉ hiện dạng chữ). */
  target: string | null
  stopped: boolean
}

export interface AiActivitySnapshot {
  /** Theo thứ tự AI bắt đầu dùng. */
  tabs: AiTabActivity[]
  /** Trình duyệt đang xem mà trang trước mặt là trang AI dùng (hoặc đã dừng AI): hiện dòng báo. */
  shownId: number | null
}

/** Hai trang nhỏ nổi trên trang web: dòng báo ở giữa phía trên và bảng nổi góc dưới phải. */
export type AiOverlayPart = 'pill' | 'panel'

/** Hạn mức đọc ở Settings › General › Usage của muse.ai. null = trang không ghi. */
export interface MuseQuota {
  /** Phần trăm hạn mức tuần đã dùng, 0–100. */
  weekUsed: number | null
  /** Ngày đặt lại hạn mức tuần, YYYY-MM-DD. */
  weekResetsOn: string | null
  /** Phần trăm token bổ sung đã dùng; null = tài khoản không có token bổ sung. */
  extraUsed: number | null
  /** Số token bổ sung còn lại. */
  extraLeft: number | null
}

/**
 * Vì sao lần đọc cuối không ra số: chưa đăng nhập, trang không tải được, hoặc Muse đổi giao diện.
 * 'partial' (chỉ khung chat): đọc được Main chat nhưng thiếu chat phụ, số vẫn là số mới.
 */
export type MuseReadError = 'signedOut' | 'offline' | 'unreadable' | 'partial'

/** Hai phần đọc riêng được: hạn mức, và các khung chat (video, yêu cầu). */
export type MusePart = 'quota' | 'chats'

/** Theo dõi một tài khoản Muse (bảng Quản lý tài khoản, MCP). */
export interface MuseUsage {
  accountId: number
  /** Số của lần đọc được gần nhất; null = chưa đọc được lần nào. */
  quota: MuseQuota | null
  /** Lần đọc được gần nhất (ISO). */
  readAt: string | null
  /** Lỗi của lần đọc cuối; null = lần cuối đọc được, hoặc chưa đọc. */
  error: MuseReadError | null
  /** Video Muse gửi trong mọi khung chat từ 0 giờ hôm nay (giờ máy). */
  videosToday: number
  /** Tổng độ dài (giây) của các video đó; không gồm `videosWithoutLength` video chưa đọc được độ dài. */
  videoSecondsToday: number
  videosWithoutLength: number
  /** Yêu cầu tạo video hôm nay, và số yêu cầu đã có video. */
  requestsToday: number
  requestsWithVideo: number
  /** Lần đọc đủ các khung chat gần nhất (ISO); null = chưa đọc được lần nào. */
  chatsReadAt: string | null
  /** Lỗi của lần đọc khung chat cuối: số trên là số cũ hoặc thiếu. */
  chatsError: MuseReadError | null
  /** Hạn mức đang đọc hoặc đang chờ tới lượt. */
  reading: boolean
  /** Khung chat đang đọc hoặc đang chờ tới lượt. */
  chatsReading: boolean
}
