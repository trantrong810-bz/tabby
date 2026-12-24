// Lúc nào đọc lại số liệu Muse: tự đọc khi tài khoản đang mở, đọc khi được yêu cầu, từng tài khoản một.
import type { MuseReadError, MuseUsage } from '../shared/types'
import { parseQuota, type UsageBar } from './muse-parse'
import type { MuseStore } from './muse-store'

/** Tài khoản đang mở thì đọc lại sau chừng này. */
export const AUTO_READ_MS = 30 * 60_000

/** Kết quả đọc trang. `videos`: khóa video trong Library, mới nhất trước; null = không đọc được. */
export type MuseReading = { error: MuseReadError } | { bars: UsageBar[]; videos: string[] | null }

export interface MuseWatcherDeps {
  store: MuseStore
  /** Tài khoản Muse chưa xóa; `open` = tab đang chạy hoặc ngủ (không tính tab đã đóng để trả RAM). */
  accounts(): { id: number; open: boolean }[]
  /** App đang khóa: không đọc. */
  locked(): boolean
  /** Mở trang ẩn và đọc. */
  read(accountId: number): Promise<MuseReading>
  publish(usage: MuseUsage): void
  now?: () => Date
}

interface Waiter {
  resolve(usage: MuseUsage): void
  reject(error: Error): void
}

interface QueueEntry {
  id: number
  waiters: Waiter[]
}

export class MuseWatcher {
  private readonly queue: QueueEntry[] = []
  /** Tài khoản đang đọc; null = rảnh. */
  private current: number | null = null
  /** Lúc bắt đầu lần thử đọc gần nhất của mỗi tài khoản (ms), kể cả lần lỗi. */
  private readonly lastAttempt = new Map<number, number>()
  private readonly now: () => Date

  constructor(private readonly deps: MuseWatcherDeps) {
    this.now = deps.now ?? (() => new Date())
  }

  list(): MuseUsage[] {
    return this.deps.accounts().map((account) => this.usage(account.id))
  }

  usage(accountId: number): MuseUsage {
    return { ...this.deps.store.usage(accountId), reading: this.isReading(accountId) }
  }

  request(accountIds: readonly number[]): void {
    const known = new Set(this.deps.accounts().map((account) => account.id))
    for (const id of accountIds) {
      if (!known.has(id)) continue
      if (this.queue.some((entry) => entry.id === id)) continue
      this.queue.push({ id, waiters: [] })
      this.deps.publish(this.usage(id))
    }
    this.pump()
  }

  async readNow(accountId: number): Promise<MuseUsage> {
    if (!this.isKnown(accountId)) throw new Error('not a Muse account')
    if (this.deps.locked()) throw new Error('the app is locked')
    return await new Promise<MuseUsage>((resolve, reject) => {
      let entry = this.queue.find((item) => item.id === accountId)
      if (entry === undefined) {
        entry = { id: accountId, waiters: [] }
        this.queue.push(entry)
        this.deps.publish(this.usage(accountId))
      }
      entry.waiters.push({ resolve, reject })
      this.pump()
    })
  }

  report(accountId: number, done: number, failed: number): MuseUsage {
    if (!this.isKnown(accountId)) throw new Error('not a Muse account')
    this.deps.store.addTasks(accountId, done, failed)
    this.request([accountId])
    this.deps.publish(this.usage(accountId))
    return this.usage(accountId)
  }

  tick(): void {
    if (this.deps.locked()) return
    const nowMs = this.now().getTime()
    const due: number[] = []
    for (const account of this.deps.accounts()) {
      if (!account.open) continue
      const last = this.lastAttempt.get(account.id)
      if (last !== undefined && nowMs - last < AUTO_READ_MS) continue
      if (this.queue.some((entry) => entry.id === account.id)) continue
      due.push(account.id)
    }
    this.request(due)
  }

  private isKnown(accountId: number): boolean {
    return this.deps.accounts().some((account) => account.id === accountId)
  }

  private isReading(accountId: number): boolean {
    return this.current === accountId || this.queue.some((entry) => entry.id === accountId)
  }

  private pump(): void {
    if (this.current !== null || this.deps.locked()) return
    while (this.queue.length > 0) {
      const entry = this.queue.shift()
      if (entry === undefined) return
      if (!this.isKnown(entry.id)) {
        for (const waiter of entry.waiters) waiter.reject(new Error('not a Muse account'))
        continue
      }
      this.start(entry)
      return
    }
  }

  private start(entry: QueueEntry): void {
    const id = entry.id
    this.current = id
    this.lastAttempt.set(id, this.now().getTime())
    const run = async (): Promise<void> => {
      let result: MuseReading | null = null
      let threw = false
      try {
        result = await this.deps.read(id)
      } catch {
        threw = true
      }
      this.current = null
      const exists = this.isKnown(id)
      try {
        if (exists) this.save(id, result, threw)
      } finally {
        for (const waiter of entry.waiters) {
          if (exists) waiter.resolve(this.usage(id))
          else waiter.reject(new Error('not a Muse account'))
        }
        this.pump()
      }
    }
    void run().catch(() => {})
  }

  private save(accountId: number, result: MuseReading | null, threw: boolean): void {
    const store = this.deps.store
    if (threw || result === null) {
      store.saveError(accountId, 'unreadable')
    } else if ('error' in result) {
      store.saveError(accountId, result.error)
    } else {
      if (result.videos !== null) store.saveVideos(accountId, result.videos)
      const quota = parseQuota(result.bars, this.now())
      if (quota !== null) store.saveQuota(accountId, quota)
      else store.saveError(accountId, 'unreadable')
    }
    this.deps.publish(this.usage(accountId))
  }
}
