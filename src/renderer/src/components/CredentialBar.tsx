import { useCallback, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Account, CopyField, TotpCode } from '../../../shared/types'
import { ChevronDownIcon, KeyIcon } from './icons'
import { MenuList, type MenuEntry } from './MenuList'

export interface CredentialBarProps {
  /** Tài khoản của tab đang xem. */
  account: Account
  /** Menu mở/đóng (để ẩn trang trong lúc menu đè lên vùng trang). */
  onPopupChange?: (open: boolean) => void
}

/**
 * Nút "Đăng nhập ▾" cạnh thanh địa chỉ để chép thông tin đăng nhập (rà soát giao diện đợt 3, mục 15A).
 * Trước đây là 3 nút + mã 2FA nằm ngang, bóp thanh địa chỉ còn ~25px ở cửa sổ 1280 và đè lên nó ở 900.
 * - Không có username, không hasPassword, không hasTotp → trả null.
 * - Menu: "Chép tên đăng nhập" (khi có username), "Chép mật khẩu" (khi hasPassword), "Chép mã 2FA"
 *   kèm mã hiện tại và số giây còn lại (khi hasTotp). Mật khẩu không bao giờ hiện.
 * - Mã 2FA chỉ lấy khi menu đang mở: gọi getTotpCode lúc mở và mỗi giây, dọn khi đóng/đổi tài khoản.
 *   Lỗi khi lấy mã thì bỏ qua (giữ mã cũ).
 * - Chép xong: hiện "Đã chép…" (role=status) nổi dưới nút trong 3 giây, không chiếm chỗ thanh công cụ.
 * - Menu thả xuống đè lên vùng trang (WebContentsView vẽ trên HTML) nên báo onPopupChange để ẩn trang.
 */
export function CredentialBar({ account, onPopupChange }: CredentialBarProps) {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const [totp, setTotp] = useState<TotpCode | null>(null)
  // Lúc chép gần nhất; "Đã chép…" hiện 3 giây rồi tự ẩn.
  const [copiedAt, setCopiedAt] = useState<number | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)

  const accountId = account.id
  const hasUsername = Boolean(account.username)
  const hasPassword = account.hasPassword
  const hasTotp = account.hasTotp

  useEffect(() => {
    if (!hasTotp || !open) return
    let cancelled = false
    const load = (): void => {
      void window.api.getTotpCode(accountId).then(
        (next) => {
          if (!cancelled) setTotp(next)
        },
        () => {
          // Bỏ qua lỗi, giữ mã cũ.
        },
      )
    }
    load()
    const timer = setInterval(load, 1000)
    return () => {
      cancelled = true
      clearInterval(timer)
    }
  }, [accountId, hasTotp, open])

  // Đổi tài khoản thì đóng menu, bỏ mã cũ (đặt lại state ngay khi vẽ, không cần effect).
  const [prevAccountId, setPrevAccountId] = useState(accountId)
  if (prevAccountId !== accountId) {
    setPrevAccountId(accountId)
    setOpen(false)
    setTotp(null)
  }

  useEffect(() => {
    onPopupChange?.(open)
  }, [open, onPopupChange])

  useEffect(() => {
    return () => onPopupChange?.(false)
  }, [onPopupChange])

  useEffect(() => {
    if (!open) return
    const onDown = (event: MouseEvent): void => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', onDown)
    return () => document.removeEventListener('mousedown', onDown)
  }, [open])

  useEffect(() => {
    if (copiedAt === null) return
    const timer = setTimeout(() => setCopiedAt(null), 3000)
    return () => clearTimeout(timer)
  }, [copiedAt])

  const copy = useCallback(
    async (field: CopyField): Promise<void> => {
      try {
        await window.api.copyAccountField(accountId, field)
      } catch {
        return
      }
      setCopiedAt(Date.now())
    },
    [accountId],
  )

  if (!hasUsername && !hasPassword && !hasTotp) return null

  const totpLabel = totp
    ? t('credentials.copyTotpWithCode', { code: totp.code, seconds: totp.secondsLeft })
    : t('credentials.copyTotp')
  const items: MenuEntry[] = [
    ...(hasUsername ? [{ label: t('credentials.copyUsername'), field: 'username' as const }] : []),
    ...(hasPassword ? [{ label: t('credentials.copyPassword'), field: 'password' as const }] : []),
    ...(hasTotp ? [{ label: totpLabel, field: 'totp' as const }] : []),
  ].map(({ label, field }) => ({ label, onSelect: () => void copy(field) }))

  const close = (): void => {
    setOpen(false)
    buttonRef.current?.focus()
  }

  return (
    <div className="credential-bar" role="group" aria-label={t('credentials.label')} ref={rootRef}>
      <button
        ref={buttonRef}
        type="button"
        className="btn btn-sm credential-button"
        aria-haspopup="menu"
        aria-expanded={open}
        title={t('credentials.label')}
        onClick={() => setOpen((value) => !value)}
      >
        <KeyIcon />
        <span>{t('credentials.menu')}</span>
        <ChevronDownIcon />
      </button>
      {open && <MenuList className="menu credential-menu" items={items} onClose={close} />}
      {copiedAt !== null && (
        <span role="status" className="credential-copied">
          {t('credentials.copied')}
        </span>
      )}
    </div>
  )
}
