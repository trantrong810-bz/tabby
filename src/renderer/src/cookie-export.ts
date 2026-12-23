import type { TFunction } from 'i18next'
import type { CookieExportFormat } from '../../shared/types'
import type { MenuEntry } from './components/MenuList'

export type CookieExportTarget = 'copy' | 'file'
export type OnCookieExport = (target: CookieExportTarget, format: CookieExportFormat) => void

/**
 * Năm cách xuất cookie, dùng chung cho mọi chỗ xuất cookie (chủ dự án, 2026-12-23): nút Xuất và menu
 * chuột phải của hộp Cookie, nút chép ở cột Cookie của bảng tài khoản.
 */
export function cookieExportItems(t: TFunction, onExport: OnCookieExport): MenuEntry[] {
  return [
    { label: t('cookies.copyJson'), onSelect: () => onExport('copy', 'json') },
    { label: t('cookies.copyNetscape'), onSelect: () => onExport('copy', 'netscape') },
    { label: t('cookies.copyHeader'), onSelect: () => onExport('copy', 'header') },
    { label: t('cookies.fileJson'), onSelect: () => onExport('file', 'json') },
    { label: t('cookies.fileNetscape'), onSelect: () => onExport('file', 'netscape') },
  ]
}
