// Tool MCP quản lý app: trang trong tab, trình duyệt "Trống", loại, tài khoản, Thùng rác, proxy, tải về,
// cài đặt tab. CHỈ CLAUDE sửa file này. Mật khẩu, khóa 2FA, cookie, tên đăng nhập: chỉ ghi, không trả.
import { z } from 'zod'
import { accountDisplayName } from '../../shared/account-name'
import { parseCookieImport } from '../../shared/cookies'
import { NotFoundError } from '../../shared/ipc-contract'
import {
  MAX_PROXY_NAME,
  MAX_PROXY_NOTES,
  MAX_PROXY_PASSWORD,
  MAX_PROXY_USER,
  validateProxyInput,
} from '../../shared/proxies'
import { THEME_CHOICES, type ThemeChoice, type ThemeState } from '../../shared/theme'
import { nextSaveStep, type SaveStep } from '../../shared/save-steps'
import { STARTUP_MODES } from '../../shared/types'
import type {
  Account,
  AppBehavior,
  ProxyServer,
  SaveAnswers,
  SaveCheck,
  TabLifecycleSettings,
  Trash,
} from '../../shared/types'
import {
  MAX_AI_NOTES,
  MAX_NOTES,
  validateAccountTypePatch,
  validateAiNotes,
  validateBrowserName,
  validateBulkAccountPatch,
  validateIconBg,
  validateIdList,
  validateNavUrl,
  validateTabLifecycleSettings,
  validateAppBehaviorPatch,
  validateTypeIcon,
} from '../../shared/validation'
import { agentAccount, agentProxy, agentTrash, agentType } from '../agent-views'
import type { AiDoing } from './activity'
import {
  browserId,
  browserType,
  id,
  loadResult,
  openTab,
  requireApproval,
  secretsPatch,
  type ToolDef,
  type ToolDeps,
  visibleAccount,
  visibleScope,
  visibleTabs,
  visibleType,
} from './scope'

const ids = z.array(z.number().int().positive()).min(1).max(1000)
const wait = z.boolean().optional()

/** Danh sách id tài khoản: mọi id phải là tài khoản AI được thấy. */
function accountList(d: ToolDeps, value: unknown): Account[] {
  const visible = new Map(visibleScope(d.repo).accounts.map((a) => [a.id, a]))
  return validateIdList(value, 'account_ids').map((accountId) => {
    const account = visible.get(accountId)
    if (!account) throw new NotFoundError(`account ${accountId} not found`)
    return account
  })
}

function proxyOf(d: ToolDeps, proxyId: number): ProxyServer {
  const proxy = d.manage.proxies.list().find((p) => p.id === proxyId)
  if (!proxy) throw new NotFoundError(`proxy ${proxyId} not found`)
  return proxy
}

function proxyList(d: ToolDeps, value: unknown): ProxyServer[] {
  return validateIdList(value, 'proxy_ids').map((proxyId) => proxyOf(d, proxyId))
}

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

/** Tên cho câu hỏi trên app: vài tên đầu, còn lại ghi số. */
function nameList(names: string[]): string {
  const shown = names.slice(0, 5).join(', ')
  return names.length > 5 ? `${shown} và ${names.length - 5} mục khác` : shown
}

/** Sửa một phần: chỉ các khóa có trong tham số tool. */
function pick(a: Record<string, unknown>, keys: Record<string, string>): Record<string, unknown> {
  const out: Record<string, unknown> = {}
  for (const [from, to] of Object.entries(keys)) if (a[from] !== undefined) out[to] = a[from]
  return out
}

/** Lùi, tiến, tải lại: chạy xong thì chờ trang tải. */
async function moved(d: ToolDeps, a: Record<string, unknown>): Promise<Record<string, unknown>> {
  const accountId = a.account_id as number
  if (a.wait === false) return { account_id: accountId }
  return { account_id: accountId, ...(await loadResult(d, accountId)) }
}

const doing = (action: AiDoing['action']): AiDoing => ({ kind: 'control', action })

const THEMES_HELP =
  'modern (navy frame, light content), light, dark (sites with a dark mode turn dark too) or system (light or dark like Windows).'

const themeView = (s: ThemeState) => ({ choice: s.choice, shown: s.theme })

const tabSettingsView = (s: TabLifecycleSettings) => ({
  sleep_after_minutes: s.sleepAfterMinutes,
  close_after_minutes: s.closeAfterMinutes,
  ram_cap_percent: s.ramCapPercent,
  rotation_minutes: s.rotationMinutes,
})

const proxyInput = {
  name: z.string().max(MAX_PROXY_NAME).optional(),
  username: z.string().max(MAX_PROXY_USER).optional(),
  password: z.string().max(MAX_PROXY_PASSWORD).nullable().optional(),
  notes: z.string().max(MAX_PROXY_NOTES).optional(),
  expires_on: z
    .string()
    .max(10)
    .nullable()
    .optional()
    .describe('YYYY-MM-DD; the user is warned 3 days and 1 day before. null = no date'),
}
const protocol = z.enum(['http', 'https', 'socks5'])
const port = z.number().int().min(1).max(65535)

const PAGE_TOOLS: ToolDef[] = [
  {
    name: 'open_page',
    description:
      'Open an http(s) URL as a new page (tab inside the browser) of an open account tab. Without background: true it becomes the active page, which every page tool works on. At most 10 pages: after that the URL loads in the active page.',
    input: {
      account_id: browserId,
      url: z.string().max(2048),
      background: z.boolean().optional(),
      wait,
    },
    run: async (a, d) => {
      const accountId = a.account_id as number
      openTab(d, accountId, doing('open'))
      const pageId = d.tabs.openPage(accountId, validateNavUrl(a.url), a.background === true)
      if (a.background === true) return { page_id: pageId }
      return { page_id: pageId, ...(await moved(d, a)) }
    },
  },
  {
    name: 'switch_page',
    description:
      'Make a page of an open tab the active one (page_id from list_tabs) and wait until it has loaded.',
    input: { account_id: browserId, page_id: id, wait },
    run: (a, d) => {
      openTab(d, a.account_id as number, doing('open'))
      d.tabs.activatePage(a.account_id as number, a.page_id as number)
      return moved(d, a)
    },
  },
  {
    name: 'close_page',
    description:
      'Close one page of an open tab. The home page cannot be closed: use close_tab, which closes only this account. Undo with reopen_closed_page.',
    input: { account_id: browserId, page_id: id },
    run: (a, d) => {
      openTab(d, a.account_id as number, doing('navigate'))
      d.tabs.closePage(a.account_id as number, a.page_id as number)
      return { closed_page: a.page_id }
    },
  },
  {
    name: 'reopen_closed_page',
    description:
      'Reopen the page closed last in an open tab (by you or the user) at its old place, and make it the active page. Call again for the one closed before it.',
    input: { account_id: browserId, wait },
    run: async (a, d) => {
      const accountId = a.account_id as number
      openTab(d, accountId, doing('open'))
      const pageId = d.tabs.reopenPage(accountId)
      if (pageId === null)
        throw new Error('nothing to reopen: no page was closed, or 10 pages are already open')
      return { page_id: pageId, ...(await moved(d, a)) }
    },
  },
  {
    name: 'go_back',
    description: 'Go back in the history of the active page and wait until it has loaded.',
    input: { account_id: browserId, wait },
    run: (a, d) => {
      openTab(d, a.account_id as number, doing('navigate'))
      if (!visibleTabs(d).find((t) => t.id === a.account_id)?.canGoBack)
        throw new Error('there is no page to go back to')
      d.tabs.goBack(a.account_id as number)
      return moved(d, a)
    },
  },
  {
    name: 'go_forward',
    description: 'Go forward in the history of the active page and wait until it has loaded.',
    input: { account_id: browserId, wait },
    run: (a, d) => {
      openTab(d, a.account_id as number, doing('navigate'))
      if (!visibleTabs(d).find((t) => t.id === a.account_id)?.canGoForward)
        throw new Error('there is no page to go forward to')
      d.tabs.goForward(a.account_id as number)
      return moved(d, a)
    },
  },
  {
    name: 'reload_tab',
    description:
      'Reload the active page of an open tab and wait until it has loaded. ignore_cache: fetch every file again, when a page looks outdated or broken.',
    input: { account_id: browserId, ignore_cache: z.boolean().optional(), wait },
    run: (a, d) => {
      openTab(d, a.account_id as number, doing('navigate'))
      d.tabs.reload(a.account_id as number, a.ignore_cache === true)
      return moved(d, a)
    },
  },
  {
    name: 'zoom_tab',
    description: 'Zoom the active page in or out, or reset to 100%. Remembered per site.',
    input: { account_id: browserId, action: z.enum(['in', 'out', 'reset']) },
    run: (a, d) => {
      openTab(d, a.account_id as number, doing('zoom'))
      d.tabs.zoom(a.account_id as number, a.action as 'in' | 'out' | 'reset')
      return { zoom: visibleTabs(d).find((t) => t.id === a.account_id)?.zoom }
    },
  },
]

/** Loại sẽ lưu: loại AI chọn, hoặc loại duy nhất khớp địa chỉ trang. */
function typeToSave(d: ToolDeps, typeIds: readonly number[], given: number | undefined): number {
  if (given !== undefined) return visibleType(d.repo, given).id
  const types = visibleScope(d.repo).types.filter((t) => typeIds.includes(t.id))
  if (types.length === 1) return types[0]!.id
  if (types.length === 0) throw new Error('no account type matches this page: pass type_id')
  const list = types.map((t) => `${t.id} (${t.name})`).join(', ')
  throw new Error(`several account types match this page, pass type_id: ${list}`)
}

/** Nói vì sao chưa lưu và gọi lại thế nào. Tài khoản AI không được thấy thì không lộ id. */
function saveQuestion(
  d: ToolDeps,
  step: Exclude<SaveStep, 'save'>,
  { existing }: SaveCheck,
): string {
  if (step === 'signedOut') return 'not saved: the page is signed out. Sign in first'
  if (step === 'askSignIn')
    return 'not saved: the page looks signed out. Sign in first, or pass even_if_signed_out: true'
  if (step === 'askMove')
    return 'not saved: another tab of this browser shares this login, so the page has to reopen as a tab of the account, in the same browser. Pass move: true to accept'
  const known = visibleScope(d.repo).accounts.find((x) => x.id === existing?.accountId)
  if (!existing) return 'not saved: update_account_id is not the account signed in on this page'
  if (!known)
    return 'not saved: this login is already saved in Tabby. Pass as_new: true to save a copy'
  return existing.open
    ? `not saved: this login is already account ${known.id}, which is open. Pass update_account_id: ${known.id} to update it (its tabs reload), or as_new: true to save a copy`
    : `not saved: this login is already account ${known.id}. Pass update_account_id: ${known.id}, or as_new: true to save a copy`
}

const BROWSER_TOOLS: ToolDef[] = [
  {
    name: 'open_blank_browser',
    description:
      'Open a new blank browser at the home page of a type, not tied to any account, to sign in to a new account. Returns its negative account_id; use save_browser_account to keep the login. Closing a blank browser erases what was not saved. Pass in_browser_of (account_id of an open tab) instead of type_id to add a blank tab at google.com to that browser, like the + button: it has its own session, no account and no proxy; navigate_tab then goes to the site.',
    input: { type_id: id.optional(), in_browser_of: browserId.optional(), wait },
    run: async (a, d) => {
      const beside = a.in_browser_of as number | undefined
      if ((a.type_id === undefined) === (beside === undefined))
        throw new Error('pass either type_id or in_browser_of')
      const type = a.type_id === undefined ? null : visibleType(d.repo, a.type_id as number)
      d.activity.assertNotAllStopped()
      if (beside !== undefined) {
        openTab(d, beside)
        if (d.repo.listAccountTypes().some((t) => !t.mcpEnabled))
          throw new Error('some account types are hidden from AI: pass type_id instead')
      }
      const opened = type ? d.manage.openBlank(type.id) : d.manage.openNewTab(beside!)
      d.activity.report(opened, doing('open'))
      return { ...(await moved(d, { ...a, account_id: opened })), ai_notes: type?.aiNotes ?? '' }
    },
  },
  {
    name: 'rename_browser',
    description:
      'Name the browser that account_id is open in, as shown in the sidebar. An empty name goes back to the default: the name of its first tab. The name belongs to the browser, not to the account, and is gone when the browser is closed.',
    input: { account_id: browserId, name: z.string() },
    run: (a, d) => {
      const browser = a.account_id as number
      openTab(d, browser)
      const name = validateBrowserName(a.name)
      d.manage.renameBrowser(browser, name)
      return { account_id: browser, browser_name: name === '' ? null : name }
    },
  },
  {
    name: 'save_browser_account',
    description:
      'Save the login of a page in any open browser as an account, for example a page in the browser of account 12 that is signed in to something else. page_id defaults to the active page, type_id to the only type whose site matches the page. Nothing is saved and the reason is returned when the page is signed out, the login is already saved (pass update_account_id or as_new) or the page has to move (pass move). Updating an account that is open reloads its tabs. move: the page reopens at the same address as a tab of the account, in the same browser, because another tab shares its login; only cookies are copied, so some sites ask to sign in again and unsent input is lost. If the updated account is already open, the page closes and Tabby goes to the open tab of that account instead. Returns the account and moved.',
    input: {
      account_id: browserId,
      page_id: id.optional(),
      type_id: id.optional(),
      even_if_signed_out: z.boolean().optional(),
      update_account_id: id.optional(),
      as_new: z.boolean().optional(),
      move: z.boolean().optional(),
    },
    run: async (a, d) => {
      const browser = a.account_id as number
      openTab(d, browser)
      const tab = visibleTabs(d).find((t) => t.id === browser)
      const pageId = (a.page_id as number | undefined) ?? tab?.activePageId
      const save = pageId === undefined ? undefined : tab?.pageSaves[pageId]
      if (pageId === undefined || !tab?.pages.some((p) => p.id === pageId))
        throw new NotFoundError(`page ${pageId} is not open`)
      if (save?.kind === 'account') throw new Error('this page already belongs to an account')
      if (save?.kind !== 'unsaved')
        throw new Error(
          'this page cannot be saved: finish signing in and wait for the site to open',
        )
      const target = { typeId: typeToSave(d, save.typeIds, a.type_id as number | undefined) }
      const answers: SaveAnswers = {}
      if (a.even_if_signed_out === true) answers.signIn = true
      if (a.move === true) answers.move = true
      if (a.update_account_id !== undefined)
        answers.account = visibleAccount(d.repo, a.update_account_id as number).id
      else if (a.as_new === true) answers.account = 'new'
      const check = await d.manage.checkSave(browser, pageId, target)
      const step = nextSaveStep(check, answers)
      if (step !== 'save') throw new Error(saveQuestion(d, step, check))
      const { accountId, moved: hasMoved } = await d.manage.savePage(
        browser,
        pageId,
        target,
        answers,
      )
      if (hasMoved) d.activity.report(accountId, doing('open'))
      return { ...agentAccount(visibleAccount(d.repo, accountId)), moved: hasMoved }
    },
  },
  {
    name: 'switch_browser_account',
    description:
      'Change the account of the active page of an open tab: closes only that page and opens to_account_id at its home page in the same place. Other pages stay, and the old account stays signed in; a blank browser is erased when that was its only page. If to_account_id is already open, only switches to it.',
    input: { account_id: browserId, to_account_id: id, wait },
    run: (a, d) => {
      openTab(d, a.account_id as number)
      const to = visibleAccount(d.repo, a.to_account_id as number)
      d.activity.report(to.id, doing('open'))
      d.tabs.switchAccount(a.account_id as number, to.id)
      if (!d.tabs.has(to.id)) return { account_id: to.id }
      return moved(d, { ...a, account_id: to.id })
    },
  },
]

const TYPE_TOOLS: ToolDef[] = [
  {
    name: 'update_account_type',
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
    description: 'Set the order of the account types: type_ids must be all types you can see.',
    input: { type_ids: ids },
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

const ACCOUNT_TOOLS: ToolDef[] = [
  {
    name: 'update_accounts',
    description:
      'Change many accounts at once: tags, notes (replaces them), always_on (keep the tab running), idle (own sleep/close minutes, null = app settings), type or proxy (proxy_id null = no proxy, uses the real IP).',
    input: {
      account_ids: ids,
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
    description: 'Move accounts to the trash and close their tabs. restore_from_trash undoes it.',
    input: { account_ids: ids },
    run: (a, d) => {
      const accountIds = accountList(d, a.account_ids).map((x) => x.id)
      const count = d.repo.removeAccounts(accountIds)
      d.tabs.closeMany(accountIds)
      return { deleted: count }
    },
  },
  {
    name: 'set_account_secrets',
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

const TRASH_TOOLS: ToolDef[] = [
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
    description:
      'Restore accounts (account_ids; their type comes back too) or an account type with the accounts deleted together with it (type_id).',
    input: { account_ids: ids.optional(), type_id: id.optional() },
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
    description:
      'Delete accounts (account_ids) or an account type with all its accounts (type_id) in the trash for good, with their logins and passwords. The user must approve in the app.',
    input: { account_ids: ids.optional(), type_id: id.optional() },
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

/** Tên trường của tool (`expires_on`) sang tên trong app. */
function proxyFields({ expires_on: expiresOn, ...rest }: Record<string, unknown>) {
  return { ...rest, ...(expiresOn === undefined ? {} : { expiresOn }) }
}

const PROXY_TOOLS: ToolDef[] = [
  {
    name: 'list_proxies',
    description:
      'List proxies with their last check result, expiry date and how many accounts use each. Usernames and passwords are never returned.',
    input: {},
    run: (_a, d) => d.manage.proxies.list().map(agentProxy),
  },
  {
    name: 'create_proxy',
    description:
      'Add a proxy. username and password are write-only. Use check_proxies to test it, then set_proxy.',
    input: { protocol, host: z.string().max(255), port, ...proxyInput },
    run: (a, d) => agentProxy(d.manage.proxies.create(validateProxyInput(proxyFields(a)))),
  },
  {
    name: 'update_proxy',
    description:
      'Change a proxy; open tabs that use it reload. Changing protocol, host or port drops the saved login: give username and password again.',
    input: {
      proxy_id: id,
      protocol: protocol.optional(),
      host: z.string().max(255).optional(),
      port: port.optional(),
      ...proxyInput,
    },
    run: async (a, d) => {
      const old = proxyOf(d, a.proxy_id as number)
      const { proxy_id: proxyId, ...given } = a
      const next = validateProxyInput({
        name: old.name,
        protocol: old.protocol,
        host: old.host,
        port: old.port,
        username: old.username,
        notes: old.notes,
        ...proxyFields(given),
      })
      // Không gửi đăng nhập đã lưu tới máy chủ khác, để AI không lấy được mật khẩu bằng cách đổi địa chỉ.
      if (next.protocol !== old.protocol || next.host !== old.host || next.port !== old.port) {
        if (a.username === undefined) next.username = ''
        if (a.password === undefined) next.password = null
      }
      return agentProxy(await d.manage.proxies.update(proxyId as number, next))
    },
  },
  {
    name: 'delete_proxies',
    description:
      'Delete proxies for good; accounts that used them go back to the real IP. The user must approve in the app.',
    input: { proxy_ids: ids },
    run: async (a, d) => {
      const proxies = proxyList(d, a.proxy_ids)
      const used = proxies.reduce((sum, p) => sum + p.accountCount, 0)
      await requireApproval(
        d,
        `Agent muốn xóa ${proxies.length} proxy: ${nameList(proxies.map((p) => p.name))}. ${used} tài khoản đang dùng sẽ chạy bằng IP thật.`,
      )
      return { deleted: await d.manage.proxies.remove(proxies.map((p) => p.id)) }
    },
  },
  {
    name: 'check_proxies',
    description: 'Test proxies (all when proxy_ids is left out): status, exit IP and latency.',
    input: { proxy_ids: ids.optional() },
    run: async (a, d) => {
      const wanted = a.proxy_ids === undefined ? d.manage.proxies.list() : proxyList(d, a.proxy_ids)
      const wantedIds = wanted.map((p) => p.id)
      if (wantedIds.length === 0) return []
      const checked = await d.manage.proxies.check(wantedIds)
      return checked.filter((p) => wantedIds.includes(p.id)).map(agentProxy)
    },
  },
  {
    name: 'set_proxy',
    description:
      'Choose the proxy of an account or blank browser and reload its open tab. proxy_id null = no proxy, uses the real IP.',
    input: { account_id: browserId, proxy_id: id.nullable() },
    run: async (a, d) => {
      const browser = a.account_id as number
      browserType(d, browser)
      const proxyId = a.proxy_id as number | null
      if (proxyId !== null) proxyOf(d, proxyId)
      if (browser > 0) d.manage.updateAccounts([browser], { proxyId })
      else await d.manage.setBlankProxy(browser, proxyId)
      return { account_id: browser, proxy_id: proxyId }
    },
  },
]

/** Tài khoản chọn sẵn mà AI không được thấy chỉ báo số lượng. */
const behaviorView = (b: AppBehavior, d: ToolDeps) => {
  const visible = new Set(visibleScope(d.repo).accounts.map((a) => a.id))
  const shown = b.startupAccounts.filter((x) => visible.has(x))
  return {
    close_to_tray: b.closeToTray,
    start_with_windows: b.startWithWindows,
    on_startup: b.startupMode,
    startup_account_ids: shown,
    startup_hidden_accounts: b.startupAccounts.length - shown.length,
  }
}

const STARTUP_HELP =
  'on_startup: what Tabby opens when it starts: welcome (no accounts), continue (the browsers and tabs of last time) or accounts (startup_account_ids, each at its home page). Always-on accounts open in every case.'

const APP_TOOLS: ToolDef[] = [
  {
    name: 'control_download',
    description:
      'Act on a download from list_downloads: pause, resume, cancel, remove (from the list, the file stays), show_in_folder, or open the file on the computer. Opening a program file (.exe, .msi, .bat...) needs the user to approve in the app.',
    input: {
      download_id: id,
      action: z.enum(['pause', 'resume', 'cancel', 'remove', 'show_in_folder', 'open']),
    },
    run: async (a, d) => {
      const visible = new Set(visibleScope(d.repo).accounts.map((x) => x.id))
      const entry = d
        .downloads()
        .find((x) => x.id === a.download_id && x.accountId !== null && visible.has(x.accountId))
      if (!entry) throw new NotFoundError(`download ${a.download_id as number} not found`)
      const { downloads } = d.manage
      switch (a.action) {
        case 'pause':
          downloads.pause(entry.id)
          break
        case 'resume':
          downloads.resume(entry.id)
          break
        case 'cancel':
          downloads.cancel(entry.id)
          break
        case 'remove':
          downloads.remove(entry.id)
          break
        case 'show_in_folder':
          downloads.showInFolder(entry.id)
          break
        default:
          if (entry.dangerous)
            await requireApproval(d, `Agent muốn mở file chạy được "${entry.fileName}".`)
          await downloads.open(entry.id, entry.dangerous)
      }
      return { download_id: entry.id, done: a.action }
    },
  },
  {
    name: 'get_tab_settings',
    description:
      'App settings for idle tabs: minutes before a tab sleeps and closes, RAM cap (% of the computer) and rotation minutes.',
    input: {},
    run: (_a, d) => tabSettingsView(d.manage.tabSettings.get()),
  },
  {
    name: 'update_tab_settings',
    description:
      'Change the app settings for idle tabs; fields left out stay the same. close_after_minutes must be greater than sleep_after_minutes.',
    input: {
      sleep_after_minutes: z.number().int().optional(),
      close_after_minutes: z.number().int().optional(),
      ram_cap_percent: z.number().int().optional(),
      rotation_minutes: z.number().int().optional(),
    },
    run: (a, d) => {
      const next = validateTabLifecycleSettings({
        ...d.manage.tabSettings.get(),
        ...pick(a, {
          sleep_after_minutes: 'sleepAfterMinutes',
          close_after_minutes: 'closeAfterMinutes',
          ram_cap_percent: 'ramCapPercent',
          rotation_minutes: 'rotationMinutes',
        }),
      })
      return tabSettingsView(d.manage.tabSettings.set(next))
    },
  },
  {
    name: 'get_app_theme',
    description: `The look of the Tabby app. choice: ${THEMES_HELP} shown: the look in use now.`,
    input: {},
    run: (_a, d) => themeView(d.manage.theme.state()),
  },
  {
    name: 'set_app_theme',
    description: `Change the look of the Tabby app at once, only when the user asks. ${THEMES_HELP}`,
    input: { theme: z.enum(THEME_CHOICES) },
    run: (a, d) => themeView(d.manage.theme.set(a.theme as ThemeChoice)),
  },
  {
    name: 'get_app_info',
    description: `Tabby version and update status. close_to_tray: the window close button hides Tabby in the system tray and accounts keep running. start_with_windows: null when not available. ${STARTUP_HELP} startup_hidden_accounts: how many chosen accounts you cannot see.`,
    input: {},
    run: (_a, d) => ({ ...d.manage.app(), ...behaviorView(d.manage.background.behavior(), d) }),
  },
  {
    name: 'update_app_settings',
    description: `Change how Tabby starts and runs in the background, only when the user asks. close_to_tray: the window close button hides Tabby in the system tray instead of quitting. start_with_windows: start in the tray when Windows starts. ${STARTUP_HELP} startup_account_ids replaces the list; chosen accounts you cannot see stay in it.`,
    input: {
      close_to_tray: z.boolean().optional(),
      start_with_windows: z.boolean().optional(),
      on_startup: z.enum(STARTUP_MODES).optional(),
      startup_account_ids: z.array(id).optional(),
    },
    run: (a, d) => {
      const { background } = d.manage
      const patch = validateAppBehaviorPatch(
        pick(a, {
          close_to_tray: 'closeToTray',
          start_with_windows: 'startWithWindows',
          on_startup: 'startupMode',
          startup_account_ids: 'startupAccounts',
        }),
      )
      if (patch.startupAccounts) {
        for (const accountId of patch.startupAccounts) visibleAccount(d.repo, accountId)
        const visible = new Set(visibleScope(d.repo).accounts.map((x) => x.id))
        const hidden = background.behavior().startupAccounts.filter((x) => !visible.has(x))
        patch.startupAccounts = [...patch.startupAccounts, ...hidden]
      }
      return behaviorView(background.set(patch), d)
    },
  },
]

export const MANAGE_TOOLS: ToolDef[] = [
  ...PAGE_TOOLS,
  ...BROWSER_TOOLS,
  ...TYPE_TOOLS,
  ...ACCOUNT_TOOLS,
  ...TRASH_TOOLS,
  ...PROXY_TOOLS,
  ...APP_TOOLS,
]

/** Tool ở file này đổi dữ liệu loại/tài khoản: chạy xong thì báo giao diện tải lại. */
export const MANAGE_DATA_TOOLS = [
  'save_browser_account',
  'update_account_type',
  'reorder_account_types',
  'update_accounts',
  'delete_accounts',
  'set_account_secrets',
  'import_cookies',
  'clear_cookies',
  'restore_from_trash',
  'delete_forever',
  'delete_proxies',
  'set_proxy',
]
