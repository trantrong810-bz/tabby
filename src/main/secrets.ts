// Mật khẩu và khóa 2FA của tài khoản: mã hóa bằng Vault trước khi ghi vào SQLite. CHỈ CLAUDE sửa file này.
// Giao diện chỉ nhận cờ hasPassword/hasTotp và mã 2FA hiện tại; mật khẩu chỉ sang khi người dùng bấm nút
// mắt (chủ dự án chọn 1A, 2026-12-25), khóa 2FA thì không bao giờ.
import type { DatabaseSync } from 'node:sqlite'
import { NotFoundError } from '../shared/ipc-contract'
import type { AccountSecretsPatch, TotpCode } from '../shared/types'
import { totp } from './totp'
import type { Vault } from './vault'

export type SecretKind = 'password' | 'totp'

const COLUMN: Record<SecretKind, string> = { password: 'password_enc', totp: 'totp_enc' }

/** Gắn bản mã với đúng tài khoản và đúng trường. uid không bao giờ đổi. */
export const secretAad = (uid: string, kind: SecretKind): string => `account:${uid}:${kind}`

export class AccountSecrets {
  constructor(
    private readonly db: DatabaseSync,
    private readonly vault: Pick<Vault, 'encrypt' | 'decrypt'>,
  ) {}

  private uidOf(accountId: number): string {
    const row = this.db
      .prepare('SELECT uid FROM accounts WHERE id = ? AND deleted_at IS NULL')
      .get(accountId)
    if (!row) throw new NotFoundError(`account ${accountId} not found`)
    return String(row.uid)
  }

  /** Patch đã qua validateSecretsPatch. Ném LockedError nếu kho đang khóa. */
  set(accountId: number, patch: AccountSecretsPatch): void {
    const uid = this.uidOf(accountId)
    const updates: Array<[SecretKind, string | null | undefined]> = [
      ['password', patch.password],
      ['totp', patch.totpSecret],
    ]
    for (const [kind, value] of updates) {
      if (value === undefined) continue
      const blob = value === null ? null : this.vault.encrypt(value, secretAad(uid, kind))
      this.db
        .prepare(
          `UPDATE accounts SET ${COLUMN[kind]} = ?1, updated_at = ?2, edited_at = ?2 WHERE id = ?3`,
        )
        .run(blob, new Date().toISOString(), accountId)
    }
  }

  /** Giá trị đã giải mã, null nếu chưa lưu. Dùng trong main (sao chép, mã 2FA) và nút mắt. */
  reveal(accountId: number, kind: SecretKind): string | null {
    const uid = this.uidOf(accountId)
    const row = this.db
      .prepare(`SELECT ${COLUMN[kind]} AS blob FROM accounts WHERE id = ?`)
      .get(accountId)
    const blob = row?.blob
    if (typeof blob !== 'string') return null
    return this.vault.decrypt(blob, secretAad(uid, kind))
  }

  totpCode(accountId: number, nowMs: number): TotpCode {
    const secret = this.reveal(accountId, 'totp')
    if (secret === null) throw new NotFoundError(`account ${accountId} has no 2FA key`)
    return totp(secret, nowMs)
  }
}

/**
 * Xóa mọi bí mật đã mã hóa bằng kho: mật khẩu, khóa 2FA (kể cả trong Thùng rác), mật khẩu proxy,
 * cookie tải video và token MCP. Dùng khi bắt đầu lại kho vì Windows không mở được khóa cũ (bản mã không mở được nữa).
 */
export function clearAllSecrets(db: DatabaseSync, deleteSetting: (key: string) => void): void {
  db.exec('UPDATE accounts SET password_enc = NULL, totp_enc = NULL')
  db.exec('UPDATE proxies SET password_enc = NULL')
  db.exec('DELETE FROM video_cookies')
  deleteSetting('mcp.tokenEnc')
}
