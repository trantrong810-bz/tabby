// Tool MCP về loại tài khoản và tài khoản. CHỈ CLAUDE sửa file này. Mật khẩu, khóa 2FA, cookie, tên đăng nhập: chỉ ghi, không trả.
import { z } from 'zod'
import { accountDisplayName } from '../../shared/account-name'
import { parseCookieImport } from '../../shared/cookies'
import { NotFoundError } from '../../shared/ipc-contract'
import { accountMatches } from '../../shared/text'
import type { Account } from '../../shared/types'
import {
  MAX_AI_NOTES,
  MAX_NOTES,
  validateAccountPatch,
  validateAccountTypePatch,
  validateAiNotes,
  validateBulkAccountPatch,
  validateIconBg,
  validateIdList,
  validateNewAccount,
  validateNewAccountType,
  validateQuery,
  validateTypeIcon,
} from '../../shared/validation'
import { agentAccount, agentType } from '../agent-views'
import { proxyOf } from './proxy-tools'
import {
  browserId,
  browserType,
  id,
  requireApproval,
  secretsPatch,
  type ToolDef,
  type ToolDeps,
  visibleAccount,
  visibleScope,
  visibleType,
} from './scope'
import { idList, pick } from './tool-helpers'

/** Danh sách id tài khoản: mọi id phải là tài khoản AI được thấy. */
function accountList(d: ToolDeps, value: unknown): Account[] {
  const visible = new Map(visibleScope(d.repo).accounts.map((a) => [a.id, a]))
  return validateIdList(value, 'account_ids').map((accountId) => {
    const account = visible.get(accountId)
    if (!account) throw new NotFoundError(`account ${accountId} not found`)
    return account
  })
}

export const CATALOG_TOOLS: ToolDef[] = [
  {
    name: 'list_account_types',
    description: 'List account types the user has enabled for MCP.',
    input: {},
    run: (_a, d) => visibleScope(d.repo).types.map(agentType),
  },
  {
    name: 'list_accounts',
    description: 'List accounts visible to MCP, optionally only one type.',
    input: { type_id: id.optional() },
    run: (a, d) =>
      visibleScope(d.repo)
        .accounts.filter((x) => a.type_id === undefined || x.typeId === a.type_id)
        .map(agentAccount),
  },
  {
    name: 'search_accounts',
    description:
      'Search visible accounts by ID, nickname, notes or tags (accent-insensitive). Usernames are never searched or returned.',
    input: { query: z.string().max(100) },
    run: (a, d) => {
      const query = validateQuery(a.query)
      if (query.trim() === '') return []
      // Không so tên đăng nhập, để AI không dò được.
      return visibleScope(d.repo)
        .accounts.filter((x) => accountMatches({ ...x, username: null }, query))
        .map(agentAccount)
    },
  },
  {
    name: 'create_account_type',
    changesData: true,
    description: 'Create an account type (name and home page URL). It is enabled for MCP.',
    input: {
      name: z.string().max(100),
      home_url: z.string().max(2048),
      color: z.string().optional(),
    },
    run: (a, d) => {
      const input = validateNewAccountType({ name: a.name, homeUrl: a.home_url, color: a.color })
      const created = d.repo.createAccountType(input)
      d.manage.refreshTypeIcon(created.id)
      return agentType(created)
    },
  },
  {
    name: 'create_account',
    changesData: true,
    description:
      'Create an account in a visible type. Without a nickname the app fills in an animal name that was never used before; the result returns it. username, password and totp_secret are write-only: no tool returns them.',
    input: {
      type_id: id,
      nickname: z.string().max(100).optional(),
      username: z.string().max(200).optional(),
      notes: z.string().max(5000).optional(),
      tags: z.array(z.string()).max(20).optional(),
      password: z.string().max(1000).optional(),
      totp_secret: z.string().max(200).optional(),
    },
    run: (a, d) => {
      visibleType(d.repo, a.type_id as number)
      const input = validateNewAccount({
        typeId: a.type_id,
        nickname: a.nickname,
        username: a.username,
        notes: a.notes,
        tags: a.tags,
      })
      const secrets = secretsPatch(a)
      const created = d.repo.createAccount(input)
      if (secrets) d.manage.setSecrets(created.id, secrets)
      return agentAccount(visibleAccount(d.repo, created.id))
    },
  },
  {
    name: 'update_account',
    changesData: true,
    description:
      'Change the nickname, username (write-only), notes or tags of a visible account. An empty nickname is replaced with a new animal name. For type, proxy or always-on use update_accounts.',
    input: {
      account_id: id,
      nickname: z.string().max(100).optional(),
      username: z.string().max(200).nullable().optional(),
      notes: z.string().max(5000).optional(),
      tags: z.array(z.string()).max(20).optional(),
    },
    run: (a, d) => {
      visibleAccount(d.repo, a.account_id as number)
      const patch: Record<string, unknown> = {}
      if (a.nickname !== undefined) patch.nickname = a.nickname
      if (a.username !== undefined) patch.username = a.username
      if (a.notes !== undefined) patch.notes = a.notes
      if (a.tags !== undefined) patch.tags = a.tags
      return agentAccount(d.repo.updateAccount(a.account_id as number, validateAccountPatch(patch)))
    },
  },
  {
    name: 'delete_account',
    changesData: true,
    description:
      'Move an account to the trash and close its tab. restore_from_trash brings it back.',
    input: { account_id: id },
    run: (a, d) => {
      const acc = visibleAccount(d.repo, a.account_id as number)
      d.repo.removeAccount(acc.id)
      d.tabs.close(acc.id)
      return { deleted: acc.id }
    },
  },
  {
    name: 'delete_account_type',
    changesData: true,
    description:
      'Move an account type and all its accounts to the trash. restore_from_trash brings them back. Asks the user first when the type has accounts hidden from you.',
    input: { type_id: id },
    run: async (a, d) => {
      const type = visibleType(d.repo, a.type_id as number)
      const accounts = d.repo.listAccounts(type.id)
      if (accounts.some((x) => !x.mcpEnabled))
        await requireApproval(
          d,
          `Agent muốn xóa loại "${type.name}" và cả ${accounts.length} tài khoản trong loại, có tài khoản bạn không cho agent thấy.`,
        )
      const blanks = d.tabs.snapshot().tabs.filter((t) => t.blank?.typeId === type.id)
      d.repo.removeAccountType(type.id)
      d.tabs.closeMany([...accounts, ...blanks].map((x) => x.id))
      return { deleted_type: type.id, deleted_accounts: accounts.length }
    },
  },
]

export const TYPE_TOOLS: ToolDef[] = [
  {
    name: 'update_account_type',
    changesData: true,
    description:
      'Change an account type: name, home_url, ai_notes (instructions AI agents read for this site), icon ("lucide:<icon-name>", null = site icon), icon_bg (#rrggbb or null), identity_cookie (name of the cookie that tells accounts apart when importing).',
    input: {
      type_id: id,
      name: z.string().max(100).optional(),
      home_url: z.string().max(2048).optional(),
      ai_notes: z.string().max(MAX_AI_NOTES).optional(),
      icon: z.string().startsWith('lucide:').max(80).nullable().optional(),
      icon_bg: z.string().max(7).nullable().optional(),
      identity_cookie: z.string().max(200).optional(),
    },
    run: (a, d) => {
      const type = visibleType(d.repo, a.type_id as number)
      // Kiểm tra hết rồi mới ghi, để không sửa dở dang.
      const patch = validateAccountTypePatch(
        pick(a, { name: 'name', home_url: 'homeUrl', identity_cookie: 'identityCookie' }),
      )
      const notes = a.ai_notes === undefined ? null : validateAiNotes(a.ai_notes)
      const icon = a.icon === undefined ? undefined : validateTypeIcon(a.icon)
      const iconBg = a.icon_bg === undefined ? undefined : validateIconBg(a.icon_bg)
      if (Object.keys(patch).length > 0) d.repo.updateAccountType(type.id, patch)
      if (notes !== null) d.repo.setAccountTypeAiNotes(type.id, notes)
      if (icon !== undefined) d.repo.setAccountTypeIcon(type.id, icon)
      if (iconBg !== undefined) d.repo.setAccountTypeIconBg(type.id, iconBg)
      if (patch.homeUrl !== undefined) d.manage.refreshTypeIcon(type.id)
      return agentType(visibleType(d.repo, type.id))
    },
  },
  {
    name: 'reorder_account_types',
    changesData: true,
    description: 'Set the order of the account types: type_ids must be all types you can see.',
    input: { type_ids: idList },
    run: (a, d) => {
      const wanted = validateIdList(a.type_ids, 'type_ids')
      const visible = new Set(visibleScope(d.repo).types.map((t) => t.id))
      if (wanted.length !== visible.size || wanted.some((typeId) => !visible.has(typeId)))
        throw new Error('type_ids must be exactly the ids from list_account_types')
      // Loại AI không thấy giữ nguyên chỗ.
      const next = [...wanted]
      d.repo.reorderAccountTypes(
        d.repo.listAccountTypes().map((t) => (visible.has(t.id) ? next.shift()! : t.id)),
      )
      return visibleScope(d.repo).types.map(agentType)
    },
  },
]

export const ACCOUNT_TOOLS: ToolDef[] = [
  {
    name: 'update_accounts',
    changesData: true,
    description:
      'Change many accounts at once: tags, notes (replaces them), always_on (keep the tab running), idle (own sleep/close minutes, null = app settings), type or proxy (proxy_id null = no proxy, uses the real IP).',
    input: {
      account_ids: idList,
      add_tags: z.array(z.string()).max(20).optional(),
      remove_tags: z.array(z.string()).max(20).optional(),
      notes: z.string().max(MAX_NOTES).optional(),
      always_on: z.boolean().optional(),
      idle: z
        .object({ sleep_after_minutes: z.number().int(), close_after_minutes: z.number().int() })
        .nullable()
        .optional(),
      type_id: id.optional(),
      proxy_id: id.nullable().optional(),
    },
    run: (a, d) => {
      const accounts = accountList(d, a.account_ids)
      if (a.type_id !== undefined) visibleType(d.repo, a.type_id as number)
      if (typeof a.proxy_id === 'number') proxyOf(d, a.proxy_id)
      const idle = a.idle as
        { sleep_after_minutes: number; close_after_minutes: number } | null | undefined
      const patch = validateBulkAccountPatch({
        ...pick(a, {
          add_tags: 'addTags',
          remove_tags: 'removeTags',
          notes: 'notes',
          always_on: 'alwaysOn',
          type_id: 'typeId',
          proxy_id: 'proxyId',
        }),
        ...(idle === undefined
          ? {}
          : {
              idle: idle && {
                sleepAfterMinutes: idle.sleep_after_minutes,
                closeAfterMinutes: idle.close_after_minutes,
              },
            }),
      })
      return d.manage
        .updateAccounts(
          accounts.map((x) => x.id),
          patch,
        )
        .map(agentAccount)
    },
  },
  {
    name: 'delete_accounts',
    changesData: true,
    description: 'Move accounts to the trash and close their tabs. restore_from_trash undoes it.',
    input: { account_ids: idList },
    run: (a, d) => {
      const accountIds = accountList(d, a.account_ids).map((x) => x.id)
      const count = d.repo.removeAccounts(accountIds)
      d.tabs.closeMany(accountIds)
      return { deleted: count }
    },
  },
  {
    name: 'set_account_secrets',
    changesData: true,
    description:
      'Set or clear (null) the saved password or 2FA secret (base32 or otpauth:// link) of an account. Write-only: no tool reads them back.',
    input: {
      account_id: id,
      password: z.string().max(1000).nullable().optional(),
      totp_secret: z.string().max(2000).nullable().optional(),
    },
    run: (a, d) => {
      const account = visibleAccount(d.repo, a.account_id as number)
      const patch = secretsPatch(a)
      if (!patch) throw new Error('give password or totp_secret')
      d.manage.setSecrets(account.id, patch)
      return agentAccount(visibleAccount(d.repo, account.id))
    },
  },
  {
    name: 'import_cookies',
    changesData: true,
    description:
      'Add cookies to the session of an account or blank browser: a JSON export, a cookies.txt file or a Cookie header line as text. Write-only: cookies can never be read back. Reload the tab to use them.',
    input: { account_id: browserId, cookies: z.string() },
    run: (a, d) => {
      browserType(d, a.account_id as number)
      return d.manage.importCookies(a.account_id as number, parseCookieImport(a.cookies))
    },
  },
  {
    name: 'clear_cookies',
    changesData: true,
    description:
      'Delete every cookie of an account or blank browser, which signs it out. The user must approve in the app.',
    input: { account_id: browserId },
    run: async (a, d) => {
      const browser = a.account_id as number
      const type = browserType(d, browser)
      const name =
        browser > 0
          ? `tài khoản "${accountDisplayName(visibleAccount(d.repo, browser))}"`
          : 'một trình duyệt "Trống"'
      await requireApproval(
        d,
        `Agent muốn xóa mọi cookie của ${name} (${type ? `loại ${type.name}` : 'chưa có loại'}). Tài khoản sẽ bị đăng xuất.`,
      )
      return { deleted_cookies: await d.manage.clearCookies(browser) }
    },
  },
]
