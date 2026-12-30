// Kênh IPC: Loại tài khoản, tài khoản, cột của bảng, Thùng rác. CHỈ CLAUDE sửa file này.
import { IPC } from '../../shared/ipc-contract'
import {
  validateAccountColumns,
  validateAccountPatch,
  validateAccountTypePatch,
  validateBulkAccountPatch,
  validateIconBg,
  validateId,
  validateIdList,
  validateNewAccount,
  validateNewAccountType,
  validateOptionalTypeId,
  validateQuery,
  validateTypeIcon,
} from '../../shared/validation'
import type { Handle, IpcDeps } from './types'

export function registerAccounts(
  handle: Handle,
  { repo, tabs, partitions, lifecycle, typeIcons, columns, proxies }: IpcDeps,
): void {
  handle(IPC.accountTypesList, () => repo.listAccountTypes())
  handle(IPC.accountTypesCreate, (input) => {
    const created = repo.createAccountType(validateNewAccountType(input))
    typeIcons.refresh(created.id)
    return created
  })
  handle(IPC.accountTypesUpdate, (id, patch) => {
    const checked = validateAccountTypePatch(patch)
    const updated = repo.updateAccountType(validateId(id), checked)
    if (checked.homeUrl !== undefined) typeIcons.refresh(updated.id)
    return updated
  })
  handle(IPC.accountTypesSetIcon, (id, icon) =>
    repo.setAccountTypeIcon(validateId(id), validateTypeIcon(icon)),
  )
  handle(IPC.accountTypesSetIconBg, (id, color) =>
    repo.setAccountTypeIconBg(validateId(id), validateIconBg(color)),
  )
  handle(IPC.accountTypesPickIcon, async (id) => {
    const typeId = validateId(id)
    const icon = await typeIcons.pickFile()
    return icon === null ? null : repo.setAccountTypeIcon(typeId, validateTypeIcon(icon))
  })
  handle(IPC.accountTypesRemove, (id) => {
    const typeId = validateId(id)
    const accountIds = repo.listAccounts(typeId).map((a) => a.id)
    const blankIds = tabs
      .snapshot()
      .tabs.filter((tab) => tab.blank?.typeId === typeId)
      .map((tab) => tab.id)
    repo.removeAccountType(typeId)
    tabs.closeMany([...accountIds, ...blankIds])
  })
  handle(IPC.accountsList, (typeId) => repo.listAccounts(validateOptionalTypeId(typeId)))
  handle(IPC.accountsSearch, (query) => repo.searchAccounts(validateQuery(query)))
  handle(IPC.accountsSuggestNickname, () => repo.suggestNickname())
  handle(IPC.accountsCreate, (input) => repo.createAccount(validateNewAccount(input)))
  handle(IPC.accountsUpdate, (id, patch) =>
    repo.updateAccount(validateId(id), validateAccountPatch(patch)),
  )
  handle(IPC.accountsRemove, (id) => {
    const accountId = validateId(id)
    repo.removeAccount(accountId)
    tabs.close(accountId)
  })
  handle(IPC.accountsRemoveMany, (ids) => {
    const list = validateIdList(ids)
    const count = repo.removeAccounts(list)
    tabs.closeMany(list)
    return count
  })
  handle(IPC.accountsUpdateMany, (ids, patch) => {
    const list = validateIdList(ids)
    const checked = validateBulkAccountPatch(patch)
    const changed = repo.updateAccounts(list, checked)
    for (const account of changed) lifecycle.accountChanged(account)
    if (checked.proxyId !== undefined) void proxies.accountsChanged(changed.map((a) => a.id))
    return changed.length
  })
  handle(IPC.accountColumnsGet, () => columns.get())
  handle(IPC.accountColumnsSet, (keys) => columns.set(validateAccountColumns(keys)))
  handle(IPC.trashList, () => repo.listTrash())
  handle(IPC.accountsRestore, (ids) => repo.restoreAccounts(validateIdList(ids)))
  handle(IPC.accountTypesRestore, (id) => repo.restoreAccountType(validateId(id)))
  // Xóa vĩnh viễn: xóa dòng trong DB (kể cả mật khẩu/2FA đã mã hóa) rồi xóa dữ liệu trang web.
  const purged = async (uids: string[]): Promise<number> => {
    await partitions.clear(uids)
    return uids.length
  }
  handle(IPC.accountsPurge, (ids) => purged(repo.purgeAccounts(validateIdList(ids))))
  handle(IPC.accountTypesPurge, (id) => purged(repo.purgeAccountType(validateId(id))))
  handle(IPC.trashEmpty, () => purged(repo.emptyTrash()))
  handle(IPC.accountsReorder, (typeId, ids) =>
    repo.reorderAccounts(validateId(typeId, 'typeId'), validateIdList(ids)),
  )
  handle(IPC.accountTypesReorder, (ids) => repo.reorderAccountTypes(validateIdList(ids)))
}
