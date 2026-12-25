// Ghép kho cảnh báo với proxy, tài khoản và thông báo Windows. CHỈ CLAUDE sửa file này.
// Tên và số tài khoản đọc lúc hiện, nên đổi tên hay xóa thì cảnh báo đúng ngay.
import { expiryStage, type AlertItem, type AlertKind, type AlertsPage } from '../shared/alerts'
import type { Account, AccountType, ProxyServer } from '../shared/types'
import type { AlertRow, AlertStore } from './alert-store'

/** Gom các cảnh báo tới gần nhau thành một thông báo Windows. */
export const TOAST_DELAY_MS = 3_000

export interface AlertsDeps {
  store: AlertStore
  proxies(): ProxyServer[]
  /** Số trình duyệt "Trống" đang dùng proxy. */
  blankUses(proxyId: number): number
  accounts(): Pick<Account, 'id' | 'nickname' | 'typeId'>[]
  types(): Pick<AccountType, 'id' | 'name'>[]
  /** Tài khoản có thể bị báo đăng xuất (SignIns.known). */
  signInsKnown(): ReadonlySet<number>
  locked(): boolean
  /** Hiện thông báo Windows cho các cảnh báo vừa tới. */
  toast(items: AlertItem[]): void
  now?(): Date
}

export class Alerts {
  private readonly fresh = new Set<string>()
  private timer: NodeJS.Timeout | null = null

  constructor(private readonly deps: AlertsDeps) {}

  /** Proxy lỗi hai lần liền. */
  proxyDown(id: number): void {
    this.raise('proxyDown', id)
    this.sync()
  }

  signedOut(accountId: number): void {
    this.raise('signedOut', accountId)
  }

  signedIn(accountId: number): void {
    this.deps.store.resolve('signedOut', accountId)
  }

  /** Bỏ cảnh báo không còn đúng, tính lại proxy hết hạn. Gọi mỗi phút và khi danh sách proxy đổi. */
  sync(): void {
    const { store } = this.deps
    const proxies = this.deps.proxies()
    store.keepOnly(
      'proxyDown',
      new Set(proxies.filter((p) => p.status === 'bad' && this.uses(p) > 0).map((p) => p.id)),
    )
    store.keepOnly('signedOut', this.deps.signInsKnown())
    const now = this.now()
    const stages = new Map(proxies.map((p) => [p.id, expiryStage(p.expiresOn, now)]))
    store.keepOnly('proxyExpiry', new Set([...stages].filter(([, s]) => s > 0).map(([id]) => id)))
    if (this.deps.locked()) return
    for (const [id, stage] of stages) if (stage > 0) this.raise('proxyExpiry', id, stage)
  }

  page(): AlertsPage {
    const rows = this.deps.store.list()
    if (rows.length === 0) return { items: [], unseen: 0 }
    const proxies = new Map(this.deps.proxies().map((p) => [p.id, p]))
    const accounts = new Map(this.deps.accounts().map((a) => [a.id, a]))
    const types = new Map(this.deps.types().map((t) => [t.id, t.name]))
    const view = (row: AlertRow): AlertItem | null => {
      const base = { kind: row.kind, targetId: row.targetId, since: row.since }
      if (row.kind === 'signedOut') {
        const account = accounts.get(row.targetId)
        if (!account) return null
        const typeName = types.get(account.typeId) ?? null
        return { ...base, name: account.nickname, typeName, accounts: 0, expiresOn: null }
      }
      const proxy = proxies.get(row.targetId)
      if (!proxy) return null
      const expiresOn = row.kind === 'proxyExpiry' ? proxy.expiresOn : null
      return { ...base, name: proxy.name, typeName: null, accounts: this.uses(proxy), expiresOn }
    }
    const shown = rows.flatMap((row) => {
      const item = view(row)
      return item ? [{ item, seen: row.seen }] : []
    })
    return { items: shown.map((x) => x.item), unseen: shown.filter((x) => !x.seen).length }
  }

  stop(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
  }

  private now(): Date {
    return this.deps.now?.() ?? new Date()
  }

  private uses(proxy: ProxyServer): number {
    return proxy.accountCount + this.deps.blankUses(proxy.id)
  }

  private raise(kind: AlertKind, id: number, stage = 1): void {
    if (!this.deps.store.raise(kind, id, stage, this.now())) return
    this.fresh.add(`${kind}:${id}`)
    this.timer ??= setTimeout(() => {
      this.timer = null
      // Trong lúc chờ có thể đã xong hoặc đã gỡ: chỉ báo cái còn lại.
      const items = this.page().items.filter((x) => this.fresh.has(`${x.kind}:${x.targetId}`))
      this.fresh.clear()
      if (items.length > 0 && !this.deps.locked()) this.deps.toast(items)
    }, TOAST_DELAY_MS)
  }
}
