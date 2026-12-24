// Xuất tài khoản ra CSV (chủ dự án chốt 2026-12-22, docs/plans/xuat-tai-khoan.md). CHỈ CLAUDE sửa
// file này: file xuất có mật khẩu chữ thường và giá trị cookie. Hàm ở đây thuần (không đọc đĩa,
// không mạng); main gọi, giao diện không bao giờ nhận mật khẩu hay cookie.
// File xuất dùng đúng khuôn file nhập (`account-import.ts`) để nhập lại được ngay.
import { csvCell, IMPORT_HEADERS, MAX_ROW_COOKIE_CHARS } from './account-import'
import { MAX_IMPORT_COOKIES, toCookieJson, validateCookieRecord, type CookieLike } from './cookies'
import { ValidationError } from './validation'

/** Một lần xuất tối đa chừng này tài khoản (app giữ dưới 1000). */
export const MAX_EXPORT_ACCOUNTS = 10000

/** Một tài khoản để xuất (main đọc từ dữ liệu, kho mật khẩu và phiên). */
export interface AccountExportRow {
  nickname: string
  typeName: string
  username: string
  /** '' nếu không lưu mật khẩu. */
  password: string
  notes: string
  /** Cookie của tên miền trang chủ loại. */
  cookies: readonly CookieLike[]
}

export interface ExportCookieCell {
  text: string
  /** Cookie bị bỏ vì file nhập sẽ không nhận. */
  dropped: number
  /** true: quá nhiều cookie hoặc quá dài, ô để trống. */
  skipped: boolean
}

/**
 * Ô Cookies: JSON một dòng kiểu Cookie-Editor. Chỉ giữ cookie mà file nhập nhận (`validateCookieRecord`),
 * vì một cookie sai làm cả dòng bị lỗi khi nhập lại. Quá 5000 cookie hoặc quá 2 MB thì để trống.
 */
export function exportCookieCell(cookies: readonly CookieLike[]): ExportCookieCell {
  if (cookies.length === 0) return { text: '', dropped: 0, skipped: false }
  const items = JSON.parse(toCookieJson([...cookies])) as unknown[]
  const kept = items.filter((item) => {
    try {
      validateCookieRecord(item)
      return true
    } catch {
      return false
    }
  })
  const dropped = items.length - kept.length
  if (kept.length === 0) return { text: '', dropped, skipped: false }
  const text = JSON.stringify(kept)
  if (kept.length > MAX_IMPORT_COOKIES || text.length > MAX_ROW_COOKIE_CHARS)
    return { text: '', dropped, skipped: true }
  return { text, dropped, skipped: false }
}

export interface AccountExportFile {
  text: string
  count: number
  /** Tổng số cookie bị bỏ vì sai định dạng. */
  droppedCookies: number
  /** Số tài khoản để trống ô Cookies vì quá nhiều cookie. */
  skippedCookieRows: number
}

/**
 * Dựng file CSV: dòng tiêu đề như file mẫu, rồi mỗi tài khoản một dòng, Stt 1, 2, 3… Có BOM để Excel
 * đọc đúng tiếng Việt; phân cách dấu phẩy, xuống dòng CRLF.
 */
export function buildAccountExportCsv(
  rows: readonly AccountExportRow[],
  lang: 'vi' | 'en',
): AccountExportFile {
  const lines = [IMPORT_HEADERS[lang].map(csvCell).join(',')]
  let droppedCookies = 0
  let skippedCookieRows = 0
  rows.forEach((row, i) => {
    const cookie = exportCookieCell(row.cookies)
    droppedCookies += cookie.dropped
    if (cookie.skipped) skippedCookieRows++
    const cells = [
      String(i + 1),
      row.nickname,
      row.typeName,
      row.username,
      row.password,
      row.notes,
      cookie.text,
    ]
    lines.push(cells.map(csvCell).join(','))
  })
  return {
    text: `\uFEFF${lines.join('\r\n')}\r\n`,
    count: rows.length,
    droppedCookies,
    skippedCookieRows,
  }
}

/** ID tài khoản giao diện gửi sang: mảng số nguyên dương, không trùng, 1–10000 phần tử. */
export function validateExportIds(v: unknown): number[] {
  if (!Array.isArray(v) || v.length === 0 || v.length > MAX_EXPORT_ACCOUNTS)
    throw new ValidationError('ids', `must be 1-${MAX_EXPORT_ACCOUNTS} account ids`)
  const seen = new Set<number>()
  for (const id of v) {
    if (typeof id !== 'number' || !Number.isSafeInteger(id) || id <= 0)
      throw new ValidationError('ids', 'must be positive integers')
    if (seen.has(id)) throw new ValidationError('ids', 'must not repeat')
    seen.add(id)
  }
  return [...seen]
}
