const FIELDS = [
  'name',
  'homeUrl',
  'color',
  'nickname',
  'username',
  'notes',
  'tags',
  'password',
  'totpSecret',
  'sleepAfterMinutes',
  'closeAfterMinutes',
  'identityCookie',
  'cookies',
] as const
export type FormField = (typeof FIELDS)[number]

/**
 * Lỗi từ main tới renderer có dạng "Error invoking remote method '...': ValidationError: homeUrl: ...".
 * Tách ra tên trường để hiện câu dễ hiểu dưới đúng ô; không tách được thì trả null.
 */
export function fieldFromError(err: unknown): FormField | null {
  const message = err instanceof Error ? err.message : String(err)
  const match = /ValidationError: (\w+):/.exec(message)
  const field = match?.[1]
  return FIELDS.find((f) => f === field) ?? null
}
