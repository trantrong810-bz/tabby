// Lưu số liệu tài khoản Muse: hạn mức (muse_quota), tin hôm nay trong các khung chat (muse_messages: chỉ
// mã tin và loại tin) và lần đọc khung chat gần nhất (muse_chat_reads).
import type { DatabaseSync } from 'node:sqlite'
import type { MuseQuota, MuseReadError, MuseUsage } from '../shared/types'
import { countChat, type MuseMessage, type MuseMessageKind } from './muse-chats'

export type StoredMuseUsage = Omit<MuseUsage, 'reading' | 'chatsReading'>

type QuotaRow = {
  week_used: number | null
  week_resets_on: string | null
  extra_used: number | null
  extra_left: number | null
  read_at: string | null
  error: string | null
}

type ChatReadsRow = {
  read_at: string | null
  error: string | null
}

type MessageRow = {
  chat_id: string
  message_id: string
  kind: string
  videos: number
  seconds: number | null
}

export class MuseStore {
  constructor(
    private readonly db: DatabaseSync,
    private readonly now: () => Date = () => new Date(),
  ) {}

  usage(accountId: number): StoredMuseUsage {
    const quota = this.db
      .prepare(
        `SELECT week_used, week_resets_on, extra_used, extra_left, read_at, error
           FROM muse_quota WHERE account_id = ?`,
      )
      .get(accountId) as unknown as QuotaRow | undefined
    const chatReads = this.db
      .prepare('SELECT read_at, error FROM muse_chat_reads WHERE account_id = ?')
      .get(accountId) as unknown as ChatReadsRow | undefined

    let videosToday = 0
    let videoSecondsToday = 0
    let videosWithoutLength = 0
    let requestsToday = 0
    let requestsWithVideo = 0
    for (const messages of Object.values(this.chats(accountId))) {
      const count = countChat(messages)
      videosToday += count.videos
      videoSecondsToday += count.seconds
      videosWithoutLength += count.withoutLength
      requestsToday += count.requests
      requestsWithVideo += count.withVideo
    }

    const storedQuota: MuseQuota | null =
      quota !== undefined && quota.read_at !== null
        ? {
            weekUsed: quota.week_used,
            weekResetsOn: quota.week_resets_on,
            extraUsed: quota.extra_used,
            extraLeft: quota.extra_left,
          }
        : null

    return {
      accountId,
      quota: storedQuota,
      readAt: quota?.read_at ?? null,
      error: (quota?.error ?? null) as MuseReadError | null,
      videosToday,
      videoSecondsToday,
      videosWithoutLength,
      requestsToday,
      requestsWithVideo,
      chatsReadAt: chatReads?.read_at ?? null,
      chatsError: (chatReads?.error ?? null) as MuseReadError | null,
    }
  }

  saveQuota(accountId: number, quota: MuseQuota): void {
    this.db
      .prepare(
        `INSERT INTO muse_quota
           (account_id, week_used, week_resets_on, extra_used, extra_left, read_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(account_id) DO UPDATE SET
           week_used = excluded.week_used,
           week_resets_on = excluded.week_resets_on,
           extra_used = excluded.extra_used,
           extra_left = excluded.extra_left,
           read_at = excluded.read_at,
           error = NULL`,
      )
      .run(
        accountId,
        quota.weekUsed,
        quota.weekResetsOn,
        quota.extraUsed,
        quota.extraLeft,
        this.now().toISOString(),
      )
  }

  saveError(accountId: number, error: MuseReadError): void {
    this.db
      .prepare(
        `INSERT INTO muse_quota (account_id, error) VALUES (?, ?)
         ON CONFLICT(account_id) DO UPDATE SET error = excluded.error`,
      )
      .run(accountId, error)
  }

  clearSignedOut(accountId: number): void {
    this.db
      .prepare(`UPDATE muse_quota SET error = NULL WHERE account_id = ? AND error = 'signedOut'`)
      .run(accountId)
  }

  /** Tin hôm nay của từng khung chat, cũ nhất trước. */
  chats(accountId: number): Record<string, MuseMessage[]> {
    const rows = this.db
      .prepare(
        `SELECT chat_id, message_id, kind, videos, seconds
           FROM muse_messages
          WHERE account_id = ? AND day = ?
          ORDER BY seq`,
      )
      .all(accountId, this.today()) as unknown as MessageRow[]

    const out: Record<string, MuseMessage[]> = {}
    for (const row of rows) {
      const message: MuseMessage = {
        id: row.message_id,
        kind: row.kind as MuseMessageKind,
        videos: row.videos,
      }
      if (row.seconds !== null) message.seconds = row.seconds
      const list = out[row.chat_id] ?? []
      list.push(message)
      out[row.chat_id] = list
    }
    return out
  }

  saveChats(
    accountId: number,
    chats: readonly { id: string; messages: readonly MuseMessage[] }[],
  ): void {
    const day = this.today()
    const deleteOtherDays = this.db.prepare(
      'DELETE FROM muse_messages WHERE account_id = ? AND day <> ?',
    )
    const deleteChat = this.db.prepare(
      'DELETE FROM muse_messages WHERE account_id = ? AND chat_id = ? AND day = ?',
    )
    const insert = this.db.prepare(
      `INSERT INTO muse_messages (account_id, chat_id, seq, message_id, day, kind, videos, seconds)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    )

    this.db.exec('BEGIN')
    try {
      deleteOtherDays.run(accountId, day)
      for (const chat of chats) {
        deleteChat.run(accountId, chat.id, day)
        chat.messages.forEach((message, seq) => {
          insert.run(
            accountId,
            chat.id,
            seq,
            message.id,
            day,
            message.kind,
            message.videos,
            message.seconds ?? null,
          )
        })
      }
      this.db.exec('COMMIT')
    } catch (error) {
      this.db.exec('ROLLBACK')
      throw error
    }
  }

  saveChatsRead(accountId: number, error: MuseReadError | null): void {
    if (error === null || error === 'partial') {
      this.db
        .prepare(
          `INSERT INTO muse_chat_reads (account_id, read_at, error) VALUES (?, ?, ?)
           ON CONFLICT(account_id) DO UPDATE SET read_at = excluded.read_at, error = excluded.error`,
        )
        .run(accountId, this.now().toISOString(), error)
      return
    }
    this.db
      .prepare(
        `INSERT INTO muse_chat_reads (account_id, read_at, error) VALUES (?, NULL, ?)
         ON CONFLICT(account_id) DO UPDATE SET error = excluded.error`,
      )
      .run(accountId, error)
  }

  private today(): string {
    const now = this.now()
    const month = String(now.getMonth() + 1).padStart(2, '0')
    const day = String(now.getDate()).padStart(2, '0')
    return `${now.getFullYear()}-${month}-${day}`
  }
}
