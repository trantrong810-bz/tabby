import { useEffect, useState } from 'react'
import type { LockSnapshot, VaultStatus } from '../../shared/types'
import { BLUR_BEHIND_LOCK } from '../../shared/lock-options'
import { LockBackdrop } from './components/LockBackdrop'
import { LockScreen } from './components/LockScreen'
import { useVault } from './hooks/useVault'

/**
 * Lớp khóa tạm (trang `#lock`, main đặt trên cùng cửa sổ, nền trong suốt): hộp nhập PIN phủ lên app
 * đang chạy, phía sau là lớp tối nhẹ (chủ dự án chọn N2, 2026-12-20). Chỉ vẽ khi khóa tạm (`pin`);
 * mở khóa xong main gỡ lớp này khỏi cửa sổ.
 */
export function LockOverlayApp() {
  const [vault, setVault] = useVault()
  const [snapshot, setSnapshot] = useState<LockSnapshot | null>(null)
  const state = vault?.state ?? null

  useEffect(() => {
    document.documentElement.classList.add('lock-overlay')
    return () => document.documentElement.classList.remove('lock-overlay')
  }, [])

  // BLUR_BEHIND_LOCK (đang tắt): lấy ảnh app main chụp lúc khóa để vẽ mờ phía sau hộp PIN.
  useEffect(() => {
    if (!BLUR_BEHIND_LOCK || state !== 'pin') return
    let alive = true
    const timer = setTimeout(() => {
      void window.api.getLockSnapshot().then(
        (s) => {
          if (alive) setSnapshot(s)
        },
        () => undefined,
      )
    }, 350)
    return () => {
      alive = false
      clearTimeout(timer)
      setSnapshot(null)
    }
  }, [state])

  if (vault === null || vault.state !== 'pin') return null
  const apply = async (next: Promise<VaultStatus>): Promise<VaultStatus> => {
    const status = await next
    setVault(status)
    return status
  }
  return (
    <LockScreen
      status={vault}
      onSetup={(pin) => apply(window.api.setupVault(pin))}
      onUnlock={(pin) => apply(window.api.unlockVault(pin))}
      onUnlockUsernames={(names) => apply(window.api.unlockWithUsernames(names))}
      backdrop={
        BLUR_BEHIND_LOCK && snapshot ? (
          <LockBackdrop snapshot={snapshot} />
        ) : (
          <div className="lock-dim" aria-hidden="true" data-testid="lock-dim" />
        )
      }
    />
  )
}
