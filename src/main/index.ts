import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  ipcMain,
  Menu,
  MenuItem,
  nativeImage,
  nativeTheme,
  net,
  Notification,
  powerMonitor,
  safeStorage,
  session,
  shell,
  Tray,
  View,
  WebContentsView,
  type NativeImage,
} from 'electron'
import electronUpdater from 'electron-updater'
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { readFile, realpath, rm, stat, writeFile } from 'node:fs/promises'
import { freemem, totalmem } from 'node:os'
import { dirname, join } from 'node:path'
import { isAppUrl } from './app-url'
import { openDatabase } from './db'
import { ActivityLog } from './activity-log'
import { createActivityRecorder } from './activity-recorder'
import { registerIpc } from './ipc'
import type { BlankController, LifecycleController } from './ipc/types'
import {
  addCreatedColumnOnce,
  addMcpColumnOnce,
  addMuseColumnsOnce,
  addProxyColumnOnce,
  readAccountColumns,
  writeAccountColumns,
} from './account-columns'
import { createCookieFlusher } from './cookie-flush'
import { BlankBrowsers } from './blank-browsers'
import { SaveAccount } from './save-account'
import { cookiesSuffice, lookAtPage, saveSignIn } from './save-sign-in'
import { ANIMAL_NAMES } from './animal-names'
import { createCookieEditor, createCookieReader } from './cookies'
import { createAccountImporter, type AccountImporter } from './account-import'
import { createAccountExporter } from './account-export'
import { MAX_IMPORT_FILE_BYTES } from '../shared/account-import'
import { randomUUID } from 'node:crypto'
import { formatCookies, parseCookieImport } from '../shared/cookies'
import { ValidationError } from '../shared/validation'
import { IPC_EVENTS, NotFoundError, type AppShortcut } from '../shared/ipc-contract'
import type {
  AiActivitySnapshot,
  AiOverlayPart,
  CookieExportFormat,
  CookieRecord,
  ProxyServer,
  Rect,
} from '../shared/types'
import { buildSample, MetricsRecorder, toCsv } from './metrics'
import {
  cleanUserAgent,
  createPartitionCleaner,
  orphanPartitionDirs,
  partitionFor,
  setupAccountSession,
} from './partitions'
import { createRepository } from './repository'
import { ClipboardGuard } from './clipboard'
import { AccountSecrets, clearAllSecrets } from './secrets'
import { Security } from './security'
import { Vault } from './vault'
import { MuseReader } from './muse-reader'
import { MuseStore } from './muse-store'
import { MuseWatcher, type MuseAccountState } from './muse-watcher'
import { isGoogleSearch } from '../shared/type-match'
import { NEW_TAB_URL, secureWebContents, TabManager } from './tabs'
import { isMuseUrl } from '../shared/muse'
import { createFreezer } from './freeze'
import { DownloadManager } from './downloads'
import { PageControl, withTimeout } from './page-control'
import { readLifecycleSettings, TabLifecycle, writeLifecycleSettings } from './lifecycle'
import { isAddressBarShortcut, isPaletteShortcut, pageShortcut } from './shortcuts'
import { PageFinder } from './page-find'
import { ZoomStore, zoomShortcut } from './zoom'
import { guardGoogleSignIn, type SignInTarget } from './google-signin'
import { createPageMirror } from './page-mirror'
import { Startup } from './startup'
import { BackgroundMode, trayMenu, trayNotice, type TrayAction, type TrayNotice } from './tray'
import trayIcon from '../../build/icon.ico?asset'
import { createPageHistory } from './page-history'
import { fetchSearchSuggestions } from './search-suggest'
import { LockSnapshotStore } from './lock-snapshot'
import { setupTypeIcons, type TypeIconsSetup } from './type-icons-setup'
import { isMsiInstall, msiDownloadUrl, UpdateController, WhatsNewStore } from './updates'
import { ApprovalQueue } from './mcp/approval'
import { AUDIT_PRUNE_INTERVAL_MS, AuditLog } from './mcp/audit'
import { McpController, Settings } from './mcp/controller'
import { newMcpServer, startMcpHttp } from './mcp/server'
import { registerTools, type ToolDeps } from './mcp/tools'
import { installBridge } from './bridge-install'
import { isStdioBridge } from './mcp/stdio-bridge'
import { bridgeCommand, startStdioBridge } from './mcp/stdio-main'
import {
  createAiOverlayWebPreferences,
  createLockOverlayWebPreferences,
  createMainWindowOptions,
  createHiddenPageWebPreferences,
  createTabWebPreferences,
  titleBarOverlay,
} from './window-options'
import { AiOverlay, BORDER_WIDTH, type AiLayerName } from './ai-overlay'
import { ThemeController } from './theme'
import { PAGE_RADIUS, WINDOW_COLORS, type Theme, type ThemeState } from '../shared/theme'
import { AiActivity } from './mcp/activity'
import { AI_COLOR } from '../shared/ai-colors'
import { LockOverlay } from './lock-overlay'
import { BLUR_BEHIND_LOCK } from '../shared/lock-options'
import { accountDisplayName, accountShortName } from '../shared/account-name'
import { ProxyStore } from './proxy-store'
import { AlertStore } from './alert-store'
import { alertToast } from './alert-toast'
import { Alerts } from './alerts'
import { ProxyMonitor } from './proxy-monitor'
import { SignIns } from './sign-ins'
import { ProxyManager, PROXY_ERROR_CODES } from './proxies'
import { createProxyService } from './proxy-service'
import { createProxyChecker } from './proxy-check'
import { loadErrorPage } from './load-error-page'
import { proxyErrorPage } from './proxy-error-page'

/** Nhịp xem có tài khoản Muse nào tới lúc đọc lại (main/muse-watcher.ts). */
const MUSE_TICK_MS = 30_000
/** Mở app chừng này thì bắt đầu đọc (để cửa sổ và các tab dựng trước). */
const MUSE_FIRST_MS = 5_000
/** Tính lại cảnh báo; proxy nào tới hạn 15 phút thì kiểm tra. */
const ALERT_TICK_MS = 60_000
/** Trang ẩn chỉ cần đủ vẽ để trang tự dựng: ít khung hình cho nhẹ máy. */
const HIDDEN_FRAME_RATE = 10
const rendererUrl = process.env['ELECTRON_RENDERER_URL']
const rendererFile = join(import.meta.dirname, '../renderer/index.html')
const preloadFile = join(import.meta.dirname, '../preload/index.cjs')
/** Kiểm tra bản mới lúc mở app (sau 10 giây) và mỗi 6 giờ. */
/** AI nghỉ chừng này thì đóng hai trang nổi báo dấu hiệu AI để trả RAM. */
const AI_PAGES_IDLE_MS = 60_000
const UPDATE_FIRST_CHECK_MS = 10_000
const UPDATE_INTERVAL_MS = 6 * 60 * 60 * 1000

/** Chụp ảnh tab cho MCP tối đa 5 giây. */
const SCREENSHOT_TIMEOUT_MS = 5_000

/** File proxy nhập vào tối đa 1 MB. */
const MAX_PROXY_FILE_BYTES = 1024 * 1024

/** File cookie nhập vào tối đa 2 MB. */
const MAX_COOKIE_FILE_BYTES = 2 * 1024 * 1024

function createWindow(theme: Theme, hidden: boolean): BrowserWindow {
  const win = new BrowserWindow(createMainWindowOptions(preloadFile, theme))

  // Windows tự mở app: chỉ có icon ở khay, không bật cửa sổ.
  if (!hidden) win.on('ready-to-show', () => win.show())

  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))

  win.webContents.on('will-navigate', (event, url) => {
    if (!isAppUrl(url, rendererUrl, rendererFile)) {
      event.preventDefault()
    }
  })

  if (rendererUrl) {
    void win.loadURL(rendererUrl)
  } else {
    void win.loadFile(rendererFile)
  }
  return win
}

/** Cờ của lệnh tự chạy cùng Windows (app.setLoginItemSettings). */
const STARTUP_FLAG = '--startup'
// `Tabby.exe --mcp-stdio`: chỉ làm cầu nối cho Claude Desktop, không mở cửa sổ.
const STDIO_BRIDGE = isStdioBridge(process.argv)
if (STDIO_BRIDGE) startStdioBridge()
// Chỉ một app chạy trên một thư mục dữ liệu: hai bản cùng ghi data.db và hồ sơ trình duyệt thì
// hỏng phiên đăng nhập, và bản thứ hai không chạy được MCP. Mở lần nữa thì đưa cửa sổ cũ lên.
// Cầu nối stdio không giữ khóa này (nó chạy song song với app).
const PRIMARY = STDIO_BRIDGE || app.requestSingleInstanceLock()
if (!PRIMARY) app.quit()

void app.whenReady().then(() => {
  if (STDIO_BRIDGE || !PRIMARY) return
  // Windows chỉ hiện thông báo của app có mã trùng với lối tắt do bộ cài tạo (appId, electron-builder.yml).
  app.setAppUserModelId('vn.trantrong.tabby')
  mkdirSync(app.getPath('userData'), { recursive: true })
  const dbPath = join(app.getPath('userData'), 'data.db')
  const freshInstall = !existsSync(dbPath)
  const db = openDatabase(dbPath)
  /** Ngôn ngữ giao diện do renderer báo (app:setLanguage): trang lỗi proxy, tên gợi nhớ tự điền. */
  let uiLanguage: 'vi' | 'en' = 'vi'
  const plainRepo = createRepository(db, { nicknames: () => ANIMAL_NAMES[uiLanguage] })
  // Chuông thông báo (docs/plans/chuong-thong-bao.md): ghi khi IPC (Bạn) hoặc MCP (AI) đổi dữ liệu.
  const activityLog = new ActivityLog(db, () => publishActivity())
  const activityRecorder = createActivityRecorder({ log: activityLog, repo: plainRepo })
  const repo = activityRecorder.repo
  const pageHistory = createPageHistory(db)
  const partitionCleaner = createPartitionCleaner({
    fromPartition: (partition) => session.fromPartition(partition),
    removeDir: (path) => rm(path, { recursive: true, force: true }),
    log: (message, error) => console.error(`[partitions] ${message}`, error ?? ''),
  })
  const blankSettings = new Settings(db)
  // Mở app thì hiện gì (docs/plans/khi-khoi-dong.md).
  const startup = new Startup({
    read: (key) => blankSettings.get(key),
    write: (key, value) => blankSettings.set(key, value),
    accountExists: (id) => repo.listAccounts().some((a) => a.id === id),
  })
  const cookieSessions = new WeakSet<Electron.Session>()
  /** Nghe cookie đổi ở mỗi phiên một lần, kể cả phiên chỉ được mở để nhập hay sửa cookie. */
  const watchCookies = (partition: string): Electron.Session => {
    const ses = session.fromPartition(partition)
    if (!cookieSessions.has(ses)) {
      cookieSessions.add(ses)
      ses.cookies.on('changed', () => cookieFlusher.changed(partition))
    }
    return ses
  }
  const cookieEditor = createCookieEditor({
    fromPartition: watchCookies,
  })
  const mirrorCookies = async (
    uid: string,
    records: CookieRecord[],
    site: string,
  ): Promise<void> => {
    await cookieEditor.mirror(uid, records, site)
    // Tài khoản không mở nên không có ai nghe cookie đổi: tự hẹn ghi xuống đĩa và đếm lại.
    cookieFlusher.changed(partitionFor(uid))
  }
  // Trình duyệt "Trống": chưa thuộc tài khoản nào, có partition riêng, giữ lại khi tắt app. Cũng nhớ
  // các tab đã lưu thành tài khoản khác ở trình duyệt của tài khoản.
  const blanks = new BlankBrowsers({
    read: () => blankSettings.get('blankBrowsers'),
    write: (value) =>
      value === null
        ? blankSettings.delete('blankBrowsers')
        : blankSettings.set('blankBrowsers', value),
    types: () => repo.listAccountTypes(),
    accountUid: (accountId) => repo.listAccounts().find((a) => a.id === accountId)?.uid ?? null,
    cookies: (uid) => cookieEditor.list(uid),
    mirror: (uid, records, site) => mirrorCookies(uid, records, site),
    onChanged: () => tabs.refresh(),
    newUid: randomUUID,
  })
  sweepOrphanPartitions(
    db
      .prepare('SELECT uid FROM accounts')
      .all()
      .map((row) => String(row.uid)),
    blanks.list().map((record) => record.uid),
  )
  const appName = app.getName()
  // Mặc định cho mọi trang (kể cả popup): không có "Electron/x" trong user agent.
  app.userAgentFallback = cleanUserAgent(app.userAgentFallback, appName)

  // Theme (docs/plans/theme.md): áp trước khi tạo cửa sổ để không nháy màu lúc mở.
  const themeSettings = new Settings(db)
  let showTheme: ((state: ThemeState) => void) | null = null
  const theme = new ThemeController({
    read: () => themeSettings.get('theme'),
    write: (choice) => themeSettings.set('theme', choice),
    systemDark: () => nativeTheme.shouldUseDarkColors,
    setSource: (source) => {
      nativeTheme.themeSource = source
    },
    publish: (state) => showTheme?.(state),
  })
  theme.start()
  nativeTheme.on('updated', () => theme.systemChanged())

  const startedByWindows = process.argv.includes(STARTUP_FLAG)
  const win = createWindow(theme.state().theme, startedByWindows)
  /** Đưa cửa sổ lên trước, kể cả khi đang thu xuống khay. */
  const showWindow = (): void => {
    if (win.isDestroyed()) return
    if (win.isMinimized()) win.restore()
    win.show()
    win.focus()
  }
  app.on('second-instance', showWindow)
  // Tải file: mọi tab tự lưu vào Downloads\Tabby\ (chạy từ mã nguồn thì e2e đổi được thư mục).
  const downloadsDir =
    !app.isPackaged && process.env['TABBY_E2E_DOWNLOADS_DIR']
      ? process.env['TABBY_E2E_DOWNLOADS_DIR']
      : join(app.getPath('downloads'), 'Tabby')
  const downloads = new DownloadManager({
    db,
    dir: () => downloadsDir,
    ensureDir: (dir) => mkdirSync(dir, { recursive: true }),
    exists: (path) => existsSync(path),
    accountOf: (partition) => {
      const account = repo.listAccounts().find((a) => partitionFor(a.uid) === partition)
      return account ? { id: account.id, label: accountDisplayName(account) } : null
    },
    publish: (list) => {
      if (!win.isDestroyed()) win.webContents.send(IPC_EVENTS.downloadsChanged, list)
    },
    openPath: (path) => shell.openPath(path),
    showItemInFolder: (path) => shell.showItemInFolder(path),
    log: (message, error) => console.error(`[downloads] ${message}`, error ?? ''),
  })
  const freezer = createFreezer((message, error) => console.error(`[tabs] ${message}`, error))
  // Lớp khóa tạm: trang giao diện `#lock` trong suốt, đặt trên cùng cửa sổ (trên cả trang web của
  // tab). Hộp nhập PIN nằm trong lớp này, app phía sau vẫn chạy và hiện nhưng không thao tác được.
  let overlayView: WebContentsView | null = null
  /** Toàn bộ vùng nội dung của cửa sổ (tọa độ trong cửa sổ). */
  const windowArea = (): Rect => {
    const [width = 0, height = 0] = win.getContentSize()
    return { x: 0, y: 0, width, height }
  }
  /** Phím tắt cần thấy khung app: thoát toàn màn hình, đưa con trỏ về khung app rồi báo giao diện. */
  const sendAppShortcut = (name: AppShortcut): void => {
    if (win.isDestroyed() || !security.isUnlocked()) return
    tabs.exitFullScreen()
    win.webContents.focus()
    win.webContents.send(IPC_EVENTS.shortcut, name)
  }
  /**
   * Phím tắt tab trang như Chrome, ở mọi trang của cửa sổ. Luôn chặn, kể cả khi không làm gì: Ctrl+W lọt
   * tới menu mặc định của Electron thì đóng cả app. Giao diện quyết định có làm không (đang mở hộp thoại
   * thì thôi) rồi gọi `runPageShortcut`.
   */
  const onPageShortcut = (wc: Electron.WebContents): void => {
    wc.on('before-input-event', (event, input) => {
      const action = pageShortcut(input)
      if (!action) return
      event.preventDefault()
      if (!win.isDestroyed() && security.isUnlocked())
        win.webContents.send(IPC_EVENTS.shortcut, action)
    })
  }
  onPageShortcut(win.webContents)
  // Ctrl+F đi qua menu (mục ẩn) chứ không bắt trước trang: trang có ô tìm riêng (Google Sheets) dùng
  // phím này trước, chỉ khi trang bỏ qua thì mới tới app. Popup là cửa sổ khác nên không tính.
  const menu = Menu.getApplicationMenu() ?? new Menu()
  menu.append(
    new MenuItem({
      label: 'Tabby',
      visible: false,
      submenu: [
        {
          label: 'Find',
          accelerator: 'CommandOrControl+F',
          click: (_item, window) => {
            if (window === win) sendAppShortcut('find')
          },
        },
      ],
    }),
  )
  Menu.setApplicationMenu(menu)
  const pageFinder = new PageFinder({
    publish: (result) => {
      if (!win.isDestroyed()) win.webContents.send(IPC_EVENTS.findResult, result)
    },
  })
  /** Trang giao diện của app trong một view riêng, nền trong suốt (lớp khóa, dấu hiệu AI). */
  const createOverlayPage = (
    hash: string,
    webPreferences: Electron.WebPreferences,
  ): WebContentsView => {
    const view = new WebContentsView({ webPreferences })
    view.setBackgroundColor('#00000000')
    onPageShortcut(view.webContents)
    view.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
    view.webContents.on('will-navigate', (event, url) => {
      if (!isAppUrl(url, rendererUrl, rendererFile)) event.preventDefault()
    })
    if (rendererUrl) void view.webContents.loadURL(`${rendererUrl}#${hash}`)
    else void view.webContents.loadFile(rendererFile, { hash })
    return view
  }
  const createAiPage = (part: AiOverlayPart): WebContentsView =>
    createOverlayPage(`ai-${part}`, createAiOverlayWebPreferences(preloadFile))
  const lockOverlay = new LockOverlay({
    createView: () => {
      const view = createOverlayPage('lock', createLockOverlayWebPreferences(preloadFile))
      overlayView = view
      return {
        setBounds: (rect) => view.setBounds(rect),
        focus: () => view.webContents.focus(),
        // Chờ một nhịp: lúc chuyển sang app khác, cửa sổ chưa kịp mất focus khi trang mất focus.
        onBlur: (listener) => view.webContents.on('blur', () => setTimeout(listener, 50)),
      }
    },
    addView: () => {
      if (overlayView) win.contentView.addChildView(overlayView)
    },
    removeView: () => {
      if (overlayView) win.contentView.removeChildView(overlayView)
    },
    bounds: windowArea,
    windowFocused: () => !win.isDestroyed() && win.isFocused(),
  })
  win.on('focus', () => lockOverlay.windowFocused())
  // Dấu hiệu AI (docs/plans/dau-hieu-ai.md): viền là các View màu, dòng báo và bảng nổi là hai trang giao
  // diện nhỏ nền trong suốt. Nằm trên trang web, dưới lớp khóa; chỉ tạo khi AI dùng tab lần đầu.
  const aiViews = new Map<AiLayerName, View>()
  const aiPages = (): WebContentsView[] =>
    [...aiViews.values()].filter((view) => view instanceof WebContentsView)
  const aiView = (layer: AiLayerName): View => {
    const known = aiViews.get(layer)
    if (known) return known
    let view: View
    if (layer === 'pill' || layer === 'panel') view = createAiPage(layer)
    else {
      view = new View()
      // View trơn không có lớp vẽ riêng nên bị trang web phủ mất; bật làm mờ nền thì Electron tạo lớp
      // riêng cho nó (nền đục nên không thấy mờ). scripts/e2e/dau-hieu-ai.mjs kiểm màu viền thật.
      view.setBackgroundBlur(1)
      view.setBackgroundColor(AI_COLOR)
      if (layer === 'frame') view.setBorderRadius(PAGE_RADIUS + BORDER_WIDTH.control)
    }
    aiViews.set(layer, view)
    return view
  }
  const aiOverlay = new AiOverlay({
    add: (layer) => {
      // Khung viền nằm dưới mọi trang web, chỉ thò ra quanh mép trang đang hiện.
      if (layer === 'frame') win.contentView.addChildView(aiView(layer), 0)
      else win.contentView.addChildView(aiView(layer))
      lockOverlay.raise()
    },
    remove: (layer) => win.contentView.removeChildView(aiView(layer)),
    setBounds: (layer, rect) => aiView(layer).setBounds(rect),
  })
  const aiActivity = new AiActivity({
    nameOf: (id) => {
      if (id < 0) return blanks.get(id) ? '' : null
      const account = repo.listAccounts().find((a) => a.id === id)
      return account ? accountShortName(account) : null
    },
    pageOf: (id) => tabs.activePageOf(id),
    onChanged: () => refreshAi(),
  })
  let aiSnapshot: AiActivitySnapshot = { tabs: [], shownId: null }
  // Hai trang nổi tốn khoảng 200 MB RAM: AI nghỉ đủ lâu thì đóng, lần sau tạo lại.
  let aiIdle: NodeJS.Timeout | null = null
  const closeAiPages = (): void => {
    for (const part of ['pill', 'panel'] as const) {
      const view = aiViews.get(part)
      aiViews.delete(part)
      if (view instanceof WebContentsView && !view.webContents.isDestroyed())
        view.webContents.close()
    }
  }
  // Chỉ các trang giao diện của Tabby, không duyệt mọi cửa sổ: trang ẩn đọc Muse cũng là cửa sổ.
  showTheme = (state) => {
    if (quitting || win.isDestroyed()) return
    if (process.platform !== 'darwin') win.setTitleBarOverlay(titleBarOverlay(state.theme))
    win.setBackgroundColor(WINDOW_COLORS[state.theme].background)
    const pages = overlayView ? [overlayView, ...aiPages()] : aiPages()
    for (const wc of [win.webContents, ...pages.map((view) => view.webContents)])
      if (!wc.isDestroyed()) wc.send(IPC_EVENTS.themeChanged, state)
  }
  /** Tính lại dấu hiệu AI: gọi khi AI đổi việc, đổi tab, đổi cỡ cửa sổ. */
  const refreshAi = (): void => {
    if (quitting || win.isDestroyed()) return
    const list = aiActivity.list()
    const active = tabs.activeBrowserId
    const shown =
      list.find(
        (t) => t.browserId === active && (t.stopped || t.pageId === tabs.activePageOf(t.browserId)),
      ) ?? null
    const next = { tabs: list, shownId: shown?.browserId ?? null }
    if (JSON.stringify(next) !== JSON.stringify(aiSnapshot)) {
      aiSnapshot = next
      for (const wc of [win.webContents, ...aiPages().map((view) => view.webContents)])
        if (!wc.isDestroyed()) wc.send(IPC_EVENTS.aiChanged, next)
    }
    if (list.length > 0 && aiIdle) {
      clearTimeout(aiIdle)
      aiIdle = null
    } else if (list.length === 0 && !aiIdle && aiPages().length > 0)
      aiIdle = setTimeout(() => {
        aiIdle = null
        if (!quitting && !win.isDestroyed()) closeAiPages()
      }, AI_PAGES_IDLE_MS)
    aiOverlay.update({
      window: windowArea(),
      page: tabs.visiblePage()?.area ?? null,
      mark: shown ? (shown.stopped ? 'stopped' : shown.kind) : null,
      // Video toàn màn hình của tab khác: không che.
      panel: list.length > 0 && !tabs.inFullScreen,
      rounded: !tabs.inFullScreen,
    })
  }
  // Icon loại tài khoản (favicon tự động, file tải lên); tạo sau khi có repo và notifyDataChanged.
  let typeIcons: TypeIconsSetup | null = null
  // Mức zoom trang theo tên miền (Ctrl + lăn chuột, Ctrl + =/−/0), lưu trong bảng settings.
  const zoomSettings = new Settings(db)
  const zoomStore = new ZoomStore({
    read: () => zoomSettings.get('pageZoom'),
    write: (value) =>
      value === null ? zoomSettings.delete('pageZoom') : zoomSettings.set('pageZoom', value),
  })
  // Proxy riêng từng tài khoản (tạo sau khi có kho mã hóa, xem dưới). Session của tài khoản → partition,
  // để biết popup hay yêu cầu đăng nhập proxy thuộc tài khoản nào.
  let proxyManager: ProxyManager | null = null
  let proxyStore: ProxyStore | null = null
  const sessionPartitions = new WeakMap<Electron.Session, string>()
  /** Tài khoản, hoặc trình duyệt "Trống" (id âm), có partition này. */
  const browserOf = (partition: string): { id: number } | null =>
    repo.listAccounts().find((a) => partitionFor(a.uid) === partition) ??
    blanks.list().find((record) => partitionFor(record.uid) === partition) ??
    null
  const proxyOf = (browserId: number): ProxyServer | null => {
    if (browserId > 0) return proxyStore?.forAccount(browserId) ?? null
    const proxyId = blanks.get(browserId)?.proxyId ?? null
    return proxyStore?.list().find((p) => p.id === proxyId) ?? null
  }
  // Cảnh báo "Cần xử lý" (docs/plans/canh-bao.md), tạo sau khi có proxy và kho mã hóa.
  let alerts: Alerts | null = null
  let checkAlerts: (() => void) | null = null
  let signIns: SignIns | null = null
  let proxyMonitor: ProxyMonitor | null = null
  const publishActivity = (): void => {
    if (!win.isDestroyed()) win.webContents.send(IPC_EVENTS.activityChanged)
  }
  const publishProxies = (): void => {
    // Proxy vừa kiểm tra, sửa, xóa: cảnh báo của nó có thể đã xong.
    alerts?.sync()
    if (!win.isDestroyed()) win.webContents.send(IPC_EVENTS.proxiesChanged)
  }
  const cookieReader = createCookieReader({
    fromPartition: (partition) => session.fromPartition(partition),
  })
  // Cookie của tài khoản đang mở: ghi xuống đĩa vài giây sau khi đổi (app tắt đột ngột vẫn còn đăng
  // nhập), rồi báo số cookie mới cho cột Cookie ở màn Quản lý tài khoản.
  const cookieFlusher = createCookieFlusher({
    flush: (partition) => session.fromPartition(partition).cookies.flushStore(),
    onFlushed: (partition) => {
      const blank = blanks.list().find((record) => partitionFor(record.uid) === partition)
      if (blank) {
        void blanks.sync(blank.id)
        return
      }
      const account = repo.listAccounts().find((a) => partitionFor(a.uid) === partition)
      const type = account && repo.listAccountTypes().find((t) => t.id === account.typeId)
      if (!account || !type) return
      void blanks.sync(account.id)
      void signIns?.changed(account.id)
      void cookieReader.count(account.uid, type.homeUrl).then(
        (count) => {
          if (!win.isDestroyed())
            win.webContents.send(IPC_EVENTS.cookieCountChanged, account.id, count)
        },
        () => undefined,
      )
    },
  })
  /** Lần chép cookie cuối sang tài khoản sắp mở (theo partition); trang chờ xong mới tải. */
  const lastCopies = new Map<string, Promise<void>>()
  // Lần trước tắt app khi tab đã lưu còn mở mà lần này không mở lại: chép cookie lần cuối trước khi tài
  // khoản nào được tải. `settle` gọi sau khi dựng lại phiên trước (lần mở khóa đầu).
  let settle: (() => void) | null = null
  const settled = new Promise<void>((resolve) => {
    settle = () => {
      settle = null
      void blanks.settle().then(resolve, resolve)
    }
  })
  /** Đang tắt app: đóng tab nhưng giữ trình duyệt "Trống" cho lần sau. */
  let quitting = false
  /** Cài quyền, tải file, lưu cookie cho phiên của tài khoản; gọi trước khi tạo trang nào của nó. */
  const setupPartition = (partition: string): void => {
    const ses = watchCookies(partition)
    sessionPartitions.set(ses, partition)
    setupAccountSession(ses, appName, (wc) => tabs.canGoFullScreen(wc))
    downloads.attach(ses, partition)
  }
  const tabs = new TabManager({
    zoom: zoomStore,
    prepareLoad: async (partition, wc) => {
      if (!proxyManager) throw new Error('not ready')
      await settled
      await lastCopies.get(partition)
      await proxyManager.prepare(partition, wc)
    },
    newBlank: () => blanks.create(null).id,
    blankState: (id) => blanks.state(id),
    pageSaves: (id, pages) => blanks.pageSaves(id, pages),
    savedIn: (accountId) => blanks.locate(accountId),
    onOpened: (id, resumed) => {
      const account = id > 0 ? repo.listAccounts().find((a) => a.id === id) : undefined
      if (!account) return
      void blanks.opened(id, account.typeId, resumed)
      if (blanks.locate(id) === null) return
      // Tài khoản được mở riêng: nhận cookie mới nhất từ trình duyệt đã lưu nó rồi mới tải trang.
      const partition = partitionFor(account.uid)
      const copy = blanks.detach(id).finally(() => lastCopies.delete(partition))
      lastCopies.set(partition, copy)
    },
    onClosed: (id) => {
      aiActivity.closed(id)
      if (id > 0 && !quitting) void blanks.closed(id)
      const record = id < 0 && !quitting ? blanks.get(id) : null
      if (record) void blanks.remove(id).then(() => partitionCleaner.clear([record.uid]))
    },
    failedLoadPage: (partition, code, url) => {
      const browser = PROXY_ERROR_CODES.has(code) ? browserOf(partition) : null
      const proxy = browser ? proxyOf(browser.id) : null
      if (!proxy) return loadErrorPage(url, code, uiLanguage)
      proxyManager?.failed(partition)
      proxyMonitor?.failed(proxy.id)
      publishProxies()
      return proxyErrorPage(url, proxy.name, uiLanguage)
    },
    host: {
      addView: (view) => {
        win.contentView.addChildView(view as WebContentsView)
        aiOverlay.raise()
        // Tab mở trong lúc khóa (luôn chạy, luân phiên) không được nằm trên lớp khóa.
        lockOverlay.raise()
      },
      removeView: (view) => win.contentView.removeChildView(view as WebContentsView),
      publish: (snapshot) => {
        if (!quitting) {
          for (const tab of snapshot.tabs) blanks.remember(tab.id, tab.pages, tab.activePageId)
          startup.remember(snapshot)
        }
        if (!win.isDestroyed()) win.webContents.send(IPC_EVENTS.tabsChanged, snapshot)
      },
      onLayout: () => refreshAi(),
      fullArea: windowArea,
      exitFullScreen: () => win.setFullScreen(false),
    },
    createView: (partition) => {
      setupPartition(partition)
      const view = new WebContentsView({ webPreferences: createTabWebPreferences(partition) })
      // Trang đăng nhập Google (kể cả trong popup "Đăng nhập bằng Google"): xưng Firefox.
      const guard = (wc: SignInTarget): void => {
        guardGoogleSignIn(wc, {
          osPlatform: process.platform,
          log: (message, error) => console.error(`[tabs] ${message}`, error),
        })
      }
      guard(view.webContents)
      view.webContents.on('did-create-window', (child) => {
        guard(child.webContents)
        child.webContents.on('did-create-window', (grandchild) => guard(grandchild.webContents))
      })
      onPageShortcut(view.webContents)
      // Ctrl+K khi trang web đang giữ bàn phím: mở bảng tìm nhanh của app thay vì gửi cho trang.
      view.webContents.on('before-input-event', (event, input) => {
        if (isPaletteShortcut(input)) {
          event.preventDefault()
          sendAppShortcut('palette')
        }
        // Ctrl+L / F6 / Alt+D: nhảy vào ô địa chỉ như Chrome.
        if (isAddressBarShortcut(input)) {
          event.preventDefault()
          sendAppShortcut('address')
        }
        // Ctrl + =/−/0: zoom trang đang xem (không để menu mặc định zoom giao diện app).
        const zoomAction = zoomShortcut(input)
        if (zoomAction) {
          event.preventDefault()
          tabs.zoomActive(zoomAction)
        }
      })
      return view
    },
    setFrozen: (wc, frozen) => void freezer(wc, frozen),
    resolveAccount: (accountId) => {
      if (accountId < 0) {
        const record = blanks.get(accountId)
        if (record?.typeId === null) return { uid: record.uid, homeUrl: NEW_TAB_URL }
        const type = repo.listAccountTypes().find((t) => t.id === record?.typeId)
        return record && type ? { uid: record.uid, homeUrl: type.homeUrl } : null
      }
      const account = repo.listAccounts().find((a) => a.id === accountId)
      if (!account) return null
      const type = repo.listAccountTypes().find((t) => t.id === account.typeId)
      return type ? { uid: account.uid, homeUrl: type.homeUrl } : null
    },
    // Lịch sử gợi ý và icon loại đi theo tài khoản: trình duyệt "Trống" (id âm) không có.
    onFavicon: (accountId, urls) => {
      if (accountId > 0) typeIcons?.fromPage(accountId, urls)
    },
    onVisit: (accountId, url, title) => {
      if (accountId > 0) pageHistory.record(accountId, url, title)
    },
    onTitle: (accountId, url, title) => {
      if (accountId > 0) pageHistory.setTitle(accountId, url, title)
    },
  })
  // Bảng chọn, hộp thoại che trang thì khung app chiếu trực tiếp trang đang xem (page-mirror.ts).
  const mirrorPage = createPageMirror({
    shellFrame: () => (win.isDestroyed() ? null : win.webContents.mainFrame),
    pageFrame: () => tabs.activeWebContents()?.mainFrame ?? null,
  })
  win.webContents.session.setDisplayMediaRequestHandler((request, callback) => {
    // null: Electron từ chối yêu cầu.
    callback(mirrorPage(request))
  })
  // Vùng nội dung đổi cỡ, kể cả khi chỉ thanh menu ẩn đi (lúc đó cửa sổ không phát 'resize').
  win.contentView.on('bounds-changed', () => {
    tabs.windowResized()
    lockOverlay.resize()
    refreshAi()
  })
  // Ctrl + =/−/0 khi giao diện app đang giữ bàn phím (ô địa chỉ...): zoom trang đang xem như
  // Chrome, không để menu mặc định của Electron zoom cả giao diện app.
  win.webContents.on('before-input-event', (event, input) => {
    const zoomAction = zoomShortcut(input)
    if (zoomAction) {
      event.preventDefault()
      tabs.zoomActive(zoomAction)
    }
  })
  const recorder = new MetricsRecorder({
    collect: () => {
      const labels = new Map(repo.listAccounts().map((a) => [a.id, accountDisplayName(a)]))
      return buildSample({
        now: new Date(),
        processes: app.getAppMetrics(),
        tabs: tabs.processes().map((t) => ({
          ...t,
          label:
            labels.get(t.accountId) ??
            (t.accountId < 0 ? (uiLanguage === 'vi' ? 'Trống' : 'Empty') : ''),
        })),
        freeSystemKB: Math.round(freemem() / 1024),
        totalSystemKB: Math.round(totalmem() / 1024),
        ramCapKB: lifecycle.capKB(),
        rotating: lifecycle.rotating(),
      })
    },
    publish: (sample) => {
      if (!win.isDestroyed()) win.webContents.send(IPC_EVENTS.metricsSample, sample)
    },
  })
  const metrics = {
    latest: () => recorder.latest(),
    exportCsv: async (): Promise<string | null> => {
      const stamp = new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')
      const result = await dialog.showSaveDialog(win, {
        defaultPath: join(app.getPath('documents'), `tabby-ram-${stamp}.csv`),
        filters: [{ name: 'CSV', extensions: ['csv'] }],
      })
      if (result.canceled || !result.filePath) return null
      writeFileSync(result.filePath, toCsv(recorder.history()), 'utf8')
      return result.filePath
    },
  }
  const audit = new AuditLog(db)
  // Nhật ký MCP chỉ giữ 90 ngày: dọn lúc mở app và mỗi ngày.
  const pruneAudit = (): void => {
    try {
      audit.prune()
      activityLog.prune()
    } catch (err) {
      console.error('[mcp] audit prune failed', err)
    }
  }
  pruneAudit()
  setInterval(pruneAudit, AUDIT_PRUNE_INTERVAL_MS).unref()
  const approvals = new ApprovalQueue(async (message, signal) => {
    if (win.isDestroyed()) return false
    if (win.isMinimized()) win.restore()
    win.focus()
    const { response } = await dialog.showMessageBox(win, {
      type: 'warning',
      title: 'Tabby – MCP',
      message,
      detail: 'Không bấm trong 60 giây thì coi như Từ chối.',
      buttons: ['Từ chối', 'Cho phép'],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
      signal,
    })
    return response === 1
  })
  const notifyDataChanged = (): void => {
    if (!win.isDestroyed()) win.webContents.send(IPC_EVENTS.dataChanged)
  }
  typeIcons = setupTypeIcons(win, repo, notifyDataChanged)
  typeIcons.fillMissing()
  const settings = new Settings(db)
  // Chỉ khi chạy từ mã nguồn (e2e): rút ngắn "phút", chu kỳ kiểm tra và RAM máy để thử nhanh.
  const e2e = (name: string): number | undefined => {
    const v = Number(process.env[name])
    return !app.isPackaged && Number.isFinite(v) && v > 0 ? v : undefined
  }
  const e2eTotalKB = e2e('TABBY_E2E_TOTAL_MB')
  const lifecycle = new TabLifecycle({
    tabs,
    accounts: () => repo.listAccounts(),
    settings: () => readLifecycleSettings((key) => settings.get(key)),
    memory: () => {
      const processes = app.getAppMetrics()
      return {
        appMemoryKB: processes.reduce((sum, p) => sum + p.memory.workingSetSize, 0),
        byPid: new Map(processes.map((p) => [p.pid, p.memory.workingSetSize])),
      }
    },
    totalSystemKB: () =>
      e2eTotalKB !== undefined ? e2eTotalKB * 1024 : Math.round(totalmem() / 1024),
    minuteMs: e2e('TABBY_E2E_MINUTE_MS'),
    tickMs: e2e('TABBY_E2E_TICK_MS'),
  })
  // Không dùng mã PIN: Windows giữ khóa dữ liệu (safeStorage = DPAPI theo tài khoản Windows).
  // TABBY_E2E_FORCE_PIN=1 (chỉ khi chưa đóng gói): cài mới vẫn đặt PIN như trước 2026-12-21.
  const forcePin = !app.isPackaged && process.env['TABBY_E2E_FORCE_PIN'] === '1'
  // E2e trên Linux không có kho khóa của hệ thống (basic_text): cho phép để thử luồng không PIN.
  if (!app.isPackaged && process.env['TABBY_E2E_PLAIN_OS_KEY'] === '1')
    safeStorage.setUsePlainTextEncryption(true)
  const vault = new Vault(settings, {
    osBox: {
      available: () => !forcePin && safeStorage.isEncryptionAvailable(),
      encrypt: (plain) => safeStorage.encryptString(plain.toString('base64')),
      decrypt: (blob) => Buffer.from(safeStorage.decryptString(blob), 'base64'),
    },
  })
  addProxyColumnOnce(
    (key) => settings.get(key),
    (key, value) => settings.set(key, value),
  )
  addMcpColumnOnce(
    (key) => settings.get(key),
    (key, value) => settings.set(key, value),
  )
  addCreatedColumnOnce(
    (key) => settings.get(key),
    (key, value) => settings.set(key, value),
  )
  addMuseColumnsOnce(
    (key) => settings.get(key),
    (key, value) => settings.set(key, value),
  )
  proxyStore = new ProxyStore(db, vault)
  const proxies = proxyStore
  const manager = new ProxyManager({
    store: {
      forAccount: proxyOf,
      withSecret: (id) => proxies.withSecret(id),
      accountIds: (id) => [...proxies.accountIds(id), ...blanks.usingProxy(id)],
      markBad: (id) => proxies.markBad(id),
    },
    accountOf: browserOf,
    partitionOf: (accountId) => {
      const blank = blanks.get(accountId)
      if (blank) return partitionFor(blank.uid)
      const account = repo.listAccounts().find((a) => a.id === accountId)
      return account ? partitionFor(account.uid) : null
    },
    session: (partition) => session.fromPartition(partition),
    reloadAccount: (accountId) => tabs.reloadAll(accountId),
    webContentsOf: (accountId) => tabs.allWebContents(accountId),
    log: (message, error) => console.error(`[proxy] ${message}`, error ?? ''),
  })
  proxyManager = manager
  // Proxy đòi đăng nhập: chỉ điền cho đúng proxy của tài khoản sở hữu trang (src/main/proxies.ts).
  app.on('login', (event, webContents, _details, authInfo, callback) => {
    if (!authInfo.isProxy || !webContents) return
    const partition = sessionPartitions.get(webContents.session)
    if (!partition) return
    event.preventDefault()
    const creds = manager.credentials(partition, authInfo)
    if (creds) callback(creds.username, creds.password)
    else callback()
  })
  // Popup của tài khoản có proxy: WebRTC cũng chỉ đi qua proxy.
  app.on('web-contents-created', (_event, wc) => {
    const partition = sessionPartitions.get(wc.session)
    if (partition && manager.isProxied(partition))
      wc.setWebRTCIPHandlingPolicy('disable_non_proxied_udp')
  })
  const checkProxy = createProxyChecker({
    echoUrl:
      !app.isPackaged && process.env['TABBY_E2E_PROXY_ECHO_URL']
        ? process.env['TABBY_E2E_PROXY_ECHO_URL']
        : undefined,
  })
  const clipboardGuard = new ClipboardGuard(clipboard)
  /** Phiên của tài khoản hoặc trình duyệt "Trống" (id âm). */
  const uidOf = (browserId: number): string => {
    const found =
      browserId < 0 ? blanks.get(browserId) : repo.listAccounts().find((a) => a.id === browserId)
    if (!found) throw new NotFoundError()
    return found.uid
  }
  /** Phiên và trang chủ của tài khoản (nút chép ở cột Cookie chỉ lấy cookie của trang chủ). */
  const homeOf = (accountId: number): { uid: string; homeUrl: string } => {
    const account = repo.listAccounts().find((a) => a.id === accountId)
    const type = account && repo.listAccountTypes().find((t) => t.id === account.typeId)
    if (!account || !type) throw new NotFoundError()
    return { uid: account.uid, homeUrl: type.homeUrl }
  }
  /** Hộp chọn file cookie (≤ 2 MB); null nếu hủy. */
  const readCookieFile = async (): Promise<CookieRecord[] | null> => {
    const result = await dialog.showOpenDialog(win, {
      properties: ['openFile'],
      filters: [{ name: 'Cookie (JSON, cookies.txt)', extensions: ['json', 'txt'] }],
    })
    const path = result.filePaths[0]
    if (result.canceled || !path) return null
    if ((await stat(path)).size > MAX_COOKIE_FILE_BYTES)
      throw new ValidationError('file', 'must be at most 2 MB')
    return parseCookieImport(await readFile(path, 'utf8'))
  }
  /** Hộp lưu file rồi mới đọc cookie và ghi; trả số cookie, null nếu hủy. */
  const saveCookieFile = async (
    name: string,
    format: CookieExportFormat,
    read: () => Promise<{ text: string; count: number }>,
  ): Promise<number | null> => {
    const ext = format === 'json' ? 'json' : 'txt'
    const result = await dialog.showSaveDialog(win, {
      defaultPath: join(app.getPath('documents'), `${name}.${ext}`),
      filters: [{ name: format === 'json' ? 'JSON' : 'Text', extensions: [ext] }],
    })
    if (result.canceled || !result.filePath) return null
    const { text, count } = await read()
    await writeFile(result.filePath, text, 'utf8')
    return count
  }
  // Cầu nối MCP nằm ngoài thư mục cài để bộ cài cập nhật không đóng nó (docs/plans/cau-noi-mcp-rieng.md).
  const standaloneBridge = app.isPackaged
    ? installBridge(
        join(process.resourcesPath, 'tabby-mcp.exe'),
        join(app.getPath('userData'), 'mcp'),
      )
    : null
  const mcp = new McpController({
    settings,
    bridge: bridgeCommand(standaloneBridge),
    box: vault,
    start: (port, getToken) =>
      startMcpHttp({
        port,
        getToken,
        buildServer: (client) => {
          const server = newMcpServer(app.getVersion())
          registerTools(server, toolDeps, (r) => audit.record(r), client, notifyDataChanged)
          return server
        },
      }),
  })
  const mcpSettings = {
    status: () => mcp.status(),
    setEnabled: (enabled: boolean) => mcp.setEnabled(enabled),
    setPort: (port: number) => mcp.setPort(port),
    regenerateToken: () => mcp.regenerateToken(),
    audit: (limit: number) => audit.list(limit),
  }
  // Ảnh nền mờ của màn khóa: chụp khung app + trang đang xem lúc khóa, thu nhỏ 1/4, JPEG,
  // chỉ trong bộ nhớ; xóa khi mở khóa (lock-snapshot.ts).
  const lockSnapshot = new LockSnapshotStore({
    captureShell: async () => {
      if (win.isDestroyed() || !win.isVisible() || win.isMinimized()) return null
      return smallJpeg(await win.webContents.capturePage())
    },
    capturePage: async () => {
      const page = tabs.visiblePage()
      if (!page) return null
      const dataUrl = smallJpeg(await page.webContents.capturePage())
      return dataUrl ? { dataUrl, bounds: page.area } : null
    },
  })
  // Phiên nhập tài khoản giữ mật khẩu chữ thường: khóa app thì bỏ hết.
  let accountImporter: AccountImporter | null = null
  const accountSecrets = new AccountSecrets(db, vault)
  const security = new Security({
    vault,
    settings,
    secrets: accountSecrets,
    repo,
    clipboard: clipboardGuard,
    idleSeconds: () => powerMonitor.getSystemIdleTime(),
    publish: (status) => {
      if (!win.isDestroyed()) win.webContents.send(IPC_EVENTS.vaultChanged, status)
      if (overlayView && !overlayView.webContents.isDestroyed())
        overlayView.webContents.send(IPC_EVENTS.vaultChanged, status)
    },
    onUnlocked: async () => {
      lockOverlay.hide()
      lockSnapshot.clear()
      // Lần mở khóa đầu: dựng lại trình duyệt "Trống" và phiên trước hoặc tài khoản chọn sẵn. Tài khoản
      // "luôn chạy" mở sẵn ở nền (đã mở rồi thì thôi).
      const keepNewTabs = startup.choice().startupMode === 'continue'
      for (const { id, uid, typeId, pages } of blanks.list())
        // Tab mới chưa dùng (còn ở Google) chỉ mở lại khi tiếp tục như lần trước.
        if (
          pages.length === 0 ||
          (!keepNewTabs && typeId === null && pages.every((page) => isGoogleSearch(page.url)))
        )
          void blanks.remove(id).then(() => partitionCleaner.clear([uid]))
      try {
        lifecycle.openAlwaysOn(startup.start(tabs, blanks.list()))
      } finally {
        settle?.()
      }
      checkAlerts?.()
      await mcp.unlocked()
    },
    // Tab vẫn chạy (nhận tin nhắn) và vẫn hiện; lớp khóa phủ lên trên cùng (chủ dự án, 2026-12-20).
    // BLUR_BEHIND_LOCK (đang tắt): chụp ảnh app trước (tối đa 300 ms) để lớp khóa vẽ ảnh mờ.
    onLocked: () => {
      accountImporter?.discardAll()
      cookieEditor.forgetRemoved()
      if (!BLUR_BEHIND_LOCK) {
        lockOverlay.show()
        return
      }
      void lockSnapshot.capture().finally(() => {
        if (!security.isUnlocked()) lockOverlay.show()
      })
    },
    lockSnapshot: () => lockSnapshot.get(),
    clearSecrets: () => clearAllSecrets(db, (key) => settings.delete(key)),
  })
  security.start()
  // Khóa Windows (Win+L) hoặc máy ngủ thì khóa app luôn.
  powerMonitor.on('lock-screen', () => security.lock())
  powerMonitor.on('suspend', () => security.lock())
  const updates = setupUpdates(win)
  const whatsNew = new WhatsNewStore({
    current: app.getVersion(),
    freshInstall,
    // Bản cài: file đi kèm (extraResources). Chạy dev: file trong repo.
    readNotes: () => {
      const file = app.isPackaged
        ? join(process.resourcesPath, 'RELEASE_NOTES.md')
        : join(app.getAppPath(), 'RELEASE_NOTES.md')
      return existsSync(file) ? readFileSync(file, 'utf8') : null
    },
    settings,
  })
  accountImporter = createAccountImporter({
    listTypes: () => repo.listAccountTypes(),
    listAccounts: () => repo.listAccounts(),
    readCookies: async (uid) =>
      (await session.fromPartition(partitionFor(uid)).cookies.get({})).map((c) => ({
        name: c.name,
        value: c.value,
        domain: c.domain ?? '',
      })),
    createAccount: (input) => repo.createAccount(input),
    setPassword: (accountId, password) => {
      security.setSecrets(accountId, { password })
    },
    discardAccount: (accountId) => {
      plainRepo.removeAccount(accountId)
      plainRepo.purgeAccounts([accountId])
      activityLog.forget(accountId)
    },
    importCookies: (uid, records) => cookieEditor.importRecords(uid, records),
    readImportFile: async () => {
      const result = await dialog.showOpenDialog(win, {
        properties: ['openFile'],
        filters: [{ name: 'CSV, TSV', extensions: ['csv', 'tsv', 'txt'] }],
      })
      const path = result.filePaths[0]
      if (result.canceled || !path) return null
      if ((await stat(path)).size > MAX_IMPORT_FILE_BYTES)
        throw new ValidationError('file', 'must be at most 20 MB')
      return readFile(path, 'utf8')
    },
    saveSampleFile: async (text) => {
      const name =
        uiLanguage === 'vi' ? 'tabby-mau-nhap-tai-khoan.csv' : 'tabby-account-import-sample.csv'
      const result = await dialog.showSaveDialog(win, {
        defaultPath: join(app.getPath('documents'), name),
        filters: [{ name: 'CSV', extensions: ['csv'] }],
      })
      if (result.canceled || !result.filePath) return false
      await writeFile(result.filePath, text, 'utf8')
      return true
    },
    // Dòng lỗi có mật khẩu: chép như bí mật, tự xóa sau 30 giây (như chép mật khẩu).
    writeClipboard: (text) => clipboardGuard.copy(text),
    // Cookie của dòng: như hộp Cookie của tài khoản, clipboard không tự xóa.
    copyCookieText: (text) => clipboard.writeText(text),
    readCookieFile,
    saveCookieFile,
    language: () => uiLanguage,
    newSessionId: () => randomUUID(),
    changed: () => notifyDataChanged(),
  })
  // Dùng chung cho giao diện (IPC) và AI (MCP).
  const lifecycleController: LifecycleController = {
    get: () => readLifecycleSettings((key) => settings.get(key)),
    set: (value) => {
      writeLifecycleSettings((key, v) => settings.set(key, v), value)
      return readLifecycleSettings((key) => settings.get(key))
    },
    accountChanged: (account) => {
      if (account.alwaysOn) tabs.ensureRunning(account.id)
    },
  }
  const plainProxyService = createProxyService({
    store: proxies,
    manager,
    dropFromBlanks: (ids) => {
      const changed = blanks.dropProxies(ids)
      if (changed.length > 0) tabs.refresh()
      return changed
    },
    check: checkProxy,
    failed: (id) => proxyMonitor?.failed(id),
    readImportFile: async () => {
      const result = await dialog.showOpenDialog(win, {
        properties: ['openFile'],
        filters: [{ name: 'Proxy (.txt)', extensions: ['txt', 'csv', 'list'] }],
      })
      const path = result.filePaths[0]
      if (result.canceled || !path) return null
      if ((await stat(path)).size > MAX_PROXY_FILE_BYTES)
        throw new ValidationError('file', 'must be at most 1 MB')
      return readFile(path, 'utf8')
    },
    writeExportFile: async (text) => {
      const stamp = new Date().toISOString().slice(0, 10)
      const result = await dialog.showSaveDialog(win, {
        defaultPath: join(app.getPath('documents'), `tabby-proxy-${stamp}.txt`),
        filters: [{ name: 'Text', extensions: ['txt'] }],
      })
      if (result.canceled || !result.filePath) return false
      await writeFile(result.filePath, text, { encoding: 'utf8', mode: 0o600 })
      return true
    },
    verifyPin: (pin) => security.verifyPin(pin),
    retryAfterMs: () => vault.retryAfterMs(),
    publish: publishProxies,
  })
  const proxyService = activityRecorder.proxies(plainProxyService)
  // Lưu trang đang xem của trình duyệt bất kỳ thành tài khoản (docs/plans/luu-tai-khoan-moi-tab.md).
  const saveAccount = new SaveAccount({
    page: (browserId, pageId) => {
      const tab = tabs.snapshot().tabs.find((t) => t.id === browserId)
      const page = tab?.pages.find((p) => p.id === pageId)
      if (!tab || !page) return null
      const account = repo.listAccounts().find((a) => a.id === browserId)
      const uid = account?.uid ?? blanks.get(browserId)?.uid
      if (uid === undefined) return null
      return {
        uid,
        url: page.url,
        save: tab.pageSaves[pageId] ?? { kind: 'none' },
        browserTypeId: account?.typeId ?? null,
        others: tab.pages.filter((p) => p.id !== pageId).map((p) => p.url),
        proxyId: account ? account.proxyId : (tab.blank?.proxyId ?? null),
      }
    },
    types: () => repo.listAccountTypes(),
    accounts: (typeId) => repo.listAccounts(typeId),
    isOpen: (accountId) => tabs.has(accountId),
    detach: (accountId) => blanks.detach(accountId),
    reload: (accountId) => {
      tabs.reloadAll(accountId)
      // Trang tải lại ở nền giành con trỏ bàn phím: trả về trang đang xem.
      const pages = tabs.snapshot().tabs.find((t) => t.id === accountId)?.pages ?? []
      for (const { id } of pages) {
        const wc = tabs.pageWebContents(accountId, id)
        if (!wc) continue
        const giveBack = (): void => {
          setImmediate(() => {
            const viewed = tabs.activeBrowserId
            if (viewed !== null && viewed !== accountId) tabs.webContentsOf(viewed).focus()
          })
        }
        wc.on('focus', giveBack)
        wc.once('did-navigate', () => wc.removeListener('focus', giveBack))
      }
    },
    cookies: (uid) => cookieEditor.list(uid),
    signIn: (browserId, pageId, homeUrl, cookies) =>
      saveSignIn(homeUrl, cookies, Date.now(), () => {
        const wc = tabs.pageWebContents(browserId, pageId)
        return wc ? lookAtPage(wc) : Promise.resolve('unknown')
      }),
    cookiesSuffice,
    createType: (input) => repo.createAccountType(input),
    createAccount: (typeId, proxyId) => {
      const account = repo.createAccount({ typeId })
      // Tài khoản đi tiếp bằng đúng proxy đã dùng để đăng nhập.
      if (proxyId !== null) {
        repo.updateAccounts([account.id], { proxyId })
        publishProxies()
      }
      return account.id
    },
    link: (browserId, pageId, typeId, accountId, once) =>
      blanks.link(browserId, pageId, typeId, accountId, once),
    mirror: mirrorCookies,
    move: (browserId, pageId, accountId, url) =>
      tabs.moveToAccount(browserId, pageId, accountId, url),
  })
  const blankController: BlankController = {
    open: (typeId) => {
      if (!repo.listAccountTypes().some((t) => t.id === typeId)) throw new NotFoundError()
      const { id } = blanks.create(typeId)
      tabs.open(id)
      return id
    },
    check: (browserId, pageId, target) => saveAccount.check(browserId, pageId, target),
    save: async (browserId, pageId, target, answers) => {
      const result = await saveAccount.save(browserId, pageId, target, answers)
      tabs.refresh()
      return result
    },
    setProxy: async (browserId, proxyId) => {
      if (!blanks.get(browserId)) throw new NotFoundError()
      if (proxyId !== null) proxies.get(proxyId)
      if (!blanks.setProxy(browserId, proxyId)) return
      tabs.refresh()
      await manager.accountsChanged([browserId])
    },
  }
  // Theo dõi tài khoản Muse (docs/plans/theo-doi-muse.md): đọc ở một cửa sổ không hiện.
  const museOpen = new Set<() => void>()
  const museAccounts = (): { id: number; state: MuseAccountState }[] => {
    const muse = new Set(
      repo
        .listAccountTypes()
        .filter((t) => isMuseUrl(t.homeUrl))
        .map((t) => t.id),
    )
    const states = new Map(tabs.snapshot().tabs.map((t) => [t.id, t.status]))
    const names = { active: 'viewing', running: 'running', sleeping: 'sleeping' } as const
    return repo
      .listAccounts()
      .filter((a) => muse.has(a.typeId))
      .map((a) => {
        const status = states.get(blanks.locate(a.id)?.browserId ?? a.id)
        // Chưa mở, hoặc tab đã đóng để trả RAM.
        const closed = status === undefined || status === 'unloaded'
        return { id: a.id, state: closed ? 'closed' : names[status] }
      })
  }
  const museReader = new MuseReader({
    open: async (accountId) => {
      // Tài khoản đang mở trong trình duyệt "Trống": phiên đăng nhập mới nhất nằm ở đó.
      const uid = uidOf(blanks.locate(accountId)?.browserId ?? accountId)
      const partition = partitionFor(uid)
      setupPartition(partition)
      // Cửa sổ không bao giờ hiện, vẽ vào bộ nhớ: WebContentsView không gắn vào đâu thì không được vẽ.
      const hidden = new BrowserWindow({
        show: false,
        width: 1280,
        height: 900,
        webPreferences: createHiddenPageWebPreferences(partition),
      })
      const wc = hidden.webContents
      const close = (): void => {
        museOpen.delete(close)
        if (!hidden.isDestroyed()) hidden.destroy()
      }
      museOpen.add(close)
      try {
        secureWebContents(wc, partition)
        wc.setWindowOpenHandler(() => ({ action: 'deny' }))
        wc.setAudioMuted(true)
        wc.setFrameRate(HIDDEN_FRAME_RATE)
        await lastCopies.get(partition)
        await manager.prepare(partition, wc)
        return { page: wc, close }
      } catch (err) {
        close()
        throw err
      }
    },
  })
  const muse = new MuseWatcher({
    store: new MuseStore(db),
    accounts: museAccounts,
    locked: () => !security.isUnlocked(),
    read: (accountId, ask) => museReader.read(accountId, ask),
    publish: (usage) => {
      if (!win.isDestroyed()) win.webContents.send(IPC_EVENTS.museChanged, usage)
    },
  })
  // Cảnh báo "Cần xử lý" (docs/plans/canh-bao.md): proxy lỗi, proxy hết hạn, tài khoản bị đăng xuất.
  const alertStore = new AlertStore(db, () => {
    if (!win.isDestroyed()) win.webContents.send(IPC_EVENTS.alertsChanged)
  })
  const openBrowsers = (): Set<number> =>
    new Set(
      tabs
        .snapshot()
        .tabs.filter((t) => t.status !== 'unloaded')
        .map((t) => t.id),
    )
  const signInWatch = new SignIns({
    db,
    accounts: () => {
      const homes = new Map(repo.listAccountTypes().map((t) => [t.id, t.homeUrl]))
      const open = openBrowsers()
      return repo.listAccounts().map((a) => ({
        id: a.id,
        uid: a.uid,
        homeUrl: homes.get(a.typeId) ?? '',
        open: open.has(a.id),
      }))
    },
    cookies: (uid, url) => session.fromPartition(partitionFor(uid)).cookies.get({ url }),
    locked: () => !security.isUnlocked(),
    signedIn: (id) => alertCenter.signedIn(id),
    signedOut: (id) => alertCenter.signedOut(id),
  })
  signIns = signInWatch
  const alertToasts = (): boolean => settings.get('alertToasts') !== '0'
  /** Giữ thông báo đang hiện: bị dọn khỏi bộ nhớ thì bấm vào không còn tác dụng. */
  const shownToasts = new Set<Notification>()
  // Khay hệ thống (docs/plans/khay-he-thong.md): X thu xuống khay, thoát hẳn ở menu của icon.
  const notifyTray = (kind: TrayNotice): void => {
    if (quitting || !Notification.isSupported()) return
    const toast = new Notification(trayNotice(kind, uiLanguage))
    shownToasts.add(toast)
    toast.on('close', () => shownToasts.delete(toast))
    toast.on('click', () => {
      shownToasts.delete(toast)
      showWindow()
    })
    toast.show()
  }
  const loginItem = { path: process.execPath, args: [STARTUP_FLAG] }
  const background = new BackgroundMode({
    read: (key) => settings.get(key),
    write: (key, value) => settings.set(key, value),
    notify: notifyTray,
    startup,
    loginItem: {
      get: () => {
        // Chạy từ mã nguồn thì execPath là Electron, không phải Tabby.
        if (!app.isPackaged || process.platform !== 'win32') return null
        const item = app.getLoginItemSettings(loginItem)
        // Tắt trong Task Manager: khóa vẫn còn nhưng Windows không chạy.
        return item.openAtLogin && item.executableWillLaunchAtLogin
      },
      set: (enabled) => app.setLoginItemSettings({ ...loginItem, openAtLogin: enabled, enabled }),
    },
  })
  // Thoát thật (menu khay, cài bản mới, Windows tắt máy): X không được giữ app lại.
  app.on('before-quit', () => background.allowQuit())
  win.on('session-end', () => {
    background.allowQuit()
    startup.flush()
  })
  const trayActions: Record<TrayAction, () => void> = {
    open: showWindow,
    lock: () => security.lock(),
    update: () => updates.install(),
    quit: () => app.quit(),
  }
  const tray = new Tray(nativeImage.createFromPath(trayIcon))
  tray.setToolTip('Tabby')
  tray.on('click', showWindow)
  tray.on('right-click', () => {
    const update = updates.state()
    const items = trayMenu(
      {
        canLock: security.isUnlocked() && vault.usesPin(),
        updateVersion: update.status === 'downloaded' ? update.version : null,
      },
      uiLanguage,
    )
    tray.popUpContextMenu(
      Menu.buildFromTemplate(
        items.map((item) =>
          item === 'separator'
            ? { type: 'separator' }
            : { label: item.label, click: trayActions[item.action] },
        ),
      ),
    )
  })
  const alertCenter = new Alerts({
    store: alertStore,
    proxies: () => proxies.list(),
    blankUses: (id) => blanks.usingProxy(id).length,
    accounts: () => repo.listAccounts(),
    types: () => repo.listAccountTypes(),
    signInsKnown: () => signInWatch.known(),
    locked: () => !security.isUnlocked(),
    toast: (items) => {
      if (quitting || !alertToasts() || !Notification.isSupported()) return
      const toast = new Notification(alertToast(items, uiLanguage, new Date()))
      const only = items.length === 1 ? items[0]! : null
      shownToasts.add(toast)
      toast.on('close', () => shownToasts.delete(toast))
      toast.on('click', () => {
        shownToasts.delete(toast)
        if (win.isDestroyed()) return
        showWindow()
        win.webContents.send(
          IPC_EVENTS.alertsOpen,
          only && { kind: only.kind, targetId: only.targetId },
        )
      })
      toast.show()
    },
  })
  alerts = alertCenter
  const monitor = new ProxyMonitor({
    watched: () => [
      ...[...openBrowsers()].flatMap((id) => proxyOf(id)?.id ?? []),
      ...alertStore.ids('proxyDown'),
    ],
    probe: async (id) => {
      const proxy = proxies.withSecret(id)
      return proxy && checkProxy(proxy)
    },
    record: (id, result) => {
      if (!proxies.list().some((p) => p.id === id)) return
      proxies.recordCheck(id, result)
      publishProxies()
    },
    online: async () => net.isOnline() && (await checkProxy.direct()),
    locked: () => !security.isUnlocked(),
    down: (id) => alertCenter.proxyDown(id),
  })
  proxyMonitor = monitor
  checkAlerts = () => {
    alertCenter.sync()
    signInWatch.tick()
    monitor.tick()
  }
  const toolDeps: ToolDeps = {
    activity: aiActivity,
    repo,
    tabs,
    readText: async (accountId) => {
      // World riêng: script của trang không chặn hay sửa được kết quả.
      const r: unknown = await tabs
        .webContentsOf(accountId)
        .executeJavaScriptInIsolatedWorld(1001, [
          {
            code: '({ url: location.href, title: document.title, text: document.body ? document.body.innerText : "" })',
          },
        ])
      const o = (r ?? {}) as Record<string, unknown>
      const str = (v: unknown): string => (typeof v === 'string' ? v : '')
      return { url: str(o.url), title: str(o.title), text: str(o.text) }
    },
    screenshot: async (accountId, size) => {
      // Tab ẩn: chụp mà vẫn giữ trang ở trạng thái ẩn (trang không thấy visibilitychange).
      // Giới hạn thời gian để một trang treo không giữ lệnh MCP mãi.
      let img = await tabs.capture(accountId, (wc, hidden) =>
        withTimeout(
          wc.capturePage(undefined, hidden ? { stayHidden: true, stayAwake: true } : undefined),
          SCREENSHOT_TIMEOUT_MS,
          'could not capture the tab in time',
        ),
      )
      if (img.isEmpty()) throw new Error('could not capture the tab')
      const maxWidth = size === 'full' ? 1280 : 800
      if (img.getSize().width > maxWidth) img = img.resize({ width: maxWidth })
      return img.toJPEG(size === 'full' ? 80 : 60).toString('base64')
    },
    metrics: () => recorder.latest(),
    approve: (message) => approvals.request(message),
    isLocked: () => !security.isUnlocked(),
    page: new PageControl({
      target: (accountId) => tabs.webContentsOf(accountId),
      uploadRoot: () => {
        mkdirSync(downloadsDir, { recursive: true })
        return downloadsDir
      },
      fs: { realpath, stat },
    }),
    downloads: () => downloads.list(),
    history: {
      list: (query) => activityLog.list(query),
      asAi: (fn) => activityRecorder.runAs('ai', fn),
    },
    alerts: () => alertCenter.page().items,
    manage: {
      updateAccounts: (ids, patch) => {
        const changed = repo.updateAccounts(ids, patch)
        for (const account of changed) lifecycleController.accountChanged(account)
        if (patch.proxyId !== undefined)
          void proxyService.accountsChanged(changed.map((account) => account.id))
        return changed
      },
      refreshTypeIcon: (typeId) => typeIcons?.refresh(typeId),
      setSecrets: (accountId, patch) => {
        security.setSecrets(accountId, patch)
        activityRecorder.secretsChanged(accountId, patch)
      },
      importCookies: async (browserId, records) => {
        const result = await cookieEditor.importRecords(uidOf(browserId), records)
        activityRecorder.cookiesChanged(browserId, 'create', result.imported)
        return result
      },
      clearCookies: async (browserId) => {
        const uid = uidOf(browserId)
        const count = await cookieEditor.remove(uid, await cookieEditor.list(uid))
        // Không để lại bản hoàn tác: người dùng không thấy lần xóa này ở hộp Cookie.
        cookieEditor.forgetRemoved()
        activityRecorder.cookiesChanged(browserId, 'delete', count)
        return count
      },
      openBlank: (typeId) => blankController.open(typeId),
      openNewTab: (beside) => tabs.openNewTab(beside),
      renameBrowser: (browserId, name) => tabs.renameBrowser(browserId, name),
      checkSave: (browserId, pageId, target) => blankController.check(browserId, pageId, target),
      savePage: (browserId, pageId, target, answers) =>
        blankController.save(browserId, pageId, target, answers),
      setBlankProxy: (browserId, proxyId) => blankController.setProxy(browserId, proxyId),
      proxies: proxyService,
      muse,
      clearSiteData: (uids) => partitionCleaner.clear(uids),
      downloads,
      tabSettings: lifecycleController,
      theme,
      app: () => ({ version: app.getVersion(), update: updates.state() }),
      background,
    },
  }
  registerIpc(ipcMain, {
    repo,
    isTrustedUrl: (url) => isAppUrl(url, rendererUrl, rendererFile),
    tabs,
    metrics,
    mcp: mcpSettings,
    updates: {
      state: () => updates.state(),
      download: () => updates.download(),
      install: () => updates.install(),
      whatsNew: () => whatsNew.pending(),
      dismissWhatsNew: () => whatsNew.dismiss(),
      check: async () => {
        await updates.check()
        return updates.state()
      },
      version: () => app.getVersion(),
      setLanguage: (lang) => {
        uiLanguage = lang
        // Tài khoản cũ còn trống tên gợi nhớ: điền một lần, bằng ngôn ngữ của app.
        if (repo.fillNicknames() > 0) notifyDataChanged()
      },
    },
    security,
    partitions: partitionCleaner,
    lifecycle: lifecycleController,
    downloads,
    typeIcons: {
      pickFile: () => (typeIcons ? typeIcons.pickFile() : Promise.resolve(null)),
      refresh: (typeId) => typeIcons?.refresh(typeId),
    },
    columns: {
      get: () => readAccountColumns((key) => settings.get(key)),
      set: (keys) => writeAccountColumns((key, v) => settings.set(key, v), keys),
    },
    cookies: activityRecorder.cookies({
      counts: async (typeId) => {
        const type = repo.listAccountTypes().find((t) => t.id === typeId)
        if (!type) throw new NotFoundError()
        const out: Record<number, number> = {}
        await Promise.all(
          repo.listAccounts(typeId).map(async (account) => {
            out[account.id] = await cookieReader.count(account.uid, type.homeUrl).catch(() => 0)
          }),
        )
        return out
      },
      copy: async (accountId, format) => {
        const { uid, homeUrl } = homeOf(accountId)
        const { text, count } = await cookieReader.read(uid, homeUrl, format)
        // Chủ dự án chọn (2026-12-20): không cần PIN, clipboard không tự xóa.
        await clipboard.writeText(text)
        return count
      },
      copyToFile: (accountId, format) => {
        const { uid, homeUrl } = homeOf(accountId)
        return saveCookieFile(`tabby-cookies-${accountId}`, format, () =>
          cookieReader.read(uid, homeUrl, format),
        )
      },
      list: (accountId) => cookieEditor.list(uidOf(accountId)),
      save: (accountId, cookie, original) => cookieEditor.save(uidOf(accountId), cookie, original),
      remove: (accountId, keys) => cookieEditor.remove(uidOf(accountId), keys),
      undoRemove: (accountId) => cookieEditor.undoRemove(uidOf(accountId)),
      importRecords: (accountId, records) => cookieEditor.importRecords(uidOf(accountId), records),
      importFile: async (accountId) => {
        const uid = uidOf(accountId)
        const records = await readCookieFile()
        if (records === null) return null
        return cookieEditor.importRecords(uid, records)
      },
      exportText: async (accountId, keys, format) => {
        const { text, count } = await cookieEditor.exportText(uidOf(accountId), keys, format)
        await clipboard.writeText(text)
        return count
      },
      pickFile: readCookieFile,
      saveRecords: (records, format) =>
        saveCookieFile('tabby-cookies', format, () =>
          Promise.resolve({ text: formatCookies(records, format), count: records.length }),
        ),
      exportFile: async (accountId, keys, format) => {
        const uid = uidOf(accountId)
        return saveCookieFile(`tabby-cookies-${accountId}`, format, () =>
          cookieEditor.exportText(uid, keys, format),
        )
      },
    }),
    address: {
      suggest: async (accountId, text) => {
        const ses = session.fromPartition(partitionFor(uidOf(accountId)))
        const search = await fetchSearchSuggestions((url, init) => ses.fetch(url, init), text)
        return { history: accountId < 0 ? [] : pageHistory.suggest(accountId, text), search }
      },
      clipboardText: async () => (await clipboard.readText()).slice(0, 2048),
    },
    proxies: proxyService,
    accountImport: accountImporter,
    accountExport: createAccountExporter({
      listTypes: () => repo.listAccountTypes(),
      listAccounts: () => repo.listAccounts(),
      readPassword: (accountId) => accountSecrets.reveal(accountId, 'password'),
      readCookies: async (uid) => session.fromPartition(partitionFor(uid)).cookies.get({}),
      verifyPin: (pin) => security.verifyPin(pin),
      retryAfterMs: () => vault.retryAfterMs(),
      writeExportFile: async (text) => {
        const stamp = new Date().toISOString().slice(0, 10)
        const name =
          uiLanguage === 'vi' ? `tabby-tai-khoan-${stamp}.csv` : `tabby-accounts-${stamp}.csv`
        const result = await dialog.showSaveDialog(win, {
          defaultPath: join(app.getPath('documents'), name),
          filters: [{ name: 'CSV', extensions: ['csv'] }],
        })
        if (result.canceled || !result.filePath) return false
        // Có mật khẩu chữ thường: chỉ người dùng hiện tại đọc được (như file proxy).
        await writeFile(result.filePath, text, { encoding: 'utf8', mode: 0o600 })
        return true
      },
      language: () => uiLanguage,
    }),
    blanks: blankController,
    ai: {
      state: () => aiSnapshot,
      stop: (ids) => aiActivity.stop(ids),
      resume: (ids) => aiActivity.resume(ids),
      goTo: (id) => win.webContents.send(IPC_EVENTS.aiGoTo, id),
      setSize: (part, size) => aiOverlay.setSize(part, size),
      movePanel: (dx, dy) => aiOverlay.movePanel(dx, dy),
      raisePanel: (raised) => aiOverlay.update({ raised }),
    },
    muse,
    theme,
    pageKeys: {
      find: (browserId, text, forward) =>
        pageFinder.find(tabs.webContentsOf(browserId), text, forward),
      stopFind: () => pageFinder.stop(),
      focusPage: () => {
        // Không dùng visiblePage(): danh sách gợi ý của ô địa chỉ đang mở thì trang tạm ẩn.
        if (tabs.activeBrowserId !== null) tabs.webContentsOf(tabs.activeBrowserId).focus()
      },
      focusAddress: (browserId) => {
        const wc = tabs.webContentsOf(browserId)
        // Electron đưa con trỏ vào trang khi bắt đầu tải (thêm lần nữa khi mất mạng, trang báo lỗi hiện lên):
        // lấy lại cho tới khi trang hiện, chữ đang gõ không rơi vào trang.
        // Chờ một nhịp: đang chuyển con trỏ thì focus() bị bỏ qua.
        const keep = (): void => {
          setImmediate(() => {
            if (!win.isDestroyed()) win.webContents.focus()
          })
        }
        wc.on('focus', keep)
        wc.once('did-navigate', () => wc.removeListener('focus', keep))
        win.webContents.focus()
      },
    },
    activity: {
      list: (query) => activityLog.list(query),
      markSeen: () => {
        activityLog.markSeen()
        alertStore.markSeen()
      },
      setRead: (ids, read) => activityLog.setRead(ids, read),
      remove: (id) => activityLog.remove(id),
      asUser: (fn) => activityRecorder.runAs('user', fn),
      secretsChanged: (accountId, patch) => activityRecorder.secretsChanged(accountId, patch),
    },
    alerts: {
      page: () => alertCenter.page(),
      dismiss: (kind, targetId) => alertStore.dismiss(kind, targetId),
      toasts: alertToasts,
      setToasts: (enabled) => {
        settings.set('alertToasts', enabled ? '1' : '0')
        return alertToasts()
      },
    },
    background,
  })
  // Server MCP chỉ chạy sau khi mở khóa (token lưu mã hóa).
  mcp.init()
  // Không dùng mã PIN: mở kho bằng Windows ngay (cài mới thì tạo kho không PIN).
  void security
    .boot()
    .then(({ state }) => {
      if (!startedByWindows) return
      if (state === 'locked') notifyTray('pin')
      // Chưa đặt PIN, hoặc Windows không mở được kho: cần người dùng, không nằm im ở khay được.
      else if (state !== 'unlocked') showWindow()
    })
    .catch((error: unknown) => console.error('[security] boot failed', error))
  win.webContents.once('did-finish-load', () => recorder.start())
  lifecycle.start()
  const museTick = e2e('TABBY_E2E_MUSE_TICK_MS')
  const museFirst = setTimeout(() => muse.tick(), museTick ?? MUSE_FIRST_MS)
  const museTimer = setInterval(() => muse.tick(), museTick ?? MUSE_TICK_MS)
  const alertTimer = setInterval(
    () => checkAlerts?.(),
    e2e('TABBY_E2E_ALERT_TICK_MS') ?? ALERT_TICK_MS,
  )

  // Đóng tab khi cửa sổ còn sống (sau 'closed' thì contentView đã bị hủy).
  win.on('close', (event) => {
    if (background.keepOnClose()) {
      event.preventDefault()
      tabs.exitFullScreen()
      win.hide()
      return
    }
    recorder.stop()
    lifecycle.stop()
    clearTimeout(museFirst)
    clearInterval(museTimer)
    clearInterval(alertTimer)
    monitor.stop()
    signInWatch.stop()
    alertCenter.stop()
    for (const close of [...museOpen]) close()
    startup.flush()
    quitting = true
    tabs.closeAll()
    cookieFlusher.stop()
  })
  app.on('will-quit', () => {
    security.stop()
    void clipboardGuard.clearNow().catch(() => undefined)
    void mcp.shutdown()
    db.close()
  })
})

/**
 * Xóa thư mục dữ liệu trang của tài khoản đã xóa vĩnh viễn mà lần trước chưa xóa được
 * (Windows giữ file khi session còn mở). Chạy trước khi mở bất kỳ tab nào.
 * Không có tài khoản nào thì bỏ qua, để không xóa nhầm khi file dữ liệu bị mất hay hỏng.
 */
function sweepOrphanPartitions(accountUids: string[], blankUids: string[]): void {
  if (accountUids.length === 0) return
  const knownUids = [...accountUids, ...blankUids]
  const dir = join(app.getPath('userData'), 'Partitions')
  if (!existsSync(dir)) return
  try {
    for (const name of orphanPartitionDirs(readdirSync(dir), knownUids)) {
      void rm(join(dir, name), { recursive: true, force: true }).catch((err: unknown) => {
        console.error('[partitions] sweep failed', err)
      })
    }
  } catch (err) {
    console.error('[partitions] sweep failed', err)
  }
}

/**
 * Nối UpdateController với electron-updater. Chỉ bản cài mới kiểm tra (chạy dev không có app-update.yml).
 * Không tự tải; tải xong thì cài khi thoát app, hoặc ngay nếu người dùng bấm "Khởi động lại".
 */
function setupUpdates(win: BrowserWindow): UpdateController {
  const log = (message: string, error?: unknown): void => {
    console.error(`[updates] ${message}`, error ?? '')
  }
  if (!app.isPackaged) {
    return new UpdateController({
      check: () => Promise.resolve(null),
      download: () => Promise.resolve(null),
      quitAndInstall: () => undefined,
      publish: () => undefined,
      log,
    })
  }
  const { autoUpdater } = electronUpdater
  autoUpdater.autoDownload = false
  autoUpdater.autoInstallOnAppQuit = true
  autoUpdater.logger = {
    info: () => undefined,
    warn: (m: unknown) => log(String(m)),
    error: (m: unknown) => log(String(m)),
  }
  const exeDir = dirname(app.getPath('exe'))
  const msi = isMsiInstall(exeDir, app.getName(), existsSync)
  const updates = new UpdateController({
    check: () => autoUpdater.checkForUpdates(),
    download: () => autoUpdater.downloadUpdate(),
    // Đóng tab trước (như khi đóng cửa sổ) rồi mới thoát để cài.
    quitAndInstall: () => setImmediate(() => autoUpdater.quitAndInstall(false, true)),
    publish: (state) => {
      if (!win.isDestroyed()) win.webContents.send(IPC_EVENTS.updatesChanged, state)
    },
    log,
    ...(msi
      ? {
          openManualDownload: (version: string) => void shell.openExternal(msiDownloadUrl(version)),
        }
      : {}),
  })
  autoUpdater.on('update-available', (info) => updates.onAvailable(info))
  autoUpdater.on('download-progress', (p) => updates.onProgress(p.percent))
  autoUpdater.on('update-downloaded', (info) => updates.onDownloaded(info))
  autoUpdater.on('error', (error) => updates.onError(error))
  setTimeout(() => void updates.check(), UPDATE_FIRST_CHECK_MS)
  setInterval(() => void updates.check(), UPDATE_INTERVAL_MS).unref()
  return updates
}

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})

/** Ảnh thu nhỏ 1/4, JPEG chất lượng 60, dạng data URL (đủ cho nền mờ, nhẹ bộ nhớ). Ảnh rỗng → null. */
function smallJpeg(image: NativeImage): string | null {
  if (image.isEmpty()) return null
  const { width } = image.getSize()
  const small = image.resize({ width: Math.max(1, Math.round(width / 4)), quality: 'good' })
  return `data:image/jpeg;base64,${small.toJPEG(60).toString('base64')}`
}
