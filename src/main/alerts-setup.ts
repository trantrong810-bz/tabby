// Nối cảnh báo "Cần xử lý" (docs/plans/canh-bao.md): theo dõi proxy, đăng nhập, thông báo Windows.
import { net } from 'electron'
import type { DatabaseSync } from 'node:sqlite'
import type { AlertKind } from '../shared/alerts'
import type { Repository } from '../shared/repository-contract'
import type { ProxyServer } from '../shared/types'
import { AlertStore } from './alert-store'
import { alertToast } from './alert-toast'
import { Alerts } from './alerts'
import type { AlertsController } from './ipc/types'
import type { createProxyChecker } from './proxy-check'
import { ProxyMonitor } from './proxy-monitor'
import type { ProxyStore } from './proxy-store'
import { SignIns, type SignInsDeps } from './sign-ins'
import type { Toasts } from './toasts'

/** Tính lại cảnh báo; proxy nào tới hạn 15 phút thì kiểm tra. */
const TICK_MS = 60_000

export interface AlertsSetupDeps {
  db: DatabaseSync
  repo: Pick<Repository, 'listAccounts' | 'listAccountTypes'>
  settings: { get(key: string): string | null; set(key: string, value: string): void }
  proxies: Pick<ProxyStore, 'list' | 'withSecret' | 'recordCheck'>
  /** Số trình duyệt "Trống" đang dùng proxy. */
  blankUses(proxyId: number): number
  /** Trình duyệt đang chạy (kể cả ngủ), không tính tab đã đóng để trả RAM. */
  openBrowsers(): number[]
  proxyOf(browserId: number): ProxyServer | null
  checkProxy: ReturnType<typeof createProxyChecker>
  cookies: SignInsDeps['cookies']
  locked(): boolean
  language(): 'vi' | 'en'
  toasts: Toasts
  /** Danh sách cảnh báo đổi. */
  onChanged(): void
  /** Vừa kiểm tra xong một proxy. */
  onProxyChecked(): void
  /** Bấm thông báo Windows; null = nhiều cảnh báo, mở bảng thông báo. */
  onOpen(alert: { kind: AlertKind; targetId: number } | null): void
}

export interface AlertsSetup {
  center: Alerts
  store: AlertStore
  monitor: ProxyMonitor
  signIns: SignIns
  controller: AlertsController
  check(): void
  start(tickMs?: number): void
  stop(): void
}

export function setupAlerts(deps: AlertsSetupDeps): AlertsSetup {
  const { db, repo, proxies, settings, checkProxy } = deps
  const locked = (): boolean => deps.locked()
  const store = new AlertStore(db, () => deps.onChanged())
  const signIns = new SignIns({
    db,
    accounts: () => {
      const homes = new Map(repo.listAccountTypes().map((t) => [t.id, t.homeUrl]))
      const open = new Set(deps.openBrowsers())
      return repo.listAccounts().map((a) => ({
        id: a.id,
        uid: a.uid,
        homeUrl: homes.get(a.typeId) ?? '',
        open: open.has(a.id),
      }))
    },
    cookies: (uid, url) => deps.cookies(uid, url),
    locked,
    signedIn: (id) => center.signedIn(id),
    signedOut: (id) => center.signedOut(id),
  })
  const toastsOn = (): boolean => settings.get('alertToasts') !== '0'
  const center = new Alerts({
    store,
    proxies: () => proxies.list(),
    blankUses: (id) => deps.blankUses(id),
    accounts: () => repo.listAccounts(),
    types: () => repo.listAccountTypes(),
    signInsKnown: () => signIns.known(),
    locked,
    toast: (items) => {
      if (!toastsOn()) return
      const only = items.length === 1 ? items[0]! : null
      deps.toasts.show(alertToast(items, deps.language(), new Date()), () =>
        deps.onOpen(only && { kind: only.kind, targetId: only.targetId }),
      )
    },
  })
  const monitor = new ProxyMonitor({
    watched: () => [
      ...deps.openBrowsers().flatMap((id) => deps.proxyOf(id)?.id ?? []),
      ...store.ids('proxyDown'),
    ],
    probe: async (id) => {
      const proxy = proxies.withSecret(id)
      return proxy && checkProxy(proxy)
    },
    record: (id, result) => {
      if (!proxies.list().some((p) => p.id === id)) return
      proxies.recordCheck(id, result)
      deps.onProxyChecked()
    },
    online: async () => net.isOnline() && (await checkProxy.direct()),
    locked,
    down: (id) => center.proxyDown(id),
  })
  let timer: NodeJS.Timeout | undefined
  const check = (): void => {
    center.sync()
    signIns.tick()
    monitor.tick()
  }
  return {
    center,
    store,
    monitor,
    signIns,
    check,
    controller: {
      page: () => center.page(),
      dismiss: (kind, targetId) => store.dismiss(kind, targetId),
      toasts: toastsOn,
      setToasts: (enabled) => {
        settings.set('alertToasts', enabled ? '1' : '0')
        return toastsOn()
      },
    },
    start: (tickMs) => {
      timer = setInterval(check, tickMs ?? TICK_MS)
    },
    stop: () => {
      clearInterval(timer)
      monitor.stop()
      signIns.stop()
      center.stop()
    },
  }
}
