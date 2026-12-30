// Kênh IPC: Kho mã hóa, mã PIN, mật khẩu và mã 2FA. CHỈ CLAUDE sửa file này.
import { IPC } from '../../shared/ipc-contract'
import {
  validateAutoLockMinutes,
  validateBoolean,
  validateCopyField,
  validateId,
  validatePin,
  validatePinAttempt,
  validateSecretsPatch,
  validateUsernameAttempt,
} from '../../shared/validation'
import type { Handle, IpcDeps } from './types'

export function registerVault(handle: Handle, { security, activity }: IpcDeps): void {
  handle(IPC.vaultStatus, () => security.status())
  handle(IPC.vaultSetup, (pin) => security.setup(validatePin(pin)))
  handle(IPC.vaultUnlock, (pin) => security.unlock(validatePinAttempt(pin)))
  handle(IPC.vaultLock, () => security.lock())
  handle(IPC.vaultChangePin, (oldPin, newPin) =>
    security.changePin(validatePinAttempt(oldPin, 'oldPin'), validatePin(newPin, 'newPin')),
  )
  handle(IPC.vaultSetAutoLock, (minutes) =>
    security.setAutoLockMinutes(validateAutoLockMinutes(minutes)),
  )
  handle(IPC.vaultLockSnapshot, () => security.lockSnapshot())
  handle(IPC.vaultDisablePin, (pin) => security.disablePin(validatePinAttempt(pin)))
  handle(IPC.vaultEnablePin, (pin) => security.enablePin(validatePin(pin)))
  handle(IPC.vaultReset, () => security.resetVault())
  handle(IPC.vaultUnlockUsernames, (names) =>
    security.unlockWithUsernames(validateUsernameAttempt(names)),
  )
  handle(IPC.vaultSetUsernameUnlock, (enabled) =>
    security.setUsernameUnlock(validateBoolean(enabled)),
  )
  handle(IPC.accountsSetSecrets, (id, patch) => {
    const accountId = validateId(id)
    const checked = validateSecretsPatch(patch)
    const account = security.setSecrets(accountId, checked)
    activity.secretsChanged(accountId, checked)
    return account
  })
  handle(IPC.accountsRevealPassword, (id) => security.revealPassword(validateId(id)))
  handle(IPC.accountsCopy, (id, field) => security.copy(validateId(id), validateCopyField(field)))
  handle(IPC.accountsTotp, (id) => security.totp(validateId(id)))
}
