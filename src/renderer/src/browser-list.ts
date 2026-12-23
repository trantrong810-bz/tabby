import { accountMatches } from '../../shared/text'
import type { Account, AccountType, TabState } from '../../shared/types'

/** Một nhóm trong ô chọn tài khoản: loại và các tài khoản khớp chữ tìm. */
export interface PickerGroup {
  type: AccountType
  accounts: Account[]
}

/** Một dòng ở thanh bên: trình duyệt của tài khoản, hoặc trình duyệt "Trống" (id âm). */
export type BrowserRow =
  | { kind: 'account'; key: string; slot: number; account: Account }
  | { kind: 'blank'; key: string; slot: number; tab: TabState }

/** Mọi trình duyệt đang mở, xếp theo số thứ tự. Tài khoản chưa mở thì bỏ. */
export function browserRows(
  accounts: readonly Account[],
  blanks: readonly TabState[],
  slotFor: (accountId: number) => number | null,
): BrowserRow[] {
  const rows: BrowserRow[] = []
  for (const account of accounts) {
    const slot = slotFor(account.id)
    if (slot === null) continue
    rows.push({ kind: 'account', key: `a${account.id}`, slot, account })
  }
  for (const tab of blanks) {
    rows.push({ kind: 'blank', key: `a${tab.id}`, slot: tab.slot, tab })
  }
  rows.sort((a, b) => a.slot - b.slot)
  return rows
}

/** Tài khoản của mọi loại cho ô chọn, theo thứ tự loại; loại không còn tài khoản khớp thì bỏ. */
export function pickerGroups(
  types: readonly AccountType[],
  accounts: readonly Account[],
  query: string,
): PickerGroup[] {
  const q = query.trim().replace(/^#/, '')
  const groups: PickerGroup[] = []
  for (const type of types) {
    const matched = accounts.filter(
      (account) => account.typeId === type.id && accountMatches(account, q),
    )
    if (matched.length > 0) groups.push({ type, accounts: matched })
  }
  return groups
}
