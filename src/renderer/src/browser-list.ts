import { accountMatches } from '../../shared/text'
import type { Account, AccountType } from '../../shared/types'

/** Một nhóm trong ô chọn tài khoản: loại và các tài khoản khớp chữ tìm. */
export interface PickerGroup {
  type: AccountType
  accounts: Account[]
}

/** Trình duyệt đang mở theo loại, trong loại xếp theo số thứ tự. Tài khoản chưa mở thì bỏ. */
export function openByType(
  accounts: readonly Account[],
  slotFor: (accountId: number) => number | null,
): Map<number, Account[]> {
  const groups = new Map<number, { account: Account; slot: number }[]>()
  for (const account of accounts) {
    const slot = slotFor(account.id)
    if (slot === null) continue
    const list = groups.get(account.typeId)
    if (list) list.push({ account, slot })
    else groups.set(account.typeId, [{ account, slot }])
  }
  const result = new Map<number, Account[]>()
  for (const [typeId, list] of groups) {
    list.sort((a, b) => a.slot - b.slot)
    result.set(
      typeId,
      list.map((item) => item.account),
    )
  }
  return result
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
