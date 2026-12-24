// Tìm và lọc danh sách dòng trong hộp nhập tài khoản (chủ dự án 2026-12-22, chọn 1B 2B 3A 4A).
// Chỉ để xem: nút nhập, "Chép dòng lỗi" và bảng tổng kết vẫn tính cả file (4A).
import type { AccountImportRow, AccountImportRowResult } from '../../shared/types'
import { normalizeText } from '../../shared/text'

/** Nhóm Trạng thái của bộ lọc. "failed" = dòng hợp lệ nhưng nhập không được. */
export type ImportStatusFilter = 'valid' | 'error' | 'duplicate' | 'imported' | 'failed'
export const IMPORT_STATUS_FILTERS: readonly ImportStatusFilter[] = [
  'valid',
  'error',
  'duplicate',
  'imported',
  'failed',
]

/** Các nhóm Có/Không: cookie và mật khẩu (2B), ghi chú (chủ dự án 2026-12-22). */
export type YesNo = 'yes' | 'no'

export interface ImportFilter {
  text: string
  statuses: ReadonlySet<ImportStatusFilter>
  /** Khóa loại: `id:<typeId>` cho loại có trong app, `name:<tên trong file>` cho loại chưa có. */
  types: ReadonlySet<string>
  cookies: ReadonlySet<YesNo>
  passwords: ReadonlySet<YesNo>
  notes: ReadonlySet<YesNo>
}

export const EMPTY_IMPORT_FILTER: ImportFilter = {
  text: '',
  statuses: new Set(),
  types: new Set(),
  cookies: new Set(),
  passwords: new Set(),
  notes: new Set(),
}

type Result = AccountImportRowResult | 'importing' | undefined

/** Khóa loại của một dòng (cùng cách gộp với bảng tổng kết). */
export function importTypeKey(row: Pick<AccountImportRow, 'typeId' | 'typeName'>): string {
  return row.typeId !== null ? `id:${row.typeId}` : `name:${row.typeName}`
}

/** Nhóm Trạng thái của một dòng, theo kết quả nhập nếu đã nhập. Đang nhập thì tính như Hợp lệ. */
export function importStatusOf(row: AccountImportRow, result: Result): ImportStatusFilter {
  if (result && result !== 'importing') {
    if (result.ok) return 'imported'
    return result.reason === 'duplicate' ? 'duplicate' : 'failed'
  }
  if (row.status === 'error') return 'error'
  if (row.status === 'duplicate') return 'duplicate'
  return 'valid'
}

export function hasImportFilter(f: ImportFilter): boolean {
  return f.statuses.size + f.types.size + f.cookies.size + f.passwords.size + f.notes.size > 0
}

/**
 * Dòng khớp bộ lọc: trong một nhóm chọn nhiều chip là "hoặc", giữa các nhóm là "và" (như màn Quản lý
 * tài khoản). Ô tìm so (không phân biệt hoa thường, dấu) với Stt, Tên gợi nhớ, Loại (tên trong file
 * và tên trong app), Tên đăng nhập, Ghi chú và chữ ở cột Trạng thái (1B).
 */
export function matchesImportFilter(
  row: AccountImportRow,
  result: Result,
  filter: ImportFilter,
  texts: { typeName: string; status: string },
): boolean {
  if (filter.statuses.size > 0 && !filter.statuses.has(importStatusOf(row, result))) return false
  if (filter.types.size > 0 && !filter.types.has(importTypeKey(row))) return false
  const yn = (v: boolean): YesNo => (v ? 'yes' : 'no')
  if (filter.cookies.size > 0 && !filter.cookies.has(yn(row.cookieCount > 0))) return false
  if (filter.passwords.size > 0 && !filter.passwords.has(yn(row.hasPassword))) return false
  if (filter.notes.size > 0 && !filter.notes.has(yn(row.notes.trim() !== ''))) return false
  const q = normalizeText(filter.text.trim())
  if (q === '') return true
  return [
    row.stt,
    row.nickname,
    row.typeName,
    texts.typeName,
    row.username,
    row.notes,
    texts.status,
  ]
    .map(normalizeText)
    .some((field) => field.includes(q))
}

/** Lớp màu của chip lọc Trạng thái: cùng màu với nhãn ở cột Trạng thái ("Nhập không được" là lỗi). */
export function importStatusChipClass(status: ImportStatusFilter): string {
  const kind = status === 'failed' ? 'error' : status
  return `import-status-chip import-status-${kind}`
}
