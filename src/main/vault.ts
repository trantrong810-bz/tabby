// Kho mã hóa. CHỈ CLAUDE sửa file này.
//
// Mã PIN 6 số (mật khẩu duy nhất của app) --Argon2id--> khóa bọc (KEK) --AES-256-GCM--> khóa dữ liệu
// (DEK, 32 byte ngẫu nhiên).
// Mọi bí mật (mật khẩu tài khoản, khóa 2FA, token MCP) mã hóa bằng DEK, kèm "associated data" ghi
// rõ bí mật thuộc về đâu, nên không chép được bản mã của tài khoản này sang tài khoản khác.
// Đổi PIN chỉ bọc lại DEK, không phải mã hóa lại dữ liệu.
// Không lưu PIN hay bản băm của nó: mở được DEK (thẻ GCM khớp) nghĩa là đúng PIN.
//
// Không dùng PIN (quyết định 2026-12-21, mặc định khi cài mới): DEK được bọc bằng Windows (Electron
// safeStorage = DPAPI, gắn với tài khoản Windows) thay cho Argon2id(PIN). Đổi qua lại chỉ bọc lại DEK
// và ghi một khóa settings duy nhất, nên tắt app giữa chừng vẫn ở trạng thái cũ hoặc mới.
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { argon2id } from 'hash-wasm'
import { LockedError } from '../shared/ipc-contract'

/** Chỗ lưu cấu hình kho (bảng settings). */
export interface VaultStore {
  get(key: string): string | null
  set(key: string, value: string): void
  delete(key: string): void
}

/** Khóa do hệ điều hành giữ (Electron safeStorage). Trên Windows: DPAPI theo tài khoản Windows. */
export interface OsKeyBox {
  available(): boolean
  encrypt(plain: Buffer): Buffer
  /** Ném lỗi nếu không giải mã được (ví dụ dữ liệu chép từ máy hoặc tài khoản Windows khác). */
  decrypt(blob: Buffer): Buffer
}

export interface KdfCost {
  /** KiB. */
  memory: number
  passes: number
  parallelism: number
}

interface KdfParams extends KdfCost {
  alg: 'argon2id'
  salt: string
}

/** Lưu trong một khóa settings duy nhất để đổi PIN là một lần ghi (không hỏng nửa chừng). */
interface StoredVault extends KdfParams {
  /** Kho tạo trước 2026-12-21 không có trường này: là `pin`. */
  mode?: 'pin'
  /** DEK đã bọc bằng KEK. */
  dek: string
}

interface StoredOsVault {
  mode: 'os'
  /** base64 của osBox.encrypt(DEK). */
  dek: string
}

/** 64 MiB, 3 lượt: khoảng 0,2–0,5 giây trên máy văn phòng; dò mật khẩu bằng GPU rất tốn. */
export const DEFAULT_KDF: KdfCost = { memory: 64 * 1024, passes: 3, parallelism: 1 }

const KEY_VAULT = 'vault'
/** Số lần sai liên tiếp và thời điểm được thử lại: lưu đĩa để tắt/mở app không xóa được. */
const KEY_FAILURES = 'vault.failures'
const KEY_BLOCKED_UNTIL = 'vault.blockedUntil'
const AAD_DEK = 'tabby:vault:dek'
const PREFIX = 'v1.'
/** Mỗi 5 lần sai liên tiếp thì phải chờ (chủ dự án, 2026-12-19). */
export const FREE_ATTEMPTS = 5
/** Lần chờ đầu (sau 5 lần sai): 1 phút. */
export const FIRST_RETRY_DELAY_MS = 60_000
/** Từ lần chờ thứ hai (sau 10, 15, 20… lần sai): 5 phút. */
export const RETRY_DELAY_MS = 5 * 60_000

/** Thời gian phải chờ sau lần sai thứ `failures` liên tiếp (0 = thử tiếp được ngay). */
export function retryDelayAfter(failures: number): number {
  if (failures <= 0 || failures % FREE_ATTEMPTS !== 0) return 0
  return failures === FREE_ATTEMPTS ? FIRST_RETRY_DELAY_MS : RETRY_DELAY_MS
}

export class VaultError extends Error {
  override name = 'VaultError'
}

/**
 * Argon2id bằng hash-wasm (WebAssembly): Electron dùng BoringSSL nên không có `crypto.argon2` của Node
 * (lỗi ERR_CRYPTO_ARGON2_NOT_SUPPORTED), và test chạy được trên Node 22.
 */
async function deriveKey(password: string, p: KdfParams): Promise<Buffer> {
  const key = await argon2id({
    password,
    salt: Buffer.from(p.salt, 'base64'),
    parallelism: p.parallelism,
    iterations: p.passes,
    memorySize: p.memory,
    hashLength: 32,
    outputType: 'binary',
  })
  return Buffer.from(key.buffer, key.byteOffset, key.byteLength)
}

/** Bản mã: "v1." + base64url(iv 12 byte | tag 16 byte | dữ liệu). */
export function seal(key: Buffer, plain: Buffer, aad: string): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', key, iv)
  cipher.setAAD(Buffer.from(aad, 'utf8'))
  const body = Buffer.concat([cipher.update(plain), cipher.final()])
  return PREFIX + Buffer.concat([iv, cipher.getAuthTag(), body]).toString('base64url')
}

/** Ném lỗi nếu sai khóa, sai `aad`, hoặc bản mã bị sửa. */
export function open(key: Buffer, blob: string, aad: string): Buffer {
  if (!blob.startsWith(PREFIX)) throw new VaultError('unknown ciphertext format')
  const raw = Buffer.from(blob.slice(PREFIX.length), 'base64url')
  if (raw.length < 28) throw new VaultError('ciphertext too short')
  const decipher = createDecipheriv('aes-256-gcm', key, raw.subarray(0, 12))
  decipher.setAAD(Buffer.from(aad, 'utf8'))
  decipher.setAuthTag(raw.subarray(12, 28))
  return Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()])
}

export interface VaultOptions {
  kdf?: KdfCost
  now?: () => number
  /** Không có thì chỉ dùng được PIN. */
  osBox?: OsKeyBox
}

export class Vault {
  private dek: Buffer | null = null
  private busy = false
  private readonly kdf: KdfCost
  private readonly now: () => number
  private readonly osBox: OsKeyBox | null

  constructor(
    private readonly store: VaultStore,
    options: VaultOptions = {},
  ) {
    this.kdf = options.kdf ?? DEFAULT_KDF
    this.now = options.now ?? Date.now
    this.osBox = options.osBox ?? null
  }

  isSetUp(): boolean {
    return this.store.get(KEY_VAULT) !== null
  }

  /** Kho đang khóa bằng PIN. Chưa có kho, hoặc Windows giữ khóa: false. */
  usesPin(): boolean {
    return this.isSetUp() && this.rawMode() !== 'os'
  }

  /** Máy này cho Windows giữ khóa không. */
  osAvailable(): boolean {
    try {
      return this.osBox?.available() ?? false
    } catch {
      return false
    }
  }

  /** Tạo kho lần đầu không có PIN (Windows giữ khóa), và mở luôn. */
  setupWithoutPin(): void {
    if (this.isSetUp()) throw new VaultError('vault already set up')
    if (!this.osAvailable()) throw new VaultError('OS key storage is not available')
    const dek = randomBytes(32)
    this.wrapWithOs(dek)
    this.dek = dek
  }

  /** Mở kho không PIN bằng khóa Windows. false nếu kho dùng PIN hoặc Windows không mở được. */
  unlockWithOs(): boolean {
    if (!this.isSetUp() || this.usesPin() || !this.osBox) return false
    let dek: Buffer
    try {
      const stored = this.storedOs()
      dek = this.osBox.decrypt(Buffer.from(stored.dek, 'base64'))
    } catch {
      return false
    }
    if (dek.length !== 32) return false
    this.dek?.fill(0)
    this.dek = dek
    return true
  }

  /** Tắt PIN: kiểm tra PIN (sai tính như mở khóa sai), rồi để Windows giữ khóa. App mở luôn. */
  async disablePin(pin: string): Promise<boolean> {
    if (!this.usesPin()) throw new VaultError('PIN is not in use')
    if (!this.osAvailable()) throw new VaultError('OS key storage is not available')
    const dek = await this.check(pin)
    if (!dek) return false
    this.wrapWithOs(dek)
    this.dek?.fill(0)
    this.dek = dek
    return true
  }

  /** Bật PIN cho kho đang mở và đang không dùng PIN. */
  async enablePin(newPin: string): Promise<void> {
    if (this.usesPin()) throw new VaultError('PIN is already in use')
    const dek = this.key()
    await this.wrap(newPin, dek)
  }

  /** Bỏ kho (khi Windows không mở được): mọi bí mật đã mã hóa coi như mất; người gọi xóa chúng. */
  reset(): void {
    this.lock()
    this.store.delete(KEY_VAULT)
    this.resetFailures()
  }

  isUnlocked(): boolean {
    return this.dek !== null
  }

  /** Mili giây còn phải chờ trước lần thử PIN tiếp theo (0 = thử được ngay). */
  retryAfterMs(): number {
    return Math.max(0, this.blockedUntil() - this.now())
  }

  private failures(): number {
    const n = Number(this.store.get(KEY_FAILURES) ?? 0)
    return Number.isInteger(n) && n > 0 ? n : 0
  }

  private blockedUntil(): number {
    const t = Number(this.store.get(KEY_BLOCKED_UNTIL) ?? 0)
    if (!Number.isFinite(t) || t <= 0) return 0
    // Đồng hồ máy bị lùi: không chờ quá mức dài nhất tính từ bây giờ (ghi lại mốc đã rút ngắn).
    const latest = this.now() + RETRY_DELAY_MS
    if (t <= latest) return t
    this.store.set(KEY_BLOCKED_UNTIL, String(latest))
    return latest
  }

  /** Tạo kho lần đầu với mã PIN đã kiểm tra (6 chữ số), và mở khóa luôn. */
  async setup(password: string): Promise<void> {
    if (this.isSetUp()) throw new VaultError('vault already set up')
    const dek = randomBytes(32)
    await this.wrap(password, dek)
    this.dek = dek
  }

  /** true nếu đúng. Sai nhiều lần thì phải chờ (`retryAfterMs`); thử trong lúc chờ trả false ngay. */
  async unlock(password: string): Promise<boolean> {
    const dek = await this.check(password)
    if (!dek) return false
    this.dek?.fill(0)
    this.dek = dek
    return true
  }

  /** Xóa khóa khỏi bộ nhớ. */
  lock(): void {
    this.dek?.fill(0)
    this.dek = null
  }

  /** Bọc lại khóa dữ liệu bằng PIN mới. false nếu PIN cũ sai (tính như một lần sai). */
  async changePassword(oldPassword: string, newPassword: string): Promise<boolean> {
    const dek = await this.check(oldPassword)
    if (!dek) return false
    try {
      await this.wrap(newPassword, dek)
      return true
    } finally {
      dek.fill(0)
    }
  }

  /** Kiểm tra PIN mà không đổi trạng thái khóa (cùng giới hạn số lần sai). */
  async verify(password: string): Promise<boolean> {
    const dek = await this.check(password)
    if (!dek) return false
    dek.fill(0)
    return true
  }

  /** Mở khóa dữ liệu bằng PIN; tính lần sai, chặn khi đang phải chờ. Trả DEK hoặc null. */
  private async check(password: string): Promise<Buffer | null> {
    if (!this.isSetUp()) throw new VaultError('vault not set up')
    if (!this.usesPin()) throw new VaultError('PIN is not in use')
    if (this.retryAfterMs() > 0 || this.busy) return null
    this.busy = true
    try {
      const dek = await this.unwrap(password)
      if (!dek) {
        this.recordFailure()
        return null
      }
      this.resetFailures()
      return dek
    } finally {
      this.busy = false
    }
  }

  /**
   * Lần thử mở khóa tạm bằng cách khác (3 tên đăng nhập) dùng chung bộ đếm sai với PIN.
   * false nếu đang phải chờ (không được thử).
   */
  canAttempt(): boolean {
    return this.isSetUp() && this.retryAfterMs() === 0 && !this.busy
  }

  /** Ghi một lần sai (cùng quy tắc chờ với PIN sai). */
  recordFailure(): void {
    const failures = this.failures() + 1
    this.store.set(KEY_FAILURES, String(failures))
    const delay = retryDelayAfter(failures)
    if (delay > 0) this.store.set(KEY_BLOCKED_UNTIL, String(this.now() + delay))
  }

  /** Đúng một lần (PIN hoặc 3 tên): bộ đếm về 0. */
  resetFailures(): void {
    if (this.failures() > 0) this.store.set(KEY_FAILURES, '0')
    if ((this.store.get(KEY_BLOCKED_UNTIL) ?? '0') !== '0') this.store.set(KEY_BLOCKED_UNTIL, '0')
  }

  encrypt(plain: string, aad: string): string {
    return seal(this.key(), Buffer.from(plain, 'utf8'), aad)
  }

  decrypt(blob: string, aad: string): string {
    return open(this.key(), blob, aad).toString('utf8')
  }

  private key(): Buffer {
    if (!this.dek) throw new LockedError()
    return this.dek
  }

  private async wrap(password: string, dek: Buffer): Promise<void> {
    const params: KdfParams = {
      alg: 'argon2id',
      salt: randomBytes(16).toString('base64'),
      ...this.kdf,
    }
    const kek = await deriveKey(password, params)
    try {
      const stored: StoredVault = { mode: 'pin', ...params, dek: seal(kek, dek, AAD_DEK) }
      this.store.set(KEY_VAULT, JSON.stringify(stored))
    } finally {
      kek.fill(0)
    }
  }

  private wrapWithOs(dek: Buffer): void {
    if (!this.osBox) throw new VaultError('OS key storage is not available')
    const stored: StoredOsVault = { mode: 'os', dek: this.osBox.encrypt(dek).toString('base64') }
    this.store.set(KEY_VAULT, JSON.stringify(stored))
  }

  /** `mode` của kho đã lưu; kho hỏng hoặc cũ (không có mode) coi là `pin`. */
  private rawMode(): 'pin' | 'os' {
    try {
      const p = JSON.parse(this.store.get(KEY_VAULT) ?? '{}') as { mode?: unknown }
      return p.mode === 'os' ? 'os' : 'pin'
    } catch {
      return 'pin'
    }
  }

  private storedOs(): StoredOsVault {
    const p = JSON.parse(this.store.get(KEY_VAULT) ?? '{}') as Partial<StoredOsVault>
    if (p.mode !== 'os' || typeof p.dek !== 'string')
      throw new VaultError('vault settings are damaged')
    return p as StoredOsVault
  }

  private async unwrap(password: string): Promise<Buffer | null> {
    const stored = this.stored()
    const kek = await deriveKey(password, stored)
    try {
      return open(kek, stored.dek, AAD_DEK)
    } catch {
      return null
    } finally {
      kek.fill(0)
    }
  }

  private stored(): StoredVault {
    const raw = this.store.get(KEY_VAULT)
    let p: Partial<StoredVault> = {}
    try {
      p = raw ? (JSON.parse(raw) as Partial<StoredVault>) : {}
    } catch {
      // rơi xuống lỗi bên dưới
    }
    if (
      (p.mode !== undefined && p.mode !== 'pin') ||
      p.alg !== 'argon2id' ||
      typeof p.dek !== 'string' ||
      typeof p.salt !== 'string' ||
      !Number.isInteger(p.memory) ||
      !Number.isInteger(p.passes) ||
      !Number.isInteger(p.parallelism)
    ) {
      throw new VaultError('vault settings are damaged')
    }
    return p as StoredVault
  }
}
