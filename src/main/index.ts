import { app, clipboard, dialog, ipcMain, session } from 'electron'
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import trayIcon from '../../build/icon.ico?asset'
import { accountDisplayName, accountShortName } from '../shared/account-name'
import { IPC_EVENTS } from '../shared/ipc-contract'
import { createAccountColumns } from './account-columns'
import { setupAccountFiles } from './account-files'
import { ActivityLog } from './activity-log'
import { createActivityRecorder } from './activity-recorder'
import { setupAlerts } from './alerts-setup'
import { ANIMAL_NAMES } from './animal-names'
import { createAddressController } from './address-controller'
import { createAppShell } from './app-shell'
import { isAppPage } from './app-window'
import { setupBlanks } from './blank-setup'
import { createBrowserLookup } from './browser-lookup'
import { createBrowserSessions } from './browser-sessions'
import { ClipboardGuard } from './clipboard'
import { createCookiesController } from './cookies-controller'
import { openDatabase } from './db'
import { setupDownloads } from './downloads-setup'
import { createE2eEnv } from './e2e-env'
import { createFileDialogs } from './file-dialogs'
import { registerIpc } from './ipc'
import { setupLifecycle } from './lifecycle-setup'
import { AUDIT_PRUNE_INTERVAL_MS } from './mcp/audit'
import { Settings } from './mcp/controller'
import { isStdioBridge } from './mcp/stdio-bridge'
import { startStdioBridge } from './mcp/stdio-main'
import { setupMcp } from './mcp-setup'
import { setupMuse } from './muse-setup'
import { createPageHistory } from './page-history'
import { setupPageMenu } from './page-menu-setup'
import { setupPartitionCleaner, sweepOrphanPartitions } from './partition-cleanup'
import { cleanUserAgent, partitionFor } from './partitions'
import { setupProxies } from './proxy-setup'
import { createRepository } from './repository'
import { createBlankController } from './save-account-setup'
import { AccountSecrets } from './secrets'
import { createVault, setupSecurity } from './security-setup'
import { Startup } from './startup'
import { setupTabs } from './tabs-setup'
import { appUserModelId, createToasts } from './toasts'
import { setupTray, STARTUP_FLAG } from './tray-setup'
import { setupTypeIcons } from './type-icons-setup'
import { createUpdatesController, setupUpdates } from './updates-setup'
import { setupVideos } from './videos-setup'

// Thứ tự dựng app và thứ tự tắt app. Mỗi phần nằm ở file riêng; phần nào cần phần dựng sau thì nhận hàm
// (`tabs: () => tabs`) và chỉ gọi khi có sự kiện, không gọi lúc đang dựng.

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
  app.setAppUserModelId(appUserModelId(app.isPackaged))
  mkdirSync(app.getPath('userData'), { recursive: true })
  const dbPath = join(app.getPath('userData'), 'data.db')
  const freshInstall = !existsSync(dbPath)
  const db = openDatabase(dbPath)
  const settings = new Settings(db)
  const env = createE2eEnv(app.isPackaged, process.env)
  /** Ngôn ngữ giao diện do renderer báo (app:setLanguage): trang lỗi proxy, tên gợi nhớ tự điền. */
  let uiLanguage: 'vi' | 'en' = 'vi'
  const language = (): 'vi' | 'en' => uiLanguage
  /** Đang tắt app: đóng tab nhưng giữ trình duyệt "Trống" cho lần sau. */
  let quitting = false

  // Dữ liệu: tài khoản, nhật ký, phiên của các trình duyệt.
  const plainRepo = createRepository(db, { nicknames: () => ANIMAL_NAMES[uiLanguage] })
  // Chuông thông báo (docs/plans/chuong-thong-bao.md): ghi khi IPC (Bạn) hoặc MCP (AI) đổi dữ liệu.
  const activityLog = new ActivityLog(db, () => shell.send(IPC_EVENTS.activityChanged))
  const recorder = createActivityRecorder({ log: activityLog, repo: plainRepo })
  const repo = recorder.repo
  const pageHistory = createPageHistory(db)
  const partitionCleaner = setupPartitionCleaner()
  // Mở app thì hiện gì (docs/plans/khi-khoi-dong.md).
  const startup = new Startup({
    read: (key) => settings.get(key),
    write: (key, value) => settings.set(key, value),
    accountExists: (id) => repo.getAccount(id) !== null,
  })
  const appName = app.getName()
  // Mặc định cho mọi trang (kể cả popup): không có "Electron/x" trong user agent.
  app.userAgentFallback = cleanUserAgent(app.userAgentFallback, appName)
  const sessions = createBrowserSessions({
    appName,
    browsers: () => browsers,
    canGoFullScreen: (wc) => tabs.canGoFullScreen(wc),
    attachDownloads: (ses, partition) => downloads.attach(ses, partition),
    syncBlanks: (id) => void blanks.sync(id),
    signInsChanged: (id) => void alerts.signIns.changed(id),
    publishCount: (id, count) => shell.send(IPC_EVENTS.cookieCountChanged, id, count),
  })
  const blankSetup = setupBlanks({
    settings,
    repo,
    cookies: (uid) => sessions.editor.list(uid),
    mirror: (uid, records, site) => sessions.mirror(uid, records, site),
    cleaner: partitionCleaner,
    onChanged: () => tabs.refresh(),
  })
  const { blanks } = blankSetup
  const browsers = createBrowserLookup(repo, blanks)
  sweepOrphanPartitions(
    app.getPath('userData'),
    db,
    blanks.list().map((record) => record.uid),
  )

  // Khung app: cửa sổ và các lớp nổi trên trang web.
  const startedByWindows = process.argv.includes(STARTUP_FLAG)
  const shell = createAppShell({
    settings,
    hidden: startedByWindows,
    tabs: () => tabs,
    unlocked: () => security.isUnlocked(),
    pageCommand: (command, window) => menus.command(command, window),
    nameOf: (id) => {
      if (id < 0) return blanks.get(id) ? '' : null
      const account = repo.getAccount(id)
      return account ? accountShortName(account) : null
    },
    quitting: () => quitting,
  })
  const { win, theme, lock, ai } = shell
  const notifyDataChanged = (): void => shell.send(IPC_EVENTS.dataChanged)
  app.on('second-instance', shell.show)
  const files = createFileDialogs({
    open: (options) => dialog.showOpenDialog(win, options),
    save: (options) => dialog.showSaveDialog(win, options),
    documents: () => app.getPath('documents'),
  })
  // Tải file: mọi tab tự lưu vào Downloads\Tabby\ (chạy từ mã nguồn thì e2e đổi được thư mục).
  const downloadsDir =
    env.text('TABBY_E2E_DOWNLOADS_DIR') ?? join(app.getPath('downloads'), 'Tabby')
  const downloads = setupDownloads({
    db,
    repo,
    dir: downloadsDir,
    publish: (change) => shell.send(IPC_EVENTS.downloadsChanged, change),
  })
  const vault = createVault(settings, env)
  // Tiện ích Tải video (docs/plans/tien-ich-tai-video.md).
  const videos = setupVideos({
    db,
    vault,
    cookies: {
      accounts: () =>
        repo.listAccountTypes().flatMap((type) =>
          repo.listAccounts(type.id).map((account) => ({
            id: account.id,
            name: accountDisplayName(account),
            homeUrl: type.homeUrl,
          })),
        ),
      accountCookies: (id) => sessions.editor.list(browsers.uidOf(id)),
      pickFile: () =>
        files.readText({ name: 'Cookie (JSON, cookies.txt)', extensions: ['json', 'txt'] }, 2),
    },
    win,
    env,
    root: join(app.getPath('userData'), 'video-kit'),
    downloadsDir,
    downloads,
    language,
    toasts: () => toasts,
    toastsOn: () => alerts.controller.toasts(),
    locked: () => !security.isUnlocked(),
    record: (entry) => activityLog.record(entry),
    publish: (change) => shell.send(IPC_EVENTS.videosChanged, change),
    onOpen: () => {
      shell.show()
      shell.send(IPC_EVENTS.videosOpened)
    },
  })

  // Menu chuột phải trong trang web, lưu trang, in, xem mã nguồn.
  const menus = setupPageMenu({
    win,
    visiblePage: () => tabs.visiblePage(),
    unlocked: () => security.isUnlocked(),
    language,
    download: (item, partition) => void downloads.begin(item, partition),
    show: (event) => shell.send(IPC_EVENTS.pageTool, event),
  })

  // Kho mã hóa, proxy riêng từng tài khoản, rồi tới tab.
  const publishProxies = (): void => {
    // Proxy vừa kiểm tra, sửa, xóa: cảnh báo của nó có thể đã xong.
    alerts.center.sync()
    shell.send(IPC_EVENTS.proxiesChanged)
  }
  const proxies = setupProxies({
    db,
    vault,
    browsers,
    blanks,
    tabs: () => tabs,
    partitionOf: (ses) => sessions.partitionOf(ses),
    files,
    security: () => security,
    echoUrl: env.text('TABBY_E2E_PROXY_ECHO_URL'),
    onFailed: (id) => alerts.monitor.failed(id),
    publish: publishProxies,
  })
  const proxyService = recorder.proxies(proxies.service)
  // Icon loại tài khoản (favicon tự động, file tải lên).
  const typeIcons = setupTypeIcons(win, repo, notifyDataChanged)
  const tabs = setupTabs({
    win,
    area: shell.area,
    settings,
    blanks: blankSetup,
    browsers,
    proxies,
    history: pageHistory,
    setupPartition: (partition) => sessions.setup(partition),
    watchPage: (wc) => shell.watchPage(wc),
    watchMenu: (wc, partition, openPage) => menus.watch(wc, partition, openPage),
    language,
    quitting: () => quitting,
    onAdded: () => shell.raiseLayers(),
    onLayout: () => ai.refresh(),
    onResized: () => shell.resized(),
    onClosed: (id) => ai.activity.closed(id),
    onProxyFailed: (id) => {
      alerts.monitor.failed(id)
      publishProxies()
    },
    onFavicon: (accountId, urls) => typeIcons.fromPage(accountId, urls),
    publish: (snapshot) => {
      if (!quitting) startup.remember(snapshot)
      shell.send(IPC_EVENTS.tabsChanged, snapshot)
    },
  })
  typeIcons.fillMissing()
  const lifecycleSetup = setupLifecycle({
    tabs,
    repo,
    settings,
    env,
    files,
    language,
    publish: (sample) => shell.send(IPC_EVENTS.metricsSample, sample),
  })
  const { lifecycle } = lifecycleSetup
  const columns = createAccountColumns(settings)

  // Khóa app.
  const clipboardGuard = new ClipboardGuard(clipboard)
  const accountSecrets = new AccountSecrets(db, vault)
  const security = setupSecurity({
    db,
    vault,
    settings,
    secrets: accountSecrets,
    repo,
    clipboard: clipboardGuard,
    publish: (status) => {
      shell.send(IPC_EVENTS.vaultChanged, status)
      lock.publish(status)
    },
    onUnlocked: async () => {
      lock.uncover()
      // Lần mở khóa đầu: dựng lại trình duyệt "Trống" và phiên trước hoặc tài khoản chọn sẵn. Tài khoản
      // "luôn chạy" mở sẵn ở nền (đã mở rồi thì thôi).
      blankSetup.dropUnused(startup.choice().startupMode === 'continue')
      try {
        lifecycle.openAlwaysOn(startup.start(tabs, blanks.list()))
      } finally {
        blankSetup.settle()
      }
      alerts.check()
      await mcp.controller.unlocked()
    },
    onLocked: () => {
      menus.locked()
      // Phiên nhập tài khoản giữ mật khẩu chữ thường: khóa app thì bỏ hết.
      accountFiles.importer.discardAll()
      sessions.editor.forgetRemoved()
      lock.cover(() => !security.isUnlocked())
    },
    lockSnapshot: () => lock.snapshot(),
  })

  // Các việc quanh tài khoản.
  const cookies = createCookiesController({
    repo,
    browsers,
    reader: sessions.reader,
    editor: sessions.editor,
    files,
    copy: (text) => clipboard.writeText(text),
  })
  const accountFiles = setupAccountFiles({
    repo,
    files,
    security,
    vault,
    secrets: accountSecrets,
    clipboardGuard,
    cookies,
    editor: sessions.editor,
    discardAccount: (accountId) => {
      plainRepo.removeAccount(accountId)
      plainRepo.purgeAccounts([accountId])
      activityLog.forget(accountId)
    },
    language,
    changed: notifyDataChanged,
  })
  const blankController = createBlankController({
    repo,
    tabs,
    blanks,
    browsers,
    sessions,
    proxies,
    publishProxies,
  })
  const updates = setupUpdates((state) => shell.send(IPC_EVENTS.updatesChanged, state))
  // Theo dõi tài khoản Muse (docs/plans/theo-doi-muse.md): đọc ở một cửa sổ không hiện.
  const muse = setupMuse({
    db,
    repo,
    tabs: () => tabs.snapshot().tabs,
    // Tài khoản đang mở trong trình duyệt "Trống": phiên đăng nhập mới nhất nằm ở đó.
    browserOf: (accountId) => blanks.locate(accountId)?.browserId ?? accountId,
    uidOf: (browserId) => browsers.uidOf(browserId),
    setupPartition: (partition) => sessions.setup(partition),
    prepare: async (partition, wc) => {
      await blankSetup.copied(partition)
      await proxies.manager.prepare(partition, wc)
    },
    locked: () => !security.isUnlocked(),
    publish: (usage) => shell.send(IPC_EVENTS.museChanged, usage),
  })
  const toasts = createToasts(() => quitting)
  const { background, notify: notifyTray } = setupTray({
    win,
    icon: trayIcon,
    settings,
    startup,
    toasts,
    language,
    showWindow: shell.show,
    canLock: () => security.isUnlocked() && vault.usesPin(),
    lock: () => security.lock(),
    updates,
  })
  // Cảnh báo "Cần xử lý" (docs/plans/canh-bao.md): proxy lỗi, proxy hết hạn, tài khoản bị đăng xuất.
  const alerts = setupAlerts({
    db,
    repo,
    settings,
    proxies: proxies.store,
    blankUses: (proxyId) => blanks.usingProxy(proxyId).length,
    openBrowsers: () =>
      tabs
        .snapshot()
        .tabs.filter((t) => t.status !== 'unloaded')
        .map((t) => t.id),
    proxyOf: (browserId) => proxies.of(browserId),
    checkProxy: proxies.check,
    cookies: (uid, url) => session.fromPartition(partitionFor(uid)).cookies.get({ url }),
    locked: () => !security.isUnlocked(),
    language,
    toasts,
    onChanged: () => shell.send(IPC_EVENTS.alertsChanged),
    onProxyChecked: publishProxies,
    onOpen: (alert) => {
      shell.show()
      shell.send(IPC_EVENTS.alertsOpen, alert)
    },
  })

  // Hai cửa vào: AI (MCP) và giao diện (IPC).
  const mcp = setupMcp({
    win,
    db,
    settings,
    vault,
    repo,
    tabs,
    browsers,
    editor: sessions.editor,
    recorder,
    activityLog,
    activity: ai.activity,
    security,
    blanks: blankController,
    proxies: proxyService,
    lifecycle: lifecycleSetup.controller,
    metrics: () => lifecycleSetup.recorder.latest(),
    alerts: () => alerts.center.page().items,
    downloads,
    downloadsDir,
    videos,
    refreshTypeIcon: (typeId) => typeIcons.refresh(typeId),
    muse: muse.watcher,
    theme,
    background,
    clearSiteData: (uids) => partitionCleaner.clear(uids),
    updateState: () => updates.state(),
    onDataChanged: notifyDataChanged,
  })
  // Nhật ký chỉ giữ 90 ngày: dọn lúc mở app và mỗi ngày.
  const pruneLogs = (): void => {
    try {
      mcp.audit.prune()
      activityLog.prune()
    } catch (err) {
      console.error('[mcp] audit prune failed', err)
    }
  }
  pruneLogs()
  setInterval(pruneLogs, AUDIT_PRUNE_INTERVAL_MS).unref()
  registerIpc(ipcMain, {
    repo,
    isTrustedUrl: isAppPage,
    tabs,
    metrics: lifecycleSetup.metrics,
    mcp: mcp.settings,
    updates: createUpdatesController({
      updates,
      settings,
      freshInstall,
      setLanguage: (lang) => {
        uiLanguage = lang
        // Tài khoản cũ còn trống tên gợi nhớ: điền một lần, bằng ngôn ngữ của app.
        if (repo.fillNicknames() > 0) notifyDataChanged()
      },
    }),
    security,
    partitions: partitionCleaner,
    lifecycle: lifecycleSetup.controller,
    downloads,
    videos: videos.controller,
    typeIcons,
    columns,
    cookies: recorder.cookies(cookies),
    address: createAddressController(browsers, pageHistory),
    proxies: proxyService,
    accountImport: accountFiles.importer,
    accountExport: accountFiles.exporter,
    blanks: blankController,
    ai: ai.controller,
    muse: muse.watcher,
    theme,
    pageKeys: shell.pageKeys,
    qr: menus,
    activity: {
      list: (query) => activityLog.list(query),
      markSeen: () => {
        activityLog.markSeen()
        alerts.store.markSeen()
      },
      setRead: (ids, read) => activityLog.setRead(ids, read),
      remove: (id) => activityLog.remove(id),
      asUser: (fn) => recorder.runAs('user', fn),
      secretsChanged: (accountId, patch) => recorder.secretsChanged(accountId, patch),
    },
    alerts: alerts.controller,
    background,
  })
  // Server MCP chỉ chạy sau khi mở khóa (token lưu mã hóa).
  mcp.controller.init()
  // Không dùng mã PIN: mở kho bằng Windows ngay (cài mới thì tạo kho không PIN).
  void security
    .boot()
    .then(({ state }) => {
      if (!startedByWindows) return
      if (state === 'locked') notifyTray('pin')
      // Chưa đặt PIN, hoặc Windows không mở được kho: cần người dùng, không nằm im ở khay được.
      else if (state !== 'unlocked') shell.show()
    })
    .catch((error: unknown) => console.error('[security] boot failed', error))
  win.webContents.once('did-finish-load', () => lifecycleSetup.recorder.start())
  lifecycle.start()
  muse.start(env.number('TABBY_E2E_MUSE_TICK_MS'))
  alerts.start(env.number('TABBY_E2E_ALERT_TICK_MS'))

  // Đóng tab khi cửa sổ còn sống (sau 'closed' thì contentView đã bị hủy).
  win.on('close', (event) => {
    if (background.keepOnClose()) {
      event.preventDefault()
      tabs.exitFullScreen()
      win.hide()
      return
    }
    lifecycleSetup.recorder.stop()
    lifecycle.stop()
    muse.stop()
    alerts.stop()
    videos.stop()
    muse.closePages()
    startup.flush()
    quitting = true
    tabs.closeAll()
    sessions.stop()
  })
  app.on('will-quit', () => {
    security.stop()
    void clipboardGuard.clearNow().catch(() => undefined)
    void mcp.controller.shutdown()
    db.close()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
