import type { TFunction } from 'i18next'
import type { AccountImportRow } from '../../shared/types'

/** Lý do dòng lỗi, không có tiền tố "Lỗi: " (DeepSeek viết thân, task 3a). */
export function accountImportReason(t: TFunction, row: AccountImportRow): string {
  void t
  return row.error ?? ''
}
