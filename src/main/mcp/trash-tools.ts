// Tool MCP về Thùng rác. CHỈ CLAUDE sửa file này.
import { accountDisplayName } from '../../shared/account-name'
import { NotFoundError } from '../../shared/ipc-contract'
import type { Trash } from '../../shared/types'
import { validateIdList } from '../../shared/validation'
import { agentTrash } from '../agent-views'
import { id, requireApproval, type ToolDef, type ToolDeps, visibleScope } from './scope'
import { idList, nameList } from './tool-helpers'

/** Phần Thùng rác AI được thấy: loại đang bật cho AI (còn dùng hoặc đã xóa) và tài khoản không tắt riêng. */
export function visibleTrash(d: ToolDeps): Trash {
  const trash = d.repo.listTrash()
  const types = trash.types.filter((t) => t.mcpEnabled)
  const typeIds = new Set([...visibleScope(d.repo).types, ...types].map((t) => t.id))
  return {
    types,
    accounts: trash.accounts.filter((a) => a.mcpEnabled && typeIds.has(a.typeId)),
  }
}

/** Thứ đang trong Thùng rác theo tham số `account_ids` hoặc `type_id` (đúng một trong hai). */
function trashTarget(d: ToolDeps, a: Record<string, unknown>) {
  if ((a.account_ids === undefined) === (a.type_id === undefined))
    throw new Error('give either account_ids or type_id')
  const trash = visibleTrash(d)
  if (a.type_id !== undefined) {
    const type = trash.types.find((t) => t.id === a.type_id)
    if (!type) throw new NotFoundError(`account type ${a.type_id as number} is not in the trash`)
    return { type, accounts: [] }
  }
  const accounts = validateIdList(a.account_ids, 'account_ids').map((accountId) => {
    const account = trash.accounts.find((x) => x.id === accountId)
    if (!account) throw new NotFoundError(`account ${accountId} is not in the trash`)
    return account
  })
  return { type: null, accounts }
}

export const TRASH_TOOLS: ToolDef[] = [
  {
    name: 'list_trash',
    description: 'List deleted account types and accounts.',
    input: {},
    run: (_a, d) => {
      const trash = visibleTrash(d)
      return agentTrash(
        trash,
        new Set([...trash.types.map((t) => t.id), ...trash.accounts.map((x) => x.typeId)]),
      )
    },
  },
  {
    name: 'restore_from_trash',
    changesData: true,
    description:
      'Restore accounts (account_ids; their type comes back too) or an account type with the accounts deleted together with it (type_id).',
    input: { account_ids: idList.optional(), type_id: id.optional() },
    run: (a, d) => {
      const { type, accounts } = trashTarget(d, a)
      if (type) {
        d.repo.restoreAccountType(type.id)
        return { restored_type: type.id }
      }
      return { restored: d.repo.restoreAccounts(accounts.map((x) => x.id)) }
    },
  },
  {
    name: 'delete_forever',
    changesData: true,
    description:
      'Delete accounts (account_ids) or an account type with all its accounts (type_id) in the trash for good, with their logins and passwords. The user must approve in the app.',
    input: { account_ids: idList.optional(), type_id: id.optional() },
    run: async (a, d) => {
      const { type, accounts } = trashTarget(d, a)
      await requireApproval(
        d,
        type
          ? `Agent muốn xóa vĩnh viễn loại "${type.name}" và ${type.accountCount} tài khoản trong Thùng rác. Không khôi phục được.`
          : `Agent muốn xóa vĩnh viễn ${accounts.length} tài khoản: ${nameList(accounts.map(accountDisplayName))}. Không khôi phục được.`,
      )
      const uids = type
        ? d.repo.purgeAccountType(type.id)
        : d.repo.purgeAccounts(accounts.map((x) => x.id))
      await d.manage.clearSiteData(uids)
      return { deleted_forever: uids.length }
    },
  },
]
