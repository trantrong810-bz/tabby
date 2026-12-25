// Lịch tự kiểm tra proxy: 15 phút một lần, lỗi hai lần liền mới báo, mất mạng thì không báo.
import type { ProxyCheckResult } from '../shared/types'

/** Mỗi proxy đang theo dõi được kiểm tra lại sau chừng này. */
export const PROXY_CHECK_MS = 15 * 60_000
/** Lỗi lần đầu thì kiểm tra lại sau chừng này rồi mới báo. */
export const PROXY_CONFIRM_MS = 60_000

export interface ProxyMonitorDeps {
  /** Proxy của các trình duyệt đang mở và proxy đang có cảnh báo; có thể trùng. */
  watched(): number[]
  /** Kết nối thử qua proxy, không lưu gì; null = proxy không còn. Có thể ném lỗi (app vừa khóa). */
  probe(id: number): Promise<ProxyCheckResult | null>
  /** Lưu kết quả vào danh sách proxy. */
  record(id: number, result: ProxyCheckResult): void
  /** Máy có mạng không (thử thẳng, không qua proxy). Có thể ném lỗi: coi như không có mạng. */
  online(): Promise<boolean>
  /** App đang khóa: không kiểm tra. */
  locked(): boolean
  /** Proxy lỗi hai lần liền. */
  down(id: number): void
}

export class ProxyMonitor {
  private readonly checkedAt = new Map<number, number>()
  private readonly busy = new Set<number>()
  private readonly pending = new Map<number, ReturnType<typeof setTimeout>>()
  private stopped = false

  constructor(private readonly deps: ProxyMonitorDeps) {}

  /** Gọi mỗi phút: kiểm tra các proxy tới hạn. */
  tick(): void {
    if (this.stopped || this.deps.locked()) return
    const ids = new Set(this.deps.watched())
    for (const id of ids) {
      if (this.busy.has(id) || this.pending.has(id)) continue
      const at = this.checkedAt.get(id)
      if (at !== undefined && Date.now() - at < PROXY_CHECK_MS) continue
      void this.check(id, false)
    }
  }

  /** Trang web hoặc nút Kiểm tra vừa thấy proxy lỗi: coi là lỗi lần một, hẹn kiểm tra lại. */
  failed(id: number): void {
    if (this.stopped || this.busy.has(id) || this.pending.has(id)) return
    this.schedule(id)
  }

  stop(): void {
    this.stopped = true
    for (const timer of this.pending.values()) clearTimeout(timer)
    this.pending.clear()
  }

  private schedule(id: number): void {
    if (this.stopped || this.pending.has(id)) return
    const timer = setTimeout(() => {
      this.pending.delete(id)
      if (this.stopped) return
      if (this.deps.locked()) {
        this.checkedAt.delete(id)
        return
      }
      void this.check(id, true)
    }, PROXY_CONFIRM_MS)
    this.pending.set(id, timer)
  }

  private async check(id: number, second: boolean): Promise<void> {
    if (this.stopped || this.deps.locked() || this.busy.has(id)) return
    this.busy.add(id)
    try {
      await this.run(id, second)
    } catch {
      // không để lỗi thoát ra ngoài
    } finally {
      this.busy.delete(id)
    }
  }

  private async run(id: number, second: boolean): Promise<void> {
    let result: ProxyCheckResult | null
    try {
      result = await this.deps.probe(id)
    } catch {
      result = null
    }
    if (this.stopped) return
    if (!result) {
      this.checkedAt.delete(id)
      return
    }
    if (result.ok) {
      this.deps.record(id, result)
      this.checkedAt.set(id, Date.now())
      return
    }
    const online = await this.isOnline()
    if (this.stopped) return
    if (!online) {
      this.checkedAt.delete(id)
      return
    }
    this.deps.record(id, result)
    this.checkedAt.set(id, Date.now())
    if (second) this.deps.down(id)
    else this.schedule(id)
  }

  private async isOnline(): Promise<boolean> {
    try {
      return await this.deps.online()
    } catch {
      return false
    }
  }
}
