// Ngủ/đóng tab theo thời gian không dùng, trần RAM và chế độ luân phiên (GĐ 2 đợt 4).
// Quyết định nằm trong hàm thuần `planLifecycle` (test được); `TabLifecycle` chạy nó định kỳ.
import type { Account, TabLifecycleSettings, TabStatus } from '../shared/types'
import type { TabUsage } from './tab-types'

export const DEFAULT_LIFECYCLE: TabLifecycleSettings = {
  sleepAfterMinutes: 20,
  closeAfterMinutes: 60,
  ramCapPercent: 50,
  rotationMinutes: 5,
}

/** Kiểm tra mỗi 30 giây. */
export const LIFECYCLE_TICK_MS = 30_000
/** Vượt trần thì đóng tab tới khi RAM còn dưới 90% trần, để không đóng/mở liên tục. */
export const CAP_TARGET = 0.9
/** Khi RAM dưới 80% trần, tài khoản "luôn chạy" đang chờ lượt được mở lại ngay (mỗi lần một tab). */
export const CAP_REFILL = 0.8

const MINUTE = 60_000
const OPEN_STAGGER_MS = 1500

export interface PlanTab {
  accountId: number
  status: TabStatus
  lastUsedAt: number
  loadedAt: number
  memoryKB: number
  alwaysOn: boolean
  sleepAfterMs: number
  closeAfterMs: number
}

export interface PlanInput {
  now: number
  tabs: PlanTab[]
  appMemoryKB: number
  capKB: number
  rotationMs: number
  /** Tài khoản "luôn chạy" đã đóng vì trần RAM, chờ lượt → thời điểm bắt đầu chờ. */
  queue: ReadonlyMap<number, number>
  lastRotationAt: number
}

export interface Plan {
  sleep: number[]
  unload: number[]
  /** Tài khoản "luôn chạy" được mở lại (luân phiên hoặc vì RAM đã đủ). */
  reload: number[]
  /** Hàng chờ sau bước này. */
  queue: Map<number, number>
  lastRotationAt: number
}

/** Thời gian ngủ/đóng hiệu lực của tài khoản; đóng luôn sau ngủ ít nhất 1 phút. */
export function idleLimits(
  account: Pick<Account, 'sleepAfterMinutes' | 'closeAfterMinutes'> | undefined,
  settings: TabLifecycleSettings,
  minuteMs = MINUTE,
): { sleepAfterMs: number; closeAfterMs: number } {
  const sleep = account?.sleepAfterMinutes ?? settings.sleepAfterMinutes
  const close = Math.max(account?.closeAfterMinutes ?? settings.closeAfterMinutes, sleep + 1)
  return { sleepAfterMs: sleep * minuteMs, closeAfterMs: close * minuteMs }
}

/**
 * Một bước quản lý tab:
 * 1. Tab không ghim, không đang xem: không dùng quá "đóng sau" thì đóng, quá "ngủ sau" thì ngủ.
 * 2. RAM của app vượt trần: đóng tab không đang xem tới khi dưới 90% trần. Đóng tab không ghim
 *    dùng lâu nhất trước; hết thì đóng tab "luôn chạy" đã chạy lâu nhất và cho nó vào hàng chờ.
 * 3. Luân phiên: có hàng chờ thì cứ mỗi `rotationMs` mở lại tài khoản chờ lâu nhất (bước 2 của lần
 *    sau sẽ đóng tab "luôn chạy" đã chạy lâu nhất nếu vẫn vượt trần). RAM dưới 80% trần thì mở lại
 *    ngay, mỗi lần một tab.
 */
export function planLifecycle(input: PlanInput): Plan {
  const { now } = input
  const sleep: number[] = []
  const unload = new Set<number>()
  const queue = new Map(input.queue)
  const loaded = (t: PlanTab): boolean => t.status === 'running' || t.status === 'sleeping'

  // Tài khoản chờ lượt mà không còn trong danh sách, đã được mở lại, hay đã bỏ ghim: bỏ khỏi hàng chờ.
  for (const id of queue.keys()) {
    const tab = input.tabs.find((t) => t.accountId === id)
    if (!tab || tab.status !== 'unloaded' || !tab.alwaysOn) queue.delete(id)
  }

  let memory = input.appMemoryKB
  for (const tab of input.tabs) {
    if (tab.status === 'active' || tab.alwaysOn || !loaded(tab)) continue
    const idle = now - tab.lastUsedAt
    if (idle >= tab.closeAfterMs) {
      unload.add(tab.accountId)
      memory -= tab.memoryKB
    } else if (idle >= tab.sleepAfterMs && tab.status === 'running') {
      sleep.push(tab.accountId)
    }
  }

  if (memory > input.capKB) {
    const target = input.capKB * CAP_TARGET
    const candidates = input.tabs.filter((t) => loaded(t) && !unload.has(t.accountId))
    const plain = candidates.filter((t) => !t.alwaysOn).sort((a, b) => a.lastUsedAt - b.lastUsedAt)
    const pinned = candidates.filter((t) => t.alwaysOn).sort((a, b) => a.loadedAt - b.loadedAt)
    for (const tab of [...plain, ...pinned]) {
      if (memory <= target) break
      unload.add(tab.accountId)
      memory -= tab.memoryKB
      if (tab.alwaysOn) queue.set(tab.accountId, now)
    }
  }

  const reload: number[] = []
  let lastRotationAt = input.lastRotationAt
  if (queue.size > 0) {
    const [next] = [...queue].sort((a, b) => a[1] - b[1])[0]!
    const roomy = memory < input.capKB * CAP_REFILL
    const due = now - lastRotationAt >= input.rotationMs
    // Không mở lại ngay tab vừa phải đóng trong chính bước này.
    if ((roomy || due) && !unload.has(next)) {
      reload.push(next)
      queue.delete(next)
      lastRotationAt = now
    }
  }

  return {
    sleep: sleep.filter((id) => !unload.has(id)),
    unload: [...unload],
    reload,
    queue,
    lastRotationAt,
  }
}

/** Phần TabManager mà bộ quản lý dùng. */
export interface LifecycleTabs {
  usage(): TabUsage[]
  touchActive(): void
  sleep(accountId: number): void
  unload(accountId: number): void
  reloadInBackground(accountId: number): void
  openInBackground(accountId: number): void
  has(accountId: number): boolean
}

export interface LifecycleDeps {
  tabs: LifecycleTabs
  /** Tài khoản đang có (chưa xóa). */
  accounts(): Account[]
  settings(): TabLifecycleSettings
  /** RAM toàn app và theo pid, KB. */
  memory(): { appMemoryKB: number; byPid: Map<number, number> }
  totalSystemKB(): number
  now?(): number
  /** Khoảng cách giữa hai lần mở tab "luôn chạy" khi mở khóa. Mặc định 1500 ms. */
  openStaggerMs?: number
  /** Chỉ e2e: độ dài một "phút" và chu kỳ kiểm tra (ms), để thử nhanh. */
  minuteMs?: number
  tickMs?: number
}

/** Chạy `planLifecycle` mỗi 30 giây và áp dụng lên TabManager. */
export class TabLifecycle {
  private queue = new Map<number, number>()
  private lastRotationAt = 0
  private timer: ReturnType<typeof setInterval> | null = null

  constructor(private readonly deps: LifecycleDeps) {}

  start(): void {
    if (this.timer) return
    this.timer = setInterval(() => this.tick(), this.deps.tickMs ?? LIFECYCLE_TICK_MS)
    this.timer.unref?.()
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  capKB(): number {
    return Math.round((this.deps.totalSystemKB() * this.deps.settings().ramCapPercent) / 100)
  }

  /** Có tài khoản "luôn chạy" đang chờ lượt. */
  rotating(): boolean {
    return this.queue.size > 0
  }

  /**
   * Mở ở nền các tài khoản "luôn chạy" chưa có tab (khi mở khóa app). Mở lần lượt, cách nhau
   * `OPEN_STAGGER_MS`, để không dồn 40 trang tải cùng lúc.
   *
   * `restored`: tài khoản vừa dựng lại khi khởi động (đã có tab, chưa tải), tải sau các tài khoản "luôn
   * chạy". Chạm trần RAM thì thôi, tab còn lại tải khi người dùng bấm vào.
   */
  openAlwaysOn(restored: readonly number[] = []): void {
    const { tabs } = this.deps
    const waiting = new Set(restored)
    const pinned = this.deps
      .accounts()
      .filter((a) => a.alwaysOn && (waiting.has(a.id) || !tabs.has(a.id)))
      .map((a) => a.id)
    const always = new Set(pinned)
    const pending = [...pinned, ...restored.filter((id) => !always.has(id))]
    const step = (): void => {
      const id = pending.shift()
      if (id === undefined) return
      if (!always.has(id) && this.deps.memory().appMemoryKB >= this.capKB()) return
      try {
        // Tab dựng lại mà người dùng vừa đóng thì reloadInBackground bỏ qua, không mở lại.
        if (waiting.has(id)) tabs.reloadInBackground(id)
        else if (!tabs.has(id)) tabs.openInBackground(id)
      } catch {
        // Tài khoản vừa bị xóa: bỏ qua.
      }
      if (pending.length > 0) setTimeout(step, this.deps.openStaggerMs ?? OPEN_STAGGER_MS)
    }
    step()
  }

  tick(): Plan {
    const now = (this.deps.now ?? Date.now)()
    this.deps.tabs.touchActive()
    const settings = this.deps.settings()
    const accounts = new Map(this.deps.accounts().map((a) => [a.id, a]))
    const { appMemoryKB, byPid } = this.deps.memory()
    const tabs: PlanTab[] = this.deps.tabs.usage().map((u) => {
      const account = accounts.get(u.accountId)
      return {
        accountId: u.accountId,
        status: u.status,
        lastUsedAt: u.lastUsedAt,
        loadedAt: u.loadedAt,
        memoryKB: u.pid === null ? 0 : (byPid.get(u.pid) ?? 0),
        alwaysOn: account?.alwaysOn ?? false,
        ...idleLimits(account, settings, this.deps.minuteMs),
      }
    })
    const plan = planLifecycle({
      now,
      tabs,
      appMemoryKB,
      capKB: this.capKB(),
      rotationMs: settings.rotationMinutes * (this.deps.minuteMs ?? MINUTE),
      queue: this.queue,
      lastRotationAt: this.lastRotationAt,
    })
    for (const id of plan.unload) this.deps.tabs.unload(id)
    for (const id of plan.sleep) this.deps.tabs.sleep(id)
    for (const id of plan.reload) this.deps.tabs.reloadInBackground(id)
    this.queue = plan.queue
    this.lastRotationAt = plan.lastRotationAt
    return plan
  }
}

/** Đọc/ghi cài đặt tab trong bảng settings (giá trị không hợp lệ thì dùng mặc định). */
export function readLifecycleSettings(get: (key: string) => string | null): TabLifecycleSettings {
  const num = (key: string, fallback: number): number => {
    const v = Number(get(key))
    return get(key) !== null && Number.isInteger(v) && v > 0 ? v : fallback
  }
  const sleepAfterMinutes = num('tabs.sleepAfterMinutes', DEFAULT_LIFECYCLE.sleepAfterMinutes)
  const closeAfterMinutes = num('tabs.closeAfterMinutes', DEFAULT_LIFECYCLE.closeAfterMinutes)
  return {
    sleepAfterMinutes,
    closeAfterMinutes: Math.max(closeAfterMinutes, sleepAfterMinutes + 1),
    ramCapPercent: num('tabs.ramCapPercent', DEFAULT_LIFECYCLE.ramCapPercent),
    rotationMinutes: num('tabs.rotationMinutes', DEFAULT_LIFECYCLE.rotationMinutes),
  }
}

export function writeLifecycleSettings(
  set: (key: string, value: string) => void,
  settings: TabLifecycleSettings,
): void {
  set('tabs.sleepAfterMinutes', String(settings.sleepAfterMinutes))
  set('tabs.closeAfterMinutes', String(settings.closeAfterMinutes))
  set('tabs.ramCapPercent', String(settings.ramCapPercent))
  set('tabs.rotationMinutes', String(settings.rotationMinutes))
}
