// Lúc nào đọc lại số liệu Muse: tự đọc khi tài khoản đang mở, đọc khi được yêu cầu, từng tài khoản một.
import type { MuseReadError, MuseUsage } from '../shared/types'
import { parseQuota, type MuseTask, type UsageBar } from './muse-parse'
import type { MuseStore } from './muse-store'

/** Tài khoản đang mở thì đọc lại sau chừng này. */
export const AUTO_READ_MS = 30 * 60_000
/** Lần đọc hỏng thì thử lại sau chừng này, tối đa MAX_RETRIES lần liền nhau. */
export const RETRY_MS = 2 * 60_000
export const MAX_RETRIES = 3
/** Hai lần đọc do trang có việc hoặc video mới cách nhau ít nhất chừng này. */
export const MIN_GAP_MS = 60_000

/**
 * Kết quả đọc trang. `videos`: khóa video trong Library, mới nhất trước; `tasks`: việc trong Activity;
 * null = không đọc được. `pending`: có việc vừa xong hoặc đang chạy, chưa tính được, cần đọc lại.
 */
export type MuseReading =
  | { error: MuseReadError }
  | { bars: UsageBar[]; videos: string[] | null; tasks: MuseTask[] | null; pending?: boolean }

export interface MuseWatcherDeps {
  store: MuseStore
  /** Tài khoản Muse chưa xóa; `open` = tab đang chạy hoặc ngủ (không tính tab đã đóng để trả RAM). */
  accounts(): { id: number; open: boolean }[]
  /** App đang khóa: không đọc. */
  locked(): boolean
  /** Mở trang ẩn và đọc. */
  read(accountId: number): Promise<MuseReading>
  /** Khóa video và việc đang thấy trên trang đang mở; null = không biết. */
  peek?(accountId: number): Promise<string[] | null>
  publish(usage: MuseUsage): void
  now?: () => Date
  /** Chỉ cho kịch bản e2e; mặc định MIN_GAP_MS. */
  minGapMs?: number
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
  /** Số lần đọc hỏng liền nhau của mỗi tài khoản. */
  private readonly failures = new Map<number, number>()
  /** Khóa đã từng thấy trên trang đang mở của mỗi tài khoản. */
  private readonly seen = new Map<number, Set<string>>()
  /** Tài khoản đang có khóa mới chưa đọc. */
  private readonly hasNew = new Set<number>()
  /** Tài khoản đang có lần gọi peek chưa xong. */
  private readonly peeking = new Set<number>()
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
      if (this.isQueued(id)) continue
      this.queue.push({ id, waiters: [] })
      this.hasNew.delete(id)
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
        this.hasNew.delete(accountId)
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
    const toQueue: number[] = []
    for (const account of this.deps.accounts()) {
      const id = account.id
      if (account.open) {
        if (this.deps.peek !== undefined && !this.peeking.has(id)) this.startPeek(id)
        if (this.isDue(id, nowMs) && !this.isQueued(id)) toQueue.push(id)
      }
      if (this.hasNew.has(id) && this.current !== id) {
        if (this.isQueued(id)) {
          this.hasNew.delete(id)
        } else if (this.gapOk(id, nowMs)) {
          toQueue.push(id)
        }
      }
    }
    // Kể cả khi không có gì mới: chạy tiếp hàng đang chờ từ lúc app khóa.
    this.request(toQueue)
  }

  private isKnown(accountId: number): boolean {
    return this.deps.accounts().some((account) => account.id === accountId)
  }

  private isReading(accountId: number): boolean {
    return this.current === accountId || this.isQueued(accountId)
  }

  private isQueued(accountId: number): boolean {
    return this.queue.some((entry) => entry.id === accountId)
  }

  private gapOk(accountId: number, nowMs: number): boolean {
    const last = this.lastAttempt.get(accountId)
    return last === undefined || nowMs - last >= (this.deps.minGapMs ?? MIN_GAP_MS)
  }

  private isDue(accountId: number, nowMs: number): boolean {
    const last = this.lastAttempt.get(accountId)
    if (last === undefined) return true
    const failures = this.failures.get(accountId) ?? 0
    const gap = failures >= 1 && failures <= MAX_RETRIES ? RETRY_MS : AUTO_READ_MS
    return nowMs - last >= gap
  }

  private startPeek(accountId: number): void {
    this.peeking.add(accountId)
    const run = async (): Promise<void> => {
      let keys: string[] | null
      try {
        keys = (await this.deps.peek?.(accountId)) ?? null
      } catch {
        keys = null
      }
      this.peeking.delete(accountId)
      this.applyPeek(accountId, keys)
    }
    void run().catch(() => {})
  }

  private applyPeek(accountId: number, keys: string[] | null): void {
    if (this.deps.locked()) return
    if (!this.isKnown(accountId)) return
    if (keys === null) return

    const known = this.seen.get(accountId)
    if (known === undefined) {
      this.seen.set(accountId, new Set(keys))
      return
    }

    let fresh = false
    for (const key of keys) {
      if (known.has(key)) continue
      known.add(key)
      fresh = true
    }
    if (!fresh) return

    this.hasNew.add(accountId)
    this.queueNew(accountId)
  }

  private queueNew(accountId: number): void {
    if (this.current === accountId) return
    if (this.isQueued(accountId)) {
      this.hasNew.delete(accountId)
      return
    }
    if (!this.gapOk(accountId, this.now().getTime())) return
    this.request([accountId])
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
    this.hasNew.delete(id)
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
    let failed: boolean

    if (threw || result === null) {
      store.saveError(accountId, 'unreadable')
      failed = true
    } else if ('error' in result) {
      store.saveError(accountId, result.error)
      failed = result.error !== 'signedOut'
    } else {
      if (result.videos !== null) store.saveVideos(accountId, result.videos)
      if (result.tasks !== null) store.saveTasks(accountId, result.tasks)
      const quota = parseQuota(result.bars, this.now())
      if (quota !== null) store.saveQuota(accountId, quota)
      else store.saveError(accountId, 'unreadable')
      store.saveReads(accountId, {
        videosFailed: result.videos === null,
        tasksFailed: result.tasks === null,
      })
      if (result.pending === true) this.hasNew.add(accountId)
      failed = quota === null || result.videos === null || result.tasks === null
    }

    this.failures.set(accountId, failed ? (this.failures.get(accountId) ?? 0) + 1 : 0)
    this.deps.publish(this.usage(accountId))
  }
}
