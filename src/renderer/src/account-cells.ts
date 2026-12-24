import type { Account, AccountColumnKey } from '../../shared/types'
import { validateAccountPatch } from '../../shared/validation'

/** Các cột sửa thẳng trong bảng. Mật khẩu, 2FA không hiện giá trị nên chỉ sửa trong hộp Sửa. */
const EDITABLE = ['nickname', 'type', 'username', 'proxy', 'tags', 'notes'] as const
export type EditableColumn = (typeof EDITABLE)[number]
export const isEditableColumn = (key: AccountColumnKey): key is EditableColumn =>
  (EDITABLE as readonly string[]).includes(key)

/** Giá trị của ô ở dạng chữ để sửa. */
export function accountCellText(account: Account, key: EditableColumn): string {
  switch (key) {
    case 'nickname':
      return account.nickname
    case 'type':
      return String(account.typeId)
    case 'username':
      return account.username ?? ''
    case 'proxy':
      return account.proxyId === null ? '' : String(account.proxyId)
    case 'tags':
      return account.tags.join(', ')
    case 'notes':
      return account.notes
  }
}

const patchOf = (key: 'nickname' | 'username' | 'tags' | 'notes', text: string) =>
  key === 'tags' ? { tags: text.split(',') } : { [key]: text }

/** Cùng luật với hộp Sửa và main. */
export function checkAccountCell(key: EditableColumn, text: string): boolean {
  if (key === 'type' || key === 'proxy') return true
  try {
    validateAccountPatch(patchOf(key, text))
    return true
  } catch {
    return false
  }
}

/** Ghi một ô: chữ qua `updateAccount`; Loại, Proxy qua `updateAccounts` như sửa hàng loạt. */
export async function saveAccountCell(
  account: Account,
  key: EditableColumn,
  text: string,
): Promise<void> {
  if (key === 'type') await window.api.updateAccounts([account.id], { typeId: Number(text) })
  else if (key === 'proxy')
    await window.api.updateAccounts([account.id], { proxyId: text === '' ? null : Number(text) })
  else await window.api.updateAccount(account.id, validateAccountPatch(patchOf(key, text)))
}
