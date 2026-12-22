import type { TFunction } from 'i18next'
import type { AccountImportRow } from '../../shared/types'

/** Lý do dòng lỗi, không có tiền tố "Lỗi: ". */
export function accountImportReason(t: TFunction, row: AccountImportRow): string {
  const code = row.error
  if (!code) return ''
  if (code === 'badField') {
    return t(`accountImport.error.${code}`, {
      field: t(`accountImport.field.${row.errorDetail ?? ''}`),
    })
  }
  if (code === 'badCookies') {
    return t(`accountImport.error.${code}`, { count: Number(row.errorDetail) })
  }
  return t(`accountImport.error.${code}`)
}
