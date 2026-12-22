import { ValidationError } from '../../shared/validation'

/** Tên ô bị lỗi trong ValidationError (cả khi lỗi đi qua IPC thành chuỗi). */
export function errorField(err: unknown): string | null {
  if (err instanceof ValidationError) return err.field
  const message = err instanceof Error ? err.message : String(err)
  return /ValidationError: (\w+):/.exec(message)?.[1] ?? null
}

/**
 * Chạy hàm kiểm tra nhiều lần để lấy hết các ô sai, không chỉ ô đầu tiên (rà soát giao diện đợt 3,
 * mục 18): mỗi lần gặp ô sai thì thay ô đó bằng giá trị đúng trong `safe` rồi kiểm tra lại.
 * `safe` liệt kê các ô được báo dưới ô nhập; ô khác sai thì dừng (báo lỗi chung).
 * Trả danh sách ô sai theo thứ tự gặp; rỗng = hợp lệ.
 */
export function collectFieldErrors(
  validate: (raw: Record<string, unknown>) => unknown,
  raw: Record<string, unknown>,
  safe: Record<string, Record<string, unknown>>,
): string[] {
  const fields: string[] = []
  let current = { ...raw }
  for (let i = 0; i <= Object.keys(safe).length; i++) {
    try {
      validate(current)
      return fields
    } catch (err) {
      const field = errorField(err)
      if (field === null || !(field in safe) || fields.includes(field)) return fields
      fields.push(field)
      current = { ...current, ...safe[field] }
    }
  }
  return fields
}
