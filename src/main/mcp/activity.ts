// AI đang dùng tab nào, đang làm gì, và nút "Dừng AI" của người dùng. CHỈ CLAUDE sửa file này.
// Trạng thái dừng chỉ giữ trong bộ nhớ (tắt Tabby là hết) và chỉ người dùng đổi được, không tool nào đổi.
import type { AiAction, AiActivityKind, AiTabActivity } from '../../shared/types'
import { DeniedError } from './scope'

/** Dấu hiệu ở lại bấy lâu sau lệnh cuối, để không chớp tắt giữa hai lệnh. */
export const AI_LINGER_MS = 10_000
/** Tên ô/nút, chữ đang chờ: cắt ngắn để dòng báo không dài quá. */
export const MAX_TARGET = 28

export const STOPPED_MESSAGE =
  'the user stopped AI in this tab. Do not retry or reach it another way: tell the user. Only the user can let AI continue, in the Tabby app'

export class AiStoppedError extends DeniedError {
  override name = 'AiStoppedError'
  constructor() {
    super(STOPPED_MESSAGE)
  }
}

/** AI định làm gì trên tab. */
export interface AiDoing {
  kind: AiActivityKind
  action: AiAction
  target?: string | null
}

type Entry = Omit<AiTabActivity, 'browserId' | 'name' | 'stopped'> & { lastAt: number }

export interface AiActivityDeps {
  /** Tên cho người dùng ('' = trình duyệt "Trống"); null nếu tài khoản/trình duyệt không còn. */
  nameOf(browserId: number): string | null
  /** Trang đang chọn của trình duyệt (tool luôn làm trên trang này); null nếu chưa mở. */
  pageOf(browserId: number): number | null
  onChanged(): void
  now?(): number
}

export class AiActivity {
  private readonly entries = new Map<number, Entry>()
  /** Số lệnh đang chạy ở mỗi tab. */
  private readonly running = new Map<number, number>()
  private readonly stopped = new Set<number>()
  /** "Dừng AI ở mọi tab": chặn cả tab AI chưa dùng, trừ tab người dùng đã cho tiếp tục. */
  private stoppedAll = false
  private readonly allowed = new Set<number>()
  private readonly waiters = new Set<() => void>()
  /** Tên phần tử theo ref của lần đọc gần nhất, để ghi "Đang gõ vào ô …". */
  private readonly names = new Map<number, Map<number, string>>()
  private timer: ReturnType<typeof setTimeout> | null = null
  private readonly now: () => number

  constructor(private readonly deps: AiActivityDeps) {
    this.now = () => deps.now?.() ?? Date.now()
  }

  isStopped(browserId: number): boolean {
    return this.stopped.has(browserId) || (this.stoppedAll && !this.allowed.has(browserId))
  }

  /** Người dùng đã dừng AI ở mọi tab: không mở thêm trình duyệt "Trống". */
  assertNotAllStopped(): void {
    if (this.stoppedAll) throw new AiStoppedError()
  }

  assertAllowed(browserId: number): void {
    if (this.isStopped(browserId)) throw new AiStoppedError()
  }

  /** Ghi việc AI sắp làm trên tab; ném AiStoppedError nếu người dùng đã dừng. */
  report(browserId: number, doing: AiDoing): void {
    this.assertAllowed(browserId)
    const before = this.entries.get(browserId)
    const target = doing.target?.replace(/\s+/g, ' ').trim() ?? ''
    this.entries.set(browserId, {
      pageId: this.deps.pageOf(browserId),
      // Cùng một đợt: đã điều khiển thì lệnh đọc/chờ sau đó vẫn là "điều khiển".
      kind: before?.kind === 'control' ? 'control' : doing.kind,
      action: doing.action,
      target:
        target === ''
          ? null
          : target.length > MAX_TARGET
            ? `${target.slice(0, MAX_TARGET - 1).trimEnd()}…`
            : target,
      lastAt: this.now(),
    })
    this.changed()
  }

  /** Nhớ tên phần tử theo ref (kết quả tìm mới thay hết ref cũ, như trong trang). */
  remember(browserId: number, elements: { ref: number; name: string }[]): void {
    this.names.set(browserId, new Map(elements.map((e) => [e.ref, e.name])))
  }

  nameOfRef(browserId: number, ref: number | null | undefined): string | null {
    if (ref === null || ref === undefined) return null
    return this.names.get(browserId)?.get(ref) ?? null
  }

  /** Chạy một lệnh chạm tới các tab này: chặn nếu đã dừng, ngắt ngay khi người dùng dừng giữa chừng. */
  async guard<T>(browserIds: number[], run: () => Promise<T> | T): Promise<T> {
    for (const id of browserIds) this.assertAllowed(id)
    for (const id of browserIds) this.running.set(id, (this.running.get(id) ?? 0) + 1)
    let wake: (() => void) | undefined
    const interrupted = new Promise<never>((_resolve, reject) => {
      wake = () => {
        if (browserIds.some((id) => this.isStopped(id))) reject(new AiStoppedError())
      }
      this.waiters.add(wake)
    })
    try {
      return await Promise.race([Promise.resolve().then(run), interrupted])
    } finally {
      this.waiters.delete(wake!)
      for (const id of browserIds) {
        const left = (this.running.get(id) ?? 1) - 1
        if (left > 0) this.running.set(id, left)
        else this.running.delete(id)
        const entry = this.entries.get(id)
        if (entry) {
          entry.lastAt = this.now()
          // open_page, switch_page: trang vừa được chọn mới là trang AI dùng.
          entry.pageId = this.deps.pageOf(id) ?? entry.pageId
        }
      }
      this.changed()
    }
  }

  /** null = mọi tab. */
  stop(browserIds: number[] | null): void {
    if (browserIds === null) {
      this.stoppedAll = true
      this.allowed.clear()
      for (const id of this.entries.keys()) this.stopped.add(id)
    } else
      for (const id of browserIds) {
        this.stopped.add(id)
        this.allowed.delete(id)
      }
    for (const wake of [...this.waiters]) wake()
    this.changed()
  }

  resume(browserIds: number[] | null): void {
    if (browserIds === null) {
      this.stopped.clear()
      this.clearStopAll()
    } else
      for (const id of browserIds) {
        this.stopped.delete(id)
        if (this.stoppedAll) this.allowed.add(id)
      }
    this.changed()
  }

  /** Trình duyệt vừa đóng: hết dấu hiệu. Tài khoản bị dừng vẫn bị dừng khi mở lại. */
  closed(browserId: number): void {
    this.entries.delete(browserId)
    this.names.delete(browserId)
    if (browserId < 0) this.stopped.delete(browserId)
    this.changed()
  }

  list(): AiTabActivity[] {
    const out: AiTabActivity[] = []
    for (const browserId of new Set([...this.entries.keys(), ...this.stopped])) {
      const name = this.deps.nameOf(browserId)
      if (name === null) continue
      const entry = this.entries.get(browserId)
      out.push({
        browserId,
        pageId: entry?.pageId ?? null,
        name,
        kind: entry?.kind ?? 'view',
        action: entry?.action ?? 'read',
        target: entry?.target ?? null,
        stopped: this.isStopped(browserId),
      })
    }
    return out
  }

  private clearStopAll(): void {
    this.stoppedAll = false
    this.allowed.clear()
  }

  /** Bỏ dấu hiệu đã hết hạn, hẹn lần dọn kế tiếp, rồi báo giao diện. */
  private changed(): void {
    const now = this.now()
    let next = Infinity
    for (const [id, entry] of this.entries) {
      if (this.stopped.has(id) || this.running.has(id)) continue
      const left = entry.lastAt + AI_LINGER_MS - now
      if (left <= 0) this.entries.delete(id)
      else next = Math.min(next, left)
    }
    // Tài khoản bị dừng đã xóa thì bỏ; không còn tab dừng nào để bấm "Cho tiếp tục" thì thôi chặn tất cả.
    for (const id of this.stopped) if (this.deps.nameOf(id) === null) this.stopped.delete(id)
    if (this.stoppedAll && this.stopped.size === 0) this.clearStopAll()
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    if (next !== Infinity) {
      this.timer = setTimeout(() => this.changed(), next)
      this.timer.unref?.()
    }
    this.deps.onChanged()
  }
}
