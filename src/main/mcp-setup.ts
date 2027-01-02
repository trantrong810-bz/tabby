// Nối MCP với app: server, hộp hỏi duyệt, nhật ký, và mọi thứ các tool được dùng.
// CHỈ CLAUDE sửa: những gì AI chạm tới được.
import { app, dialog, type BrowserWindow } from 'electron'
import { mkdirSync } from 'node:fs'
import { realpath, stat } from 'node:fs/promises'
import { join } from 'node:path'
import type { DatabaseSync } from 'node:sqlite'
import type { Repository } from '../shared/repository-contract'
import type { ActivityLog } from './activity-log'
import type { ActivityRecorder } from './activity-recorder'
import { installBridge } from './bridge-install'
import type { BrowserLookup } from './browser-lookup'
import type { createCookieEditor } from './cookies'
import type { DownloadManager } from './downloads'
import type {
  BlankController,
  LifecycleController,
  McpSettingsController,
  ProxiesController,
} from './ipc/types'
import { ApprovalQueue } from './mcp/approval'
import { AuditLog } from './mcp/audit'
import { McpController, type Settings } from './mcp/controller'
import { newMcpServer, startMcpHttp } from './mcp/server'
import { bridgeCommand } from './mcp/stdio-main'
import { registerTools, type ToolDeps } from './mcp/tools'
import { PageControl, withTimeout } from './page-control'
import type { Security } from './security'
import type { TabManager } from './tabs'
import type { Vault } from './vault'
import type { VideosSetup } from './videos-setup'

/** Chụp ảnh tab cho MCP tối đa 5 giây. */
const SCREENSHOT_TIMEOUT_MS = 5_000

type ManageDeps = ToolDeps['manage']

export interface McpSetupDeps
  extends
    Pick<ToolDeps, 'activity' | 'metrics' | 'alerts'>,
    Pick<ManageDeps, 'refreshTypeIcon' | 'muse' | 'theme' | 'background' | 'clearSiteData'> {
  win: BrowserWindow
  db: DatabaseSync
  settings: Settings
  vault: Vault
  repo: Repository
  tabs: TabManager
  browsers: Pick<BrowserLookup, 'uidOf'>
  editor: Pick<
    ReturnType<typeof createCookieEditor>,
    'importRecords' | 'remove' | 'list' | 'forgetRemoved'
  >
  recorder: ActivityRecorder
  activityLog: Pick<ActivityLog, 'list'>
  security: Pick<Security, 'isUnlocked' | 'setSecrets'>
  blanks: BlankController
  proxies: ProxiesController
  lifecycle: LifecycleController
  downloads: DownloadManager
  downloadsDir: string
  videos: Pick<VideosSetup, 'videos' | 'cookies' | 'kit' | 'install'>
  updateState(): unknown
  onDataChanged(): void
}

export interface McpSetup {
  controller: McpController
  settings: McpSettingsController
  audit: AuditLog
}

export function setupMcp(deps: McpSetupDeps): McpSetup {
  const audit = new AuditLog(deps.db)
  const approvals = createApprovals(deps.win)
  const toolDeps = createToolDeps(deps, approvals)
  // Cầu nối MCP nằm ngoài thư mục cài để bộ cài cập nhật không đóng nó (docs/plans/cau-noi-mcp-rieng.md).
  const standaloneBridge = app.isPackaged
    ? installBridge(
        join(process.resourcesPath, 'tabby-mcp.exe'),
        join(app.getPath('userData'), 'mcp'),
      )
    : null
  const controller = new McpController({
    settings: deps.settings,
    bridge: bridgeCommand(standaloneBridge),
    box: deps.vault,
    start: (port, getToken) =>
      startMcpHttp({
        port,
        getToken,
        buildServer: (client) => {
          const server = newMcpServer(app.getVersion())
          registerTools(
            server,
            toolDeps,
            (r) => audit.record(r),
            client,
            () => deps.onDataChanged(),
          )
          return server
        },
      }),
  })
  return {
    controller,
    audit,
    settings: {
      status: () => controller.status(),
      setEnabled: (enabled) => controller.setEnabled(enabled),
      setPort: (port) => controller.setPort(port),
      regenerateToken: () => controller.regenerateToken(),
      audit: (limit) => audit.list(limit),
    },
  }
}

/** Việc không hoàn tác được: hỏi người dùng ngay trên app. */
function createApprovals(win: BrowserWindow): ApprovalQueue {
  return new ApprovalQueue(async (message, signal) => {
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
}

function createToolDeps(deps: McpSetupDeps, approvals: ApprovalQueue): ToolDeps {
  const { repo, tabs, browsers, editor, recorder, security, blanks, proxies, downloads } = deps
  return {
    activity: deps.activity,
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
    metrics: () => deps.metrics(),
    approve: (message) => approvals.request(message),
    isLocked: () => !security.isUnlocked(),
    page: new PageControl({
      target: (accountId) => tabs.webContentsOf(accountId),
      uploadRoot: () => {
        mkdirSync(deps.downloadsDir, { recursive: true })
        return deps.downloadsDir
      },
      fs: { realpath, stat },
    }),
    downloads: () => downloads.list(1000),
    videos: {
      kit: () => deps.videos.kit.state(),
      jobs: (limit) => deps.videos.videos.jobs(limit),
      job: (id) => deps.videos.videos.job(id),
      info: (url, cookies) => deps.videos.videos.info(url, cookies),
      sites: () => deps.videos.videos.sites(),
      cookies: (site) => deps.videos.cookies.get(site),
      allowCookies: (site) => deps.videos.cookies.setAi(site, true),
      start: (request) => deps.videos.videos.start(request, 'ai'),
      cancel: (id) => deps.videos.videos.cancel(id),
      retry: (id) => deps.videos.videos.retry(id, 'ai'),
      remove: (id) => deps.videos.videos.remove([id]),
      open: (id) => deps.videos.videos.open(id),
      showInFolder: (id) => deps.videos.videos.showInFolder(id),
      install: () => deps.videos.install('ai'),
    },
    history: {
      list: (query) => deps.activityLog.list(query),
      asAi: (fn) => recorder.runAs('ai', fn),
    },
    alerts: () => deps.alerts(),
    manage: {
      updateAccounts: (ids, patch) => {
        const changed = repo.updateAccounts(ids, patch)
        for (const account of changed) deps.lifecycle.accountChanged(account)
        if (patch.proxyId !== undefined)
          void proxies.accountsChanged(changed.map((account) => account.id))
        return changed
      },
      refreshTypeIcon: (typeId) => deps.refreshTypeIcon(typeId),
      setSecrets: (accountId, patch) => {
        security.setSecrets(accountId, patch)
        recorder.secretsChanged(accountId, patch)
      },
      importCookies: async (browserId, records) => {
        const result = await editor.importRecords(browsers.uidOf(browserId), records)
        recorder.cookiesChanged(browserId, 'create', result.imported)
        return result
      },
      clearCookies: async (browserId) => {
        const uid = browsers.uidOf(browserId)
        const count = await editor.remove(uid, await editor.list(uid))
        // Không để lại bản hoàn tác: người dùng không thấy lần xóa này ở hộp Cookie.
        editor.forgetRemoved()
        recorder.cookiesChanged(browserId, 'delete', count)
        return count
      },
      openBlank: (typeId) => blanks.open(typeId),
      openNewTab: (beside) => tabs.openNewTab(beside),
      renameBrowser: (browserId, name) => tabs.renameBrowser(browserId, name),
      checkSave: (browserId, pageId, target) => blanks.check(browserId, pageId, target),
      savePage: (browserId, pageId, target, answers) =>
        blanks.save(browserId, pageId, target, answers),
      setBlankProxy: (browserId, proxyId) => blanks.setProxy(browserId, proxyId),
      proxies,
      muse: deps.muse,
      clearSiteData: (uids) => deps.clearSiteData(uids),
      downloads,
      tabSettings: deps.lifecycle,
      theme: deps.theme,
      app: () => ({ version: app.getVersion(), update: deps.updateState() }),
      background: deps.background,
    },
  }
}
