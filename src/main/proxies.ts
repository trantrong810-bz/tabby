// Áp proxy riêng của tài khoản vào session (partition) của nó. CHỈ CLAUDE sửa file này.
// Quy tắc an toàn (chủ dự án chọn 2026-12-21):
// - Luật proxy không có `direct`: proxy chết thì trang không tải được, không bao giờ đi mạng thật.
// - Bỏ ngoại lệ localhost mặc định của Chromium (`<-loopback>`): mọi kết nối của tài khoản đi qua proxy.
// - WebRTC chỉ dùng đường đi qua proxy (không lộ IP thật qua UDP).
// - Mật khẩu proxy chỉ điền cho đúng proxy của tài khoản, tối đa vài lần mỗi phút (sai thì dừng).
import { proxyRules } from '../shared/proxies'
import type { ProxyServer } from '../shared/types'
import type { ProxyStore } from './proxy-store'

/** Phần session của Electron mà ProxyManager dùng. */
export interface ProxySession {
  setProxy(
    config:
      { mode: 'direct' } | { mode: 'fixed_servers'; proxyRules: string; proxyBypassRules: string },
  ): Promise<void>
  closeAllConnections(): Promise<void>
  /** Bỏ tên/mật khẩu đã nhớ (proxy đổi mật khẩu). */
  clearAuthCache(): Promise<void>
}

/** Phần webContents: chặn WebRTC lộ IP thật khi có proxy. */
export interface ProxyWebContents {
  setWebRTCIPHandlingPolicy(policy: 'default' | 'disable_non_proxied_udp'): void
}

export interface ProxyManagerDeps {
  store: Pick<ProxyStore, 'forAccount' | 'withSecret' | 'accountIds' | 'markBad'>
  /** Tài khoản (chưa xóa) có partition này; null nếu không phải partition tài khoản. */
  accountOf(partition: string): { id: number } | null
  partitionOf(accountId: number): string | null
  session(partition: string): ProxySession
  /** Tải lại mọi trang đang mở của tài khoản (sau khi đổi proxy). */
  reloadAccount(accountId: number): void
  /** Mọi webContents đang mở của tài khoản (kể cả popup). */
  webContentsOf(accountId: number): ProxyWebContents[]
  now?(): number
  log?(message: string, error?: unknown): void
}

/** Số lần điền mật khẩu proxy tối đa trong một phút cho mỗi tài khoản (mật khẩu sai thì dừng hỏi). */
export const MAX_PROXY_LOGINS_PER_MINUTE = 5

/** Mã lỗi mạng của Chromium do proxy (did-fail-load): hiện trang "Proxy không kết nối được". */
export const PROXY_ERROR_CODES: ReadonlySet<number> = new Set([
  -111, // ERR_TUNNEL_CONNECTION_FAILED
  -115, // ERR_PROXY_AUTH_REQUESTED
  -120, // ERR_SOCKS_CONNECTION_FAILED
  -121, // ERR_SOCKS_CONNECTION_HOST_UNREACHABLE
  -127, // ERR_PROXY_AUTH_UNSUPPORTED
  -130, // ERR_PROXY_CONNECTION_FAILED
  -136, // ERR_PROXY_CERTIFICATE_INVALID
])

export function proxyConfig(
  proxy: Pick<ProxyServer, 'protocol' | 'host' | 'port'> | null,
): { mode: 'direct' } | { mode: 'fixed_servers'; proxyRules: string; proxyBypassRules: string } {
  if (!proxy) return { mode: 'direct' }
  return { mode: 'fixed_servers', proxyRules: proxyRules(proxy), proxyBypassRules: '<-loopback>' }
}

export class ProxyManager {
  /** Partition đã áp → id proxy (null = không proxy). */
  private readonly applied = new Map<string, number | null>()
  private readonly logins = new Map<string, number[]>()

  constructor(private readonly deps: ProxyManagerDeps) {}

  private now(): number {
    return (this.deps.now ?? Date.now)()
  }

  /**
   * Gọi trước khi tải trang của tài khoản: áp proxy (hoặc bỏ proxy) cho session và chính sách WebRTC
   * cho webContents. Lỗi thì ném (TabManager không tải trang, không bao giờ đi mạng thật).
   */
  async prepare(partition: string, wc?: ProxyWebContents): Promise<void> {
    const account = this.deps.accountOf(partition)
    const proxy = account ? this.deps.store.forAccount(account.id) : null
    const want = proxy?.id ?? null
    if (!this.applied.has(partition) || this.applied.get(partition) !== want) {
      await this.deps.session(partition).setProxy(proxyConfig(proxy))
      this.applied.set(partition, want)
    }
    wc?.setWebRTCIPHandlingPolicy(want === null ? 'default' : 'disable_non_proxied_udp')
  }

  /** Partition đang dùng proxy (popup mới tạo cũng phải chặn WebRTC). */
  isProxied(partition: string): boolean {
    return (this.applied.get(partition) ?? null) !== null
  }

  /**
   * Proxy đòi đăng nhập: trả tên/mật khẩu nếu đúng proxy của tài khoản. null = không điền (hủy).
   * Mật khẩu chỉ ra khỏi kho ở đây, để đưa thẳng cho Chromium.
   */
  credentials(
    partition: string,
    auth: { isProxy: boolean; host: string; port: number },
  ): { username: string; password: string } | null {
    if (!auth.isProxy) return null
    const proxyId = this.applied.get(partition)
    if (proxyId === undefined || proxyId === null) return null
    let proxy
    try {
      proxy = this.deps.store.withSecret(proxyId)
    } catch (err) {
      this.deps.log?.('proxy password unavailable', err)
      return null
    }
    if (!proxy || !proxy.username) return null
    const host = auth.host.replace(/^\[|\]$/g, '').toLowerCase()
    if (host !== proxy.host || auth.port !== proxy.port) return null
    const now = this.now()
    const recent = (this.logins.get(partition) ?? []).filter((t) => now - t < 60_000)
    if (recent.length >= MAX_PROXY_LOGINS_PER_MINUTE) {
      this.logins.set(partition, recent)
      return null
    }
    recent.push(now)
    this.logins.set(partition, recent)
    return { username: proxy.username, password: proxy.password }
  }

  /** Trang của tài khoản báo lỗi proxy: đánh dấu proxy lỗi (cột Trạng thái, bộ lọc "Proxy lỗi"). */
  failed(partition: string): void {
    const proxyId = this.applied.get(partition)
    if (proxyId !== undefined && proxyId !== null) this.deps.store.markBad(proxyId)
  }

  /** Tài khoản đổi proxy: áp lại cho session đã dùng, đóng kết nối cũ, tải lại trang đang mở. */
  async accountsChanged(accountIds: number[]): Promise<void> {
    for (const id of accountIds) {
      const partition = this.deps.partitionOf(id)
      if (!partition || !this.applied.has(partition)) continue
      try {
        const before = this.applied.get(partition)
        await this.prepare(partition)
        const proxied = this.isProxied(partition)
        for (const wc of this.deps.webContentsOf(id))
          wc.setWebRTCIPHandlingPolicy(proxied ? 'disable_non_proxied_udp' : 'default')
        if (before !== this.applied.get(partition)) {
          this.logins.delete(partition)
          const ses = this.deps.session(partition)
          await ses.clearAuthCache()
          await ses.closeAllConnections()
          this.deps.reloadAccount(id)
        }
      } catch (err) {
        this.deps.log?.(`apply proxy for account ${id} failed`, err)
      }
    }
  }

  /** Proxy đổi địa chỉ/mật khẩu: áp lại cho mọi tài khoản đang dùng. */
  async proxyChanged(proxyId: number): Promise<void> {
    const ids = this.deps.store.accountIds(proxyId)
    // Ép áp lại (cùng id proxy nhưng địa chỉ có thể đã đổi).
    for (const id of ids) {
      const partition = this.deps.partitionOf(id)
      if (partition && this.applied.has(partition)) this.applied.set(partition, -1)
    }
    await this.accountsChanged(ids)
  }
}
