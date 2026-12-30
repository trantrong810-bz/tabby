// Xuất tài khoản ra CSV (docs/plans/xuat-tai-khoan.md). CHỈ CLAUDE sửa file này: đọc mật khẩu chữ
// thường từ kho và giá trị cookie từ phiên, chỉ để ghi thẳng vào file người dùng chọn. Giao diện chỉ
// gửi ID và PIN, không nhận lại gì ngoài số đếm. Không ghi log giá trị. MCP không có tool nào ở đây.
import { buildAccountExportCsv, type AccountExportRow } from '../shared/account-export'
import { belongsToSite, cookieSiteOf, type CookieLike } from '../shared/cookies'
import type { AccountExportResult } from '../shared/ipc-contract'
import type { Account, AccountType } from '../shared/types'
import type { AccountExportController } from './ipc/types'

export interface AccountExportDeps {
  listTypes(): AccountType[]
  /** Tài khoản không nằm trong Thùng rác. */
  listAccounts(): Account[]
  /** Mật khẩu đã lưu (chữ thường), null nếu không có. */
  readPassword(accountId: number): string | null
  /** Mọi cookie trong phiên của tài khoản (partition). */
  readCookies(uid: string): Promise<CookieLike[]>
  /** Kiểm tra PIN như xuất proxy (`null` khi không dùng PIN). */
  verifyPin(pin: string | null): Promise<boolean>
  retryAfterMs(): number
  /** Hộp lưu file; false nếu hủy. */
  writeExportFile(text: string): Promise<boolean>
  language(): 'vi' | 'en'
}

/** Cookie của tên miền trang chủ loại (và tên miền con), như cột Cookie ở bảng. */
function siteCookies(cookies: readonly CookieLike[], homeUrl: string): CookieLike[] {
  let site: string
  try {
    site = cookieSiteOf(homeUrl)
  } catch {
    return []
  }
  return cookies.filter((c) => belongsToSite(c.domain ?? '', site))
}

export function createAccountExporter(deps: AccountExportDeps): AccountExportController {
  return {
    async exportFile(ids, pin): Promise<AccountExportResult> {
      if (!(await deps.verifyPin(pin)))
        return { status: 'wrongPin', retryAfterMs: deps.retryAfterMs() }
      const types = new Map(deps.listTypes().map((t) => [t.id, t]))
      const accounts = new Map(deps.listAccounts().map((a) => [a.id, a]))
      const rows: AccountExportRow[] = []
      // Đúng thứ tự giao diện gửi (thứ tự đang hiện trên bảng); tài khoản không còn thì bỏ.
      for (const id of ids) {
        const account = accounts.get(id)
        const type = account ? types.get(account.typeId) : undefined
        if (!account || !type) continue
        const all = await deps.readCookies(account.uid).catch(() => [])
        rows.push({
          nickname: account.nickname,
          typeName: type.name,
          username: account.username ?? '',
          password: account.hasPassword ? (deps.readPassword(account.id) ?? '') : '',
          notes: account.notes,
          cookies: siteCookies(all, type.homeUrl),
        })
      }
      const file = buildAccountExportCsv(rows, deps.language())
      if (!(await deps.writeExportFile(file.text))) return { status: 'canceled' }
      return {
        status: 'saved',
        count: file.count,
        droppedCookies: file.droppedCookies,
        skippedCookieRows: file.skippedCookieRows,
      }
    },
  }
}
