import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import type { AccountType, TabState } from '../../../shared/types'
import { BackIcon, ForwardIcon, ReloadIcon } from './icons'
import { TypeIcon } from './TypeIcon'

export interface AddressBarProps {
  tab: TabState
  onBack: () => void
  onForward: () => void
  onReload: () => void
  /** Chuỗi người dùng gõ (đã trim, không rỗng); main tự thêm https:// nếu thiếu. */
  onNavigate: (url: string) => void
  /** Tên tài khoản của tab, hiện trước ô địa chỉ để không nhầm tài khoản. */
  accountLabel?: string
  /** Loại của tài khoản đang xem (để vẽ icon loại). */
  accountType?: Pick<AccountType, 'name' | 'icon' | 'autoIcon'> | null
  /**
   * Trang chủ của tài khoản (ui-dot-4): ô địa chỉ chỉ đọc (`readOnly`, vẫn chọn/copy được,
   * `title` = t('address.readOnly')), Enter không gọi onNavigate. Lùi/Tiến/Tải lại vẫn dùng được.
   */
  readOnly?: boolean
}

/**
 * Nút Lùi/Tiến/Tải lại (nhãn t('address.back' | 'address.forward' | 'address.reload'),
 * Lùi/Tiến bị disabled theo canGoBack/canGoForward) và ô địa chỉ `<input type="url">`
 * nhãn t('address.label'), hiện tab.url và cập nhật khi tab.url đổi. Enter → onNavigate.
 */
export function AddressBar({
  tab,
  onBack,
  onForward,
  onReload,
  onNavigate,
  accountLabel,
  accountType,
  readOnly,
}: AddressBarProps) {
  const { t } = useTranslation()
  const [value, setValue] = useState(tab.url)
  const [prevUrl, setPrevUrl] = useState(tab.url)

  if (prevUrl !== tab.url) {
    setPrevUrl(tab.url)
    setValue(tab.url)
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (readOnly) return
    const next = value.trim()
    if (next.length > 0) onNavigate(next)
  }

  // noValidate: ô kiểu url; không có thì trình duyệt chặn "google.com" (thiếu https://), Enter không làm gì.
  return (
    <form onSubmit={handleSubmit} className="address-bar" noValidate>
      <button
        type="button"
        className="btn btn-icon btn-sm"
        aria-label={t('address.back')}
        title={t('address.back')}
        disabled={!tab.canGoBack}
        onClick={onBack}
      >
        <BackIcon />
      </button>
      <button
        type="button"
        className="btn btn-icon btn-sm"
        aria-label={t('address.forward')}
        title={t('address.forward')}
        disabled={!tab.canGoForward}
        onClick={onForward}
      >
        <ForwardIcon />
      </button>
      <button
        type="button"
        className="btn btn-icon btn-sm"
        aria-label={t('address.reload')}
        title={t('address.reload')}
        onClick={onReload}
      >
        <ReloadIcon />
      </button>
      {accountLabel && (
        <span className="address-account" title={accountLabel}>
          {accountType && <TypeIcon type={accountType} />}
          <span className="address-account-label">{accountLabel}</span>
        </span>
      )}
      <input
        type="url"
        className="input address-input"
        aria-label={t('address.label')}
        value={value}
        onChange={(event) => setValue(event.target.value)}
        readOnly={readOnly}
        title={readOnly ? t('address.readOnly') : undefined}
        autoComplete="off"
        spellCheck={false}
      />
    </form>
  )
}
