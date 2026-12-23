import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { siteOfPageUrl } from '../../../shared/cookies'
import { accountCookieSource } from '../cookie-source'
import { CookieManagerDialog } from './CookieManagerDialog'

export interface CookieDialogProps {
  accountId: number
  /** Tên đầy đủ của tài khoản (tiêu đề hộp). */
  accountName: string
  /** Địa chỉ trang đang xem (tên miền mặc định khi thêm cookie). */
  pageUrl: string
  /** Các trang đang mở của tài khoản: mỗi trang là một chip ở bộ lọc. */
  pages: Array<{ id: number; title: string; url: string }>
  /** Trang đang xem: được chọn sẵn. */
  activePageId: number
  onClose: () => void
  /**
   * Mở từ bảng tài khoản khi tab của tài khoản đang mở: hiện nút "Tải lại tab" để trang nhận cookie
   * mới (task 4 của docs/plans/nhap-tai-khoan.md). Không có = không hiện nút.
   */
  onReloadTab?: () => void
}

/**
 * Hộp Cookie của một tài khoản, mở từ thanh địa chỉ hoặc cột Cookie của bảng tài khoản (chủ dự án
 * duyệt 2026-12-21, làm lại 2026-12-23). Main kiểm tra lại mọi dữ liệu gửi sang.
 */
export function CookieDialog({
  accountId,
  accountName,
  pageUrl,
  pages,
  activePageId,
  onClose,
  onReloadTab,
}: CookieDialogProps) {
  const { t } = useTranslation()
  const [source] = useState(() => accountCookieSource(accountId))
  /** Trang web có tên miền (bỏ trang trống, about:, trang lỗi). */
  const webPages = useMemo(
    () =>
      pages
        .map((p) => ({ id: p.id, title: p.title, site: siteOfPageUrl(p.url) }))
        .filter((p) => p.site !== ''),
    [pages],
  )
  return (
    <CookieManagerDialog
      title={t('cookies.title', { name: accountName })}
      source={source}
      pages={webPages}
      activePageId={activePageId}
      pageUrl={pageUrl}
      onClose={onClose}
      extraActions={
        onReloadTab && (
          <button
            type="button"
            className="btn"
            title={t('accounts.reloadTabHint')}
            onClick={onReloadTab}
          >
            {t('accounts.reloadTab')}
          </button>
        )
      }
    />
  )
}
