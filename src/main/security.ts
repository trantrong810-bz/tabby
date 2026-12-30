// Mã PIN (mật khẩu duy nhất), khóa/mở app, tự khóa, và thao tác với bí mật của tài khoản. CHỈ CLAUDE sửa file này.
import { NotFoundError } from '../shared/ipc-contract'
import type { Repository } from '../shared/repository-contract'
import type {
  Account,
  AccountSecretsPatch,
  CopyField,
  TotpCode,
  VaultStatus,
  LockSnapshot,
} from '../shared/types'
import type { ClipboardGuard } from './clipboard'
import type { AccountSecrets } from './secrets'
import type { Vault, VaultStore } from './vault'

const KEY_AUTO_LOCK = 'vault.autoLockMinutes'
/**
 * Bản cũ (trước 2026-12-19) có PIN riêng mã hóa trong settings, bên cạnh mật khẩu chính.
 * Nay mã PIN chính là mật khẩu mở kho (mật khẩu chính cũ 6 số trở thành PIN), nên xóa dòng này khi mở app.
 */
const LEGACY_KEY_PIN = 'pin.enc'
const KEY_USERNAME_UNLOCK = 'pin.usernameUnlock'
export const DEFAULT_AUTO_LOCK_MINUTES = 15
/** Kiểm tra máy rảnh mỗi 30 giây. */
export const IDLE_CHECK_MS = 30_000

export interface SecurityDeps {
  vault: Vault
  settings: VaultStore & { delete(key: string): void }
  secrets: AccountSecrets
  repo: Pick<Repository, 'listAccounts' | 'getAccount'>
  clipboard: ClipboardGuard
  /** Số giây máy không có thao tác chuột/bàn phím (powerMonitor.getSystemIdleTime). */
  idleSeconds(): number
  /** Gọi mỗi lần trạng thái đổi (renderer hiện/bỏ màn khóa). */
  publish(status: VaultStatus): void
  /** Sau khi mở khóa (lần đầu hoặc sau khi khóa). */
  onUnlocked(): void | Promise<void>
  /** Sau khi khóa: ẩn trang web, xóa clipboard. */
  onLocked(): void
  /** Ảnh nền mờ đã chụp lúc khóa (lock-snapshot.ts); null nếu không có. */
  lockSnapshot?(): LockSnapshot | null
  /**
   * Xóa mọi bí mật đã mã hóa (mật khẩu, 2FA, mật khẩu proxy, token MCP) khi bắt đầu lại kho vì
   * Windows không mở được khóa cũ. Tài khoản, cookie, cài đặt giữ nguyên.
   */
  clearSecrets(): void
  now?: () => number
}

export class Security {
  private timer: ReturnType<typeof setInterval> | null = null
  /** Khóa tạm: khóa dữ liệu vẫn trong bộ nhớ (tab vẫn chạy), nhưng giao diện, IPC và MCP bị chặn. */
  private pinLocked = false
  /** Kho không PIN mà Windows không mở được khóa (dữ liệu chép từ máy/tài khoản Windows khác). */
  private osFailed = false

  constructor(private readonly deps: SecurityDeps) {
    if (deps.settings.get(LEGACY_KEY_PIN) !== null) deps.settings.delete(LEGACY_KEY_PIN)
  }

  private get now(): number {
    return (this.deps.now ?? Date.now)()
  }

  autoLockMinutes(): number {
    const raw = this.deps.settings.get(KEY_AUTO_LOCK)
    const n = raw === null ? DEFAULT_AUTO_LOCK_MINUTES : Number(raw)
    return Number.isInteger(n) && n >= 0 ? n : DEFAULT_AUTO_LOCK_MINUTES
  }

  status(): VaultStatus {
    const { vault } = this.deps
    const state = !vault.isSetUp()
      ? 'setup'
      : this.osFailed
        ? 'osFailed'
        : !vault.isUnlocked()
          ? 'locked'
          : this.pinLocked
            ? 'pin'
            : 'unlocked'
    const usernameUnlock = this.deps.settings.get(KEY_USERNAME_UNLOCK) !== '0'
    return {
      state,
      retryAfterMs: vault.retryAfterMs(),
      autoLockMinutes: this.autoLockMinutes(),
      usernameUnlock,
      usernameUnlockAvailable: usernameUnlock && this.usernames().size >= 3,
      pinEnabled: vault.usesPin(),
      canDisablePin: vault.osAvailable(),
    }
  }

  /** Dùng được app (đã mở khóa và không đang khóa PIN). IPC và MCP dựa vào hàm này. */
  isUnlocked(): boolean {
    return this.deps.vault.isUnlocked() && !this.pinLocked
  }

  /** Bắt đầu kiểm tra máy rảnh để tự khóa. */
  start(): void {
    this.stop()
    this.timer = setInterval(() => this.checkIdle(), IDLE_CHECK_MS)
    this.timer.unref?.()
  }

  stop(): void {
    if (this.timer) clearInterval(this.timer)
    this.timer = null
  }

  /** Khóa nếu đang mở và máy đã rảnh quá số phút cài đặt. */
  checkIdle(): void {
    const minutes = this.autoLockMinutes()
    if (minutes === 0 || !this.isUnlocked() || !this.deps.vault.usesPin()) return
    if (this.deps.idleSeconds() >= minutes * 60) this.lock()
  }

  /**
   * Lúc mở app, trước khi hiện giao diện. Cài mới và Windows giữ được khóa: tạo kho không PIN
   * (mặc định, quyết định 2026-12-21). Kho không PIN: mở bằng Windows. Kho có PIN: chờ nhập PIN.
   */
  async boot(): Promise<VaultStatus> {
    const { vault } = this.deps
    if (vault.isUnlocked()) return this.status()
    if (!vault.isSetUp()) {
      if (!vault.osAvailable()) return this.changed()
      vault.setupWithoutPin()
      await this.deps.onUnlocked()
      return this.changed()
    }
    if (vault.usesPin()) return this.changed()
    if (vault.unlockWithOs()) {
      this.osFailed = false
      await this.deps.onUnlocked()
    } else {
      this.osFailed = true
    }
    return this.changed()
  }

  /** Tắt PIN (app đang mở): đúng PIN thì Windows giữ khóa. Sai tính như mở khóa sai. */
  async disablePin(pin: string): Promise<{ ok: boolean; status: VaultStatus }> {
    const { vault } = this.deps
    if (!this.isUnlocked() || !vault.usesPin() || !vault.osAvailable())
      return { ok: false, status: this.status() }
    const ok = await vault.disablePin(pin)
    return { ok, status: this.changed() }
  }

  /** Bật PIN (app đang mở, đang không dùng PIN). */
  async enablePin(newPin: string): Promise<VaultStatus> {
    if (!this.isUnlocked() || this.deps.vault.usesPin()) return this.status()
    await this.deps.vault.enablePin(newPin)
    return this.changed()
  }

  /** Khi `osFailed`: xóa bí mật không mở được nữa, tạo kho mới (không PIN nếu được). */
  async resetVault(): Promise<VaultStatus> {
    if (!this.osFailed) return this.status()
    this.deps.clearSecrets()
    this.deps.vault.reset()
    this.osFailed = false
    return this.boot()
  }

  /** Tạo kho lần đầu bằng mã PIN 6 số. */
  async setup(pin: string): Promise<VaultStatus> {
    await this.deps.vault.setup(pin)
    await this.deps.onUnlocked()
    return this.changed()
  }

  /**
   * Mở bằng mã PIN: khi mở app (`locked`, giải mã kho) hoặc khi đang khóa tạm (`pin`, chỉ kiểm tra).
   * Sai thì giữ trạng thái; sai nhiều lần thì phải chờ (`retryAfterMs`).
   */
  async unlock(pin: string): Promise<VaultStatus> {
    if (this.isUnlocked() || !this.deps.vault.usesPin()) return this.status()
    if (this.pinLocked) {
      if (await this.deps.vault.verify(pin)) return this.leavePin()
      return this.changed()
    }
    if (await this.deps.vault.unlock(pin)) {
      await this.deps.onUnlocked()
      return this.changed()
    }
    return this.changed()
  }

  /**
   * Hỏi lại PIN trước thao tác nhạy cảm (xuất file proxy có mật khẩu) khi app đang mở. Sai tính
   * như mở khóa sai (cùng thời gian chờ). Không dùng PIN: chỉ nhận `null` (giao diện đã hỏi xác nhận).
   */
  async verifyPin(pin: string | null): Promise<boolean> {
    if (!this.isUnlocked()) return false
    if (!this.deps.vault.usesPin()) return pin === null
    if (pin === null) return false
    return this.deps.vault.verify(pin)
  }

  /** Ảnh nền mờ cho màn khóa; chỉ trả khi đang khóa (mở rồi thì không lộ ảnh trang ra nữa). */
  lockSnapshot(): LockSnapshot | null {
    if (this.isUnlocked()) return null
    return this.deps.lockSnapshot?.() ?? null
  }

  /** Khóa tạm: giữ khóa dữ liệu (tab vẫn chạy, nhận tin), chặn giao diện, IPC và MCP. */
  lock(): VaultStatus {
    // Không dùng PIN thì không có khóa app (nút, tự khóa, khóa màn hình Windows, máy ngủ).
    if (!this.isUnlocked() || !this.deps.vault.usesPin()) return this.status()
    this.pinLocked = true
    this.afterLock()
    return this.changed()
  }

  /** Khóa hẳn: xóa khóa dữ liệu khỏi bộ nhớ, lần mở sau phải nhập PIN để giải mã kho. */
  hardLock(): VaultStatus {
    if (!this.deps.vault.isUnlocked()) return this.status()
    const wasUsable = this.isUnlocked()
    this.deps.vault.lock()
    this.pinLocked = false
    if (wasUsable) this.afterLock()
    return this.changed()
  }

  /** Khi `pin`: mở bằng 3 tên đăng nhập; sai dùng chung bộ đếm và thời gian chờ với PIN sai. */
  async unlockWithUsernames(names: string[]): Promise<VaultStatus> {
    if (!this.pinLocked) return this.status()
    const status = this.status()
    if (!status.usernameUnlockAvailable || !this.deps.vault.canAttempt()) return status
    const known = this.usernames()
    const given = new Set(names.map(normalizeName))
    const ok = given.size === 3 && [...given].every((n) => n !== '' && known.has(n))
    if (ok) {
      this.deps.vault.resetFailures()
      return this.leavePin()
    }
    this.deps.vault.recordFailure()
    return this.changed()
  }

  setUsernameUnlock(enabled: boolean): VaultStatus {
    this.deps.settings.set(KEY_USERNAME_UNLOCK, enabled ? '1' : '0')
    return this.changed()
  }

  private afterLock(): void {
    void this.deps.clipboard.clearNow().catch(() => undefined)
    this.deps.onLocked()
  }

  private async leavePin(): Promise<VaultStatus> {
    this.pinLocked = false
    await this.deps.onUnlocked()
    return this.changed()
  }

  /** Tên đăng nhập (chữ thường, bỏ khoảng trắng hai đầu) của các tài khoản đang có (không tính Thùng rác). */
  private usernames(): Set<string> {
    const names = new Set<string>()
    for (const a of this.deps.repo.listAccounts()) {
      const n = normalizeName(a.username ?? '')
      if (n !== '') names.add(n)
    }
    return names
  }

  /** Đổi mã PIN (bọc lại khóa dữ liệu). false nếu PIN hiện tại sai (tính như một lần sai). */
  async changePin(oldPin: string, newPin: string): Promise<boolean> {
    if (!this.deps.vault.usesPin()) return false
    const ok = await this.deps.vault.changePassword(oldPin, newPin)
    this.changed()
    return ok
  }

  setAutoLockMinutes(minutes: number): VaultStatus {
    this.deps.settings.set(KEY_AUTO_LOCK, String(minutes))
    return this.changed()
  }

  setSecrets(accountId: number, patch: AccountSecretsPatch): Account {
    this.deps.secrets.set(accountId, patch)
    return this.account(accountId)
  }

  /** Người dùng bấm nút mắt ở hộp Sửa tài khoản. Không nối vào MCP. */
  revealPassword(accountId: number): string | null {
    return this.deps.secrets.reveal(accountId, 'password')
  }

  async copy(accountId: number, field: CopyField): Promise<void> {
    let value: string | null
    if (field === 'username') value = this.account(accountId).username
    else if (field === 'password') value = this.deps.secrets.reveal(accountId, 'password')
    else value = this.deps.secrets.totpCode(accountId, this.now).code
    if (value === null || value === '')
      throw new NotFoundError(`account ${accountId} has no ${field}`)
    await this.deps.clipboard.copy(value)
  }

  totp(accountId: number): TotpCode {
    return this.deps.secrets.totpCode(accountId, this.now)
  }

  private account(accountId: number): Account {
    const account = this.deps.repo.getAccount(accountId)
    if (!account) throw new NotFoundError(`account ${accountId} not found`)
    return account
  }

  private changed(): VaultStatus {
    const status = this.status()
    this.deps.publish(status)
    return status
  }
}

function normalizeName(s: string): string {
  return s.trim().toLowerCase()
}
