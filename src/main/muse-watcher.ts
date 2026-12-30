// Lúc nào đọc lại số liệu Muse: khi mở app, định kỳ cho tài khoản đang mở, và khi được yêu cầu.
import type { MusePart, MuseReadError, MuseUsage } from '../shared/types'
import { mergeChat, type MuseMessage } from './muse-chats'
import { parseQuota, type UsageBar } from './muse-parse'
import type { MuseStore } from './muse-store'

/** Khung chat của tài khoản đang xem hoặc đang chạy: đọc lại sau chừng này. */
export const CHATS_READ_MS = 5 * 60_000
/** Hạn mức của tài khoản đang mở, và khung chat của tài khoản đang ngủ: đọc lại sau chừng này. */
export const AUTO_READ_MS = 30 * 60_000
/** Phần đọc hỏng thì thử lại sau chừng này, tối đa MAX_RETRIES lần liền nhau. */
export const RETRY_MS = 2 * 60_000
export const MAX_RETRIES = 3
/** Số trang ẩn mở cùng lúc. */
export const MAX_PARALLEL = 3

/** closed: chưa mở, hoặc tab đã đóng để trả RAM. */
export type MuseAccountState = 'viewing' | 'running' | 'sleeping' | 'closed'

/** Cần đọc phần nào. `known`: tin hôm nay đã lưu; `full`: đọc kỹ, không dừng sớm. */
export interface MuseAsk {
  quota: boolean
  chats: { known: Record<string, MuseMessage[]>; full: boolean } | null
}

export interface MuseChatsReading {
  chats: { id: string; messages: MuseMessage[] }[]
  /** Có chat không đọc được: lưu phần đọc được, vẫn báo lỗi. */
  incomplete: boolean
}

/** Phần không được hỏi, hoặc hỏi mà không đọc được, là null. */
export type MuseReading =
  { error: MuseReadError } | { bars: UsageBar[] | null; chats: MuseChatsReading | null }

export interface MuseWatcherDeps {
  store: MuseStore
  /** Tài khoản Muse chưa xóa. */
  accounts(): { id: number; state: MuseAccountState }[]
  /** App đang khóa: không đọc. */
  locked(): boolean
  /** Mở trang ẩn và đọc. */
  read(accountId: number, ask: MuseAsk): Promise<MuseReading>
  publish(usage: MuseUsage): void
  now?: () => Date
}

interface Waiter {
  resolve: (usage: MuseUsage) => void
  reject: (error: Error) => void
}

interface Round {
  accountId: number
  quota: boolean
  chats: boolean
  full: boolean
  /** Người dùng bấm: đứng trước các lượt tự động. */
  user: boolean
  seq: number
  running: boolean
  waiters: Waiter[]
  /**
   * Đọc nhiều tài khoản một lúc: hạn mức của tất cả trước, khung chat sau. 'quota': lượt chỉ đọc hạn mức,
   * lúc bắt đầu thì tách phần chat ra lượt sau. 'chats': chờ tới khi không còn lượt 'quota' nào.
   */
  phase: 'quota' | 'chats' | null
}

interface Track {
  quotaTried: number | null
  chatsTried: number | null
  quotaFailures: number
  chatsFailures: number
  /** null = chưa đọc chat tốt lần nào trong phiên này. */
  chatsGood: boolean | null
}

const STATE_RANK: Record<MuseAccountState, number> = {
  viewing: 0,
  running: 1,
  sleeping: 2,
  closed: 3,
}

export class MuseWatcher {
  private rounds: Round[] = []
  private seq = 0
  private started = false
  private readonly tracks = new Map<number, Track>()
  private readonly now: () => Date

  constructor(private readonly deps: MuseWatcherDeps) {
    this.now = deps.now ?? (() => new Date())
  }

  list(): MuseUsage[] {
    return this.deps.accounts().map((account) => this.usage(account.id))
  }

  usage(accountId: number): MuseUsage {
    const stored = this.deps.store.usage(accountId)
    const pending = this.pendingParts(accountId)
    return { ...stored, reading: pending.quota, chatsReading: pending.chats }
  }

  request(accountIds: readonly number[], parts: readonly MusePart[]): void {
    const known = new Set(this.deps.accounts().map((account) => account.id))
    const want = { quota: parts.includes('quota'), chats: parts.includes('chats') }
    if (!want.quota && !want.chats) return
    const ids = accountIds.filter((id) => known.has(id))
    const quotaFirst = want.quota && want.chats && ids.length > 1
    for (const id of ids) {
      const before = this.pendingParts(id)
      this.addRound(id, want, { user: true, full: true, quotaFirst })
      this.publishIfChanged(id, before)
    }
    this.pump()
  }

  readNow(accountId: number, parts: readonly MusePart[]): Promise<MuseUsage> {
    if (!this.deps.accounts().some((account) => account.id === accountId)) {
      return Promise.reject(new Error('not a Muse account'))
    }
    if (this.deps.locked()) return Promise.reject(new Error('the app is locked'))
    const want = { quota: parts.includes('quota'), chats: parts.includes('chats') }
    if (!want.quota && !want.chats) return Promise.resolve(this.usage(accountId))

    const before = this.pendingParts(accountId)
    const round = this.addRound(accountId, want, { user: true, full: true })
    // Có người đang chờ kết quả của riêng tài khoản này: đọc một lượt, không đợi các tài khoản khác.
    round.phase = null
    this.publishIfChanged(accountId, before)
    const promise = new Promise<MuseUsage>((resolve, reject) => {
      round.waiters.push({ resolve, reject })
    })
    this.pump()
    return promise
  }

  tick(): void {
    if (this.deps.locked()) return
    const accounts = this.deps.accounts()
    if (!this.started) {
      this.started = true
      for (const account of accounts) {
        this.addRound(
          account.id,
          { quota: true, chats: true },
          { user: false, full: true, quotaFirst: accounts.length > 1 },
        )
      }
      this.pump()
      return
    }

    const now = this.now().getTime()
    for (const account of accounts) {
      const pending = this.pendingParts(account.id)
      const want = {
        quota: !pending.quota && this.due(account.id, 'quota', account.state, now),
        chats: !pending.chats && this.due(account.id, 'chats', account.state, now),
      }
      if (!want.quota && !want.chats) continue
      this.addRound(account.id, want, {
        user: false,
        full: this.track(account.id).chatsGood !== true,
      })
    }
    this.pump()
  }

  private pendingParts(accountId: number): { quota: boolean; chats: boolean } {
    const rounds = this.rounds.filter((round) => round.accountId === accountId)
    return {
      quota: rounds.some((round) => round.quota),
      chats: rounds.some((round) => round.chats),
    }
  }

  private publishIfChanged(accountId: number, before: { quota: boolean; chats: boolean }): void {
    const after = this.pendingParts(accountId)
    if (after.quota !== before.quota || after.chats !== before.chats) {
      this.deps.publish(this.usage(accountId))
    }
  }

  /** Gộp vào lượt đang chờ của tài khoản, hoặc thêm lượt mới. */
  private addRound(
    accountId: number,
    parts: { quota: boolean; chats: boolean },
    options: { user: boolean; full: boolean; quotaFirst?: boolean },
  ): Round {
    const queued = this.rounds.find((round) => round.accountId === accountId && !round.running)
    if (queued !== undefined) {
      queued.quota = queued.quota || parts.quota
      queued.chats = queued.chats || parts.chats
      if (queued.chats) queued.full = queued.full || options.full || options.user
      if (options.user) queued.user = true
      // Đang có người chờ kết quả của lượt này thì giữ nguyên một lượt.
      if (options.quotaFirst && queued.waiters.length === 0) queued.phase = 'quota'
      return queued
    }
    const round: Round = {
      accountId,
      quota: parts.quota,
      chats: parts.chats,
      full: options.full || options.user,
      user: options.user,
      seq: this.seq++,
      running: false,
      waiters: [],
      phase: options.quotaFirst ? 'quota' : null,
    }
    this.rounds.push(round)
    return round
  }

  private pump(): void {
    if (this.deps.locked()) return
    const states = new Map(this.deps.accounts().map((account) => [account.id, account.state]))
    this.rounds = this.rounds.filter((round) => {
      if (round.running || states.has(round.accountId)) return true
      this.rejectRound(round, new Error('not a Muse account'))
      return false
    })

    for (;;) {
      const running = this.rounds.filter((round) => round.running)
      if (running.length >= MAX_PARALLEL) return
      const busy = new Set(running.map((round) => round.accountId))
      let best: Round | undefined
      for (const round of this.rounds) {
        if (round.running || busy.has(round.accountId) || this.held(round)) continue
        if (best === undefined || this.before(round, best, states)) best = round
      }
      if (best === undefined) return
      best.running = true
      if (best.phase === 'quota' && best.chats) this.splitChats(best)
      void this.run(best)
    }
  }

  /** Phần chat chờ mọi lượt hạn mức; lượt người dùng bấm thì không chờ các lượt tự động. */
  private held(round: Round): boolean {
    return (
      round.phase === 'chats' &&
      this.rounds.some((other) => other.phase === 'quota' && (other.user || !round.user))
    )
  }

  private splitChats(round: Round): void {
    round.chats = false
    this.rounds.push({
      ...round,
      quota: false,
      chats: true,
      running: false,
      waiters: [],
      phase: 'chats',
    })
  }

  private before(a: Round, b: Round, states: Map<number, MuseAccountState>): boolean {
    if (a.user !== b.user) return a.user
    const rankA = STATE_RANK[states.get(a.accountId) ?? 'closed']
    const rankB = STATE_RANK[states.get(b.accountId) ?? 'closed']
    if (rankA !== rankB) return rankA < rankB
    return a.seq < b.seq
  }

  private async run(round: Round): Promise<void> {
    const at = this.now().getTime()
    const track = this.track(round.accountId)
    if (round.quota) track.quotaTried = at
    if (round.chats) track.chatsTried = at

    const known = this.deps.store.chats(round.accountId)
    const ask: MuseAsk = {
      quota: round.quota,
      chats: round.chats ? { known, full: round.full } : null,
    }
    let reading: MuseReading
    try {
      reading = await this.deps.read(round.accountId, ask)
    } catch {
      reading = { error: 'unreadable' }
    }

    if (!this.deps.accounts().some((account) => account.id === round.accountId)) {
      this.rounds = this.rounds.filter((r) => r !== round)
      this.rejectRound(round, new Error('not a Muse account'))
      this.pump()
      return
    }

    try {
      this.save(round, reading, known)
    } catch {
      // Lỗi khi lưu không được làm kẹt hàng chờ.
    }

    this.rounds = this.rounds.filter((r) => r !== round)
    const usage = this.usage(round.accountId)
    this.deps.publish(usage)
    this.resolveRound(round, usage)
    this.pump()
  }

  private save(round: Round, reading: MuseReading, known: Record<string, MuseMessage[]>): void {
    const id = round.accountId
    const track = this.track(id)
    const store = this.deps.store

    if ('error' in reading) {
      const error = reading.error
      if (round.quota || error === 'signedOut') store.saveError(id, error)
      if (round.chats) store.saveChatsRead(id, error)
      if (error === 'signedOut') {
        if (round.quota) track.quotaFailures = 0
        if (round.chats) track.chatsFailures = 0
      } else {
        if (round.quota) track.quotaFailures += 1
        if (round.chats) track.chatsFailures += 1
      }
      if (round.chats) track.chatsGood = false
      return
    }

    let failed = false
    if (round.quota) {
      const quota = reading.bars === null ? null : parseQuota(reading.bars, this.now())
      if (quota === null) {
        store.saveError(id, 'unreadable')
        track.quotaFailures += 1
        failed = true
      } else {
        store.saveQuota(id, quota)
        track.quotaFailures = 0
      }
    }

    if (round.chats) {
      if (new Date(track.chatsTried ?? 0).toDateString() !== this.now().toDateString()) {
        // Qua nửa đêm giữa chừng: tin vừa đọc là của hôm qua, bỏ và đọc lại sau ít phút.
        track.chatsFailures += 1
        track.chatsGood = false
      } else if (reading.chats === null) {
        store.saveChatsRead(id, 'unreadable')
        track.chatsFailures += 1
        track.chatsGood = false
        failed = true
      } else {
        const chats = reading.chats.chats.map((chat) => ({
          id: chat.id,
          messages: mergeChat(known[chat.id] ?? [], chat.messages),
        }))
        store.saveChats(id, chats)
        const incomplete = reading.chats.incomplete
        store.saveChatsRead(id, incomplete ? 'partial' : null)
        if (incomplete) {
          track.chatsFailures += 1
          track.chatsGood = false
          failed = true
        } else {
          track.chatsFailures = 0
          track.chatsGood = true
        }
      }
    }

    if (!failed) store.clearSignedOut(id)
  }

  private due(accountId: number, part: MusePart, state: MuseAccountState, now: number): boolean {
    const track = this.track(accountId)
    const tried = part === 'quota' ? track.quotaTried : track.chatsTried
    const failures = part === 'quota' ? track.quotaFailures : track.chatsFailures
    if (tried === null) return state !== 'closed'
    if (failures >= 1 && failures <= MAX_RETRIES) return now - tried >= RETRY_MS
    if (state === 'closed') return false
    const interval = part === 'chats' && state !== 'sleeping' ? CHATS_READ_MS : AUTO_READ_MS
    return now - tried >= interval
  }

  private track(accountId: number): Track {
    let track = this.tracks.get(accountId)
    if (track === undefined) {
      track = {
        quotaTried: null,
        chatsTried: null,
        quotaFailures: 0,
        chatsFailures: 0,
        chatsGood: null,
      }
      this.tracks.set(accountId, track)
    }
    return track
  }

  private rejectRound(round: Round, error: Error): void {
    const waiters = round.waiters
    round.waiters = []
    for (const waiter of waiters) waiter.reject(error)
  }

  private resolveRound(round: Round, usage: MuseUsage): void {
    const waiters = round.waiters
    round.waiters = []
    for (const waiter of waiters) waiter.resolve(usage)
  }
}
