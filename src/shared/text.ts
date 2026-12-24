// Dùng chung main và giao diện. CHỈ CLAUDE sửa file này.
/**
 * Chuẩn hóa chuỗi để so khớp không phân biệt hoa thường và dấu tiếng Việt.
 * Trả về chuỗi chữ thường, đã bỏ hết dấu kết hợp (NFD) và chuyển đ/Đ thành d.
 */
export function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '') // remove combining diacritics
    .toLowerCase()
    .replace(/đ/g, 'd') // 'Đ'/'đ' do not decompose in NFD
}

/** Tài khoản khớp chuỗi tìm: đúng ID, hoặc chứa trong tên, tên đăng nhập, ghi chú, nhãn. */
export function accountMatches(
  account: {
    id: number
    nickname: string
    username: string | null
    notes: string
    tags: string[]
  },
  query: string,
): boolean {
  const q = normalizeText(query.trim())
  if (q === '') return true
  return (
    String(account.id) === q ||
    normalizeText(account.nickname).includes(q) ||
    (account.username !== null && normalizeText(account.username).includes(q)) ||
    normalizeText(account.notes).includes(q) ||
    account.tags.some((tag) => normalizeText(tag).includes(q))
  )
}
