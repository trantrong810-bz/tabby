// Nối proxy riêng từng tài khoản với Electron: áp cho phiên, trả lời yêu cầu đăng nhập proxy, chặn WebRTC.
// CHỈ CLAUDE sửa: proxy hỏng thì không bao giờ đi mạng thật.
import { app, session, type Session } from 'electron'
import type { DatabaseSync } from 'node:sqlite'
import type { ProxyServer } from '../shared/types'
import type { BlankBrowsers } from './blank-browsers'
import type { BrowserLookup } from './browser-lookup'
import type { FileDialogs } from './file-dialogs'
import type { ProxiesController } from './ipc/types'
import { partitionFor } from './partitions'
import { ProxyManager } from './proxies'
import { createProxyChecker } from './proxy-check'
import { createProxyService } from './proxy-service'
import { ProxyStore } from './proxy-store'
import type { Security } from './security'
import type { TabManager } from './tabs'
import type { Vault } from './vault'

export interface ProxySetupDeps {
  db: DatabaseSync
  vault: Vault
  browsers: BrowserLookup
  blanks: BlankBrowsers
  tabs(): Pick<TabManager, 'reloadAll' | 'allWebContents' | 'refresh'>
  /** Phiên này của tài khoản nào. */
  partitionOf(ses: Session): string | undefined
  files: FileDialogs
  security(): Pick<Security, 'verifyPin'>
  /** Dịch vụ trả IP, chỉ e2e đổi. */
  echoUrl?: string | undefined
  /** Bấm Kiểm tra mà proxy lỗi. */
  onFailed(proxyId: number): void
  /** Danh sách proxy đổi. */
  publish(): void
}

export interface ProxySetup {
  store: ProxyStore
  manager: ProxyManager
  check: ReturnType<typeof createProxyChecker>
  service: ProxiesController
  /** Proxy của tài khoản hoặc trình duyệt "Trống"; null = mạng của máy. */
  of(browserId: number): ProxyServer | null
}

export function setupProxies(deps: ProxySetupDeps): ProxySetup {
  const { browsers, blanks, files } = deps
  const store = new ProxyStore(deps.db, deps.vault)
  const of = (browserId: number): ProxyServer | null => {
    if (browserId > 0) return store.forAccount(browserId)
    const proxyId = blanks.get(browserId)?.proxyId ?? null
    return store.list().find((p) => p.id === proxyId) ?? null
  }
  const manager = new ProxyManager({
    store: {
      forAccount: of,
      withSecret: (id) => store.withSecret(id),
      accountIds: (id) => [...store.accountIds(id), ...blanks.usingProxy(id)],
      markBad: (id) => store.markBad(id),
    },
    accountOf: (partition) => browsers.ofPartition(partition),
    partitionOf: (browserId) => {
      const uid = browsers.uid(browserId)
      return uid === null ? null : partitionFor(uid)
    },
    session: (partition) => session.fromPartition(partition),
    reloadAccount: (accountId) => deps.tabs().reloadAll(accountId),
    webContentsOf: (accountId) => deps.tabs().allWebContents(accountId),
    log: (message, error) => console.error(`[proxy] ${message}`, error ?? ''),
  })
  // Proxy đòi đăng nhập: chỉ điền cho đúng proxy của tài khoản sở hữu trang (src/main/proxies.ts).
  app.on('login', (event, webContents, _details, authInfo, callback) => {
    if (!authInfo.isProxy || !webContents) return
    const partition = deps.partitionOf(webContents.session)
    if (!partition) return
    event.preventDefault()
    const creds = manager.credentials(partition, authInfo)
    if (creds) callback(creds.username, creds.password)
    else callback()
  })
  // Popup của tài khoản có proxy: WebRTC cũng chỉ đi qua proxy.
  app.on('web-contents-created', (_event, wc) => {
    const partition = deps.partitionOf(wc.session)
    if (partition && manager.isProxied(partition))
      wc.setWebRTCIPHandlingPolicy('disable_non_proxied_udp')
  })
  const check = createProxyChecker({ echoUrl: deps.echoUrl })
  const service = createProxyService({
    store,
    manager,
    dropFromBlanks: (ids) => {
      const changed = blanks.dropProxies(ids)
      if (changed.length > 0) deps.tabs().refresh()
      return changed
    },
    check,
    failed: (id) => deps.onFailed(id),
    readImportFile: () =>
      files.readText({ name: 'Proxy (.txt)', extensions: ['txt', 'csv', 'list'] }, 1),
    writeExportFile: async (text) => {
      const stamp = new Date().toISOString().slice(0, 10)
      const path = await files.saveText(
        `tabby-proxy-${stamp}.txt`,
        { name: 'Text', extensions: ['txt'] },
        () => text,
        { private: true },
      )
      return path !== null
    },
    verifyPin: (pin) => deps.security().verifyPin(pin),
    retryAfterMs: () => deps.vault.retryAfterMs(),
    publish: () => deps.publish(),
  })
  return { store, manager, check, service, of }
}
