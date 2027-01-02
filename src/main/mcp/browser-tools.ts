// Tool MCP về trình duyệt riêng: trình duyệt "Trống", tên, lưu đăng nhập thành tài khoản. CHỈ CLAUDE sửa file này.
import { z } from 'zod'
import { NotFoundError } from '../../shared/ipc-contract'
import { nextSaveStep, type SaveStep } from '../../shared/save-steps'
import type { SaveAnswers, SaveCheck } from '../../shared/types'
import { validateBrowserName } from '../../shared/validation'
import { agentAccount } from '../agent-views'
import {
  browserId,
  id,
  openTab,
  type ToolDef,
  type ToolDeps,
  visibleAccount,
  visibleScope,
  visibleTabs,
  visibleType,
} from './scope'
import { control, moved, wait } from './tool-helpers'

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

export const BROWSER_TOOLS: ToolDef[] = [
  {
    name: 'open_blank_browser',
    description:
      'Open a new blank browser at the home page of a type, not tied to any account, to sign in to a new account. Not for downloading a video from a link: use download_video. Returns its negative account_id; use save_browser_account to keep the login. Closing a blank browser erases what was not saved. Pass in_browser_of (account_id of an open tab) instead of type_id to add a blank tab at google.com to that browser, like the + button: it has its own session, no account and no proxy; navigate_tab then goes to the site.',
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
      d.activity.report(opened, control('open'))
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
    changesData: true,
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
      if (hasMoved) d.activity.report(accountId, control('open'))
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
      d.activity.report(to.id, control('open'))
      d.tabs.switchAccount(a.account_id as number, to.id)
      if (!d.tabs.has(to.id)) return { account_id: to.id }
      return moved(d, { ...a, account_id: to.id })
    },
  },
]
