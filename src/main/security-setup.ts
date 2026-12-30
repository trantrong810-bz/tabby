// Nối kho mã hóa và khóa app với Electron: khóa do Windows giữ, tự khóa theo máy. CHỈ CLAUDE sửa.
import { powerMonitor, safeStorage } from 'electron'
import type { DatabaseSync } from 'node:sqlite'
import type { E2eEnv } from './e2e-env'
import { clearAllSecrets } from './secrets'
import { Security, type SecurityDeps } from './security'
import { Vault, type VaultStore } from './vault'

type SettingsStore = VaultStore & { delete(key: string): void }

/** Không dùng mã PIN: Windows giữ khóa dữ liệu (safeStorage = DPAPI theo tài khoản Windows). */
export function createVault(settings: VaultStore, env: E2eEnv): Vault {
  // TABBY_E2E_FORCE_PIN=1 (chỉ khi chưa đóng gói): cài mới vẫn đặt PIN như trước 2026-12-21.
  const forcePin = env.text('TABBY_E2E_FORCE_PIN') === '1'
  // E2e trên Linux không có kho khóa của hệ thống (basic_text): cho phép để thử luồng không PIN.
  if (env.text('TABBY_E2E_PLAIN_OS_KEY') === '1') safeStorage.setUsePlainTextEncryption(true)
  return new Vault(settings, {
    osBox: {
      available: () => !forcePin && safeStorage.isEncryptionAvailable(),
      encrypt: (plain) => safeStorage.encryptString(plain.toString('base64')),
      decrypt: (blob) => Buffer.from(safeStorage.decryptString(blob), 'base64'),
    },
  })
}

/** Khóa app: tự khóa khi máy nghỉ, khi khóa Windows (Win+L) hoặc máy ngủ. */
export function setupSecurity(
  deps: Omit<SecurityDeps, 'settings' | 'idleSeconds' | 'clearSecrets'> & {
    db: DatabaseSync
    settings: SettingsStore
  },
): Security {
  const { db, ...rest } = deps
  const security = new Security({
    ...rest,
    idleSeconds: () => powerMonitor.getSystemIdleTime(),
    clearSecrets: () => clearAllSecrets(db, (key) => deps.settings.delete(key)),
  })
  security.start()
  powerMonitor.on('lock-screen', () => security.lock())
  powerMonitor.on('suspend', () => security.lock())
  return security
}
