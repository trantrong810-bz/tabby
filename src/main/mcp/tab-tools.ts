// Tool MCP về tab của tài khoản và các trang trong tab. CHỈ CLAUDE sửa file này.
import { z } from 'zod'
import { validateNavUrl } from '../../shared/validation'
import { agentTab } from '../agent-views'
import {
  browserId,
  browserType,
  id,
  loadResult,
  openTab,
  type ToolDef,
  visibleScope,
  visibleTabs,
} from './scope'
import { control, moved, view, wait } from './tool-helpers'

export const TAB_TOOLS: ToolDef[] = [
  {
    name: 'list_tabs',
    description:
      'List open browsers of visible accounts, and blank browsers (negative account_id, not saved as an account yet). saved_accounts: pages whose login was saved as another account with save_browser_account. browser_number: the browser the account is in; accounts with the same number are side by side in one browser. browser_name: the name the user gave that browser, if any. Each has its own pages (tabs inside the browser), a status (active, running, sleeping, or unloaded = closed to save memory) and load_error when the active page failed to load. stopped_by_user: the user stopped AI in that tab, so every command to it is refused.',
    input: {},
    run: (_a, d) => {
      const { activeId, browserNames } = d.tabs.snapshot()
      const tabs = visibleTabs(d)
      const accounts = new Set(visibleScope(d.repo).accounts.map((x) => x.id))
      return {
        active_account_id: tabs.some((t) => t.id === activeId) ? activeId : null,
        tabs: tabs.map((t) => ({
          ...agentTab(t, d.tabs.loadError(t.id)?.reason ?? null, (x) => accounts.has(x)),
          ...(browserNames?.[t.slot] ? { browser_name: browserNames[t.slot] } : {}),
          ...(d.activity.isStopped(t.id) ? { stopped_by_user: true } : {}),
        })),
      }
    },
  },
  {
    name: 'open_account_tab',
    description:
      "Open the account's tab at its type home page and wait until it has loaded (up to 30 s; wait: false to skip). The tab may already be open: then it is loaded again if it was unloaded. Opens in a browser of its own, or beside another open account with in_browser_of (its account_id): an account open elsewhere then moves there with its pages. Without in_browser_of an account that is open stays where it is. Switches the user's screen to it unless background: true; every tool also works on tabs in the background. Returns ai_notes: the user's notes on how to work with this site; read them first.",
    input: {
      account_id: browserId,
      in_browser_of: browserId.optional(),
      background: z.boolean().optional(),
      wait: z.boolean().optional(),
    },
    run: async (a, d) => {
      const accountId = a.account_id as number
      const notes = browserType(d, accountId)?.aiNotes ?? ''
      const beside = a.in_browser_of as number | undefined
      if (beside !== undefined) openTab(d, beside)
      d.activity.report(accountId, control('open'))
      if (beside !== undefined) d.tabs.openIn(accountId, beside, a.background === true)
      else if (a.background === true) d.tabs.ensureRunning(accountId)
      else d.tabs.open(accountId)
      d.tabs.touch(accountId)
      if (a.wait === false) return { opened: accountId, ai_notes: notes }
      return { opened: accountId, ...(await loadResult(d, accountId)), ai_notes: notes }
    },
  },
  {
    name: 'switch_tab',
    description: "Bring an open account's tab to the front.",
    input: { account_id: browserId },
    run: (a, d) => {
      openTab(d, a.account_id as number, view('look'))
      d.tabs.activate(a.account_id as number)
      return { active: a.account_id }
    },
  },
  {
    name: 'close_tab',
    description:
      'Close all pages of an account (the login is kept). Other accounts in the same browser stay open.',
    input: { account_id: browserId },
    run: (a, d) => {
      openTab(d, a.account_id as number)
      d.tabs.close(a.account_id as number)
      return { closed: a.account_id }
    },
  },
  {
    name: 'navigate_tab',
    description:
      'Load an http(s) URL in an open tab and wait until it has loaded (up to 30 s; wait: false to skip). Not for downloading a video from a link: use download_video.',
    input: { account_id: browserId, url: z.string().max(2048), wait: z.boolean().optional() },
    run: async (a, d) => {
      const accountId = a.account_id as number
      openTab(d, accountId, control('navigate'))
      const url = validateNavUrl(a.url)
      d.tabs.navigate(accountId, url)
      if (a.wait === false) return { navigating: url }
      return { navigated: url, ...(await loadResult(d, accountId)) }
    },
  },
]

export const TAB_PAGE_TOOLS: ToolDef[] = [
  {
    name: 'open_page',
    description:
      'Open an http(s) URL as a new page (tab inside the browser) of an open account tab. Without background: true it becomes the active page, which every page tool works on. At most 10 pages: after that the URL loads in the active page. Not for downloading a video from a link: use download_video.',
    input: {
      account_id: browserId,
      url: z.string().max(2048),
      background: z.boolean().optional(),
      wait,
    },
    run: async (a, d) => {
      const accountId = a.account_id as number
      openTab(d, accountId, control('open'))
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
      openTab(d, a.account_id as number, control('open'))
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
      openTab(d, a.account_id as number, control('navigate'))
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
      openTab(d, accountId, control('open'))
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
      openTab(d, a.account_id as number, control('navigate'))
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
      openTab(d, a.account_id as number, control('navigate'))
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
      openTab(d, a.account_id as number, control('navigate'))
      d.tabs.reload(a.account_id as number, a.ignore_cache === true)
      return moved(d, a)
    },
  },
  {
    name: 'zoom_tab',
    description: 'Zoom the active page in or out, or reset to 100%. Remembered per site.',
    input: { account_id: browserId, action: z.enum(['in', 'out', 'reset']) },
    run: (a, d) => {
      openTab(d, a.account_id as number, control('zoom'))
      d.tabs.zoom(a.account_id as number, a.action as 'in' | 'out' | 'reset')
      return { zoom: visibleTabs(d).find((t) => t.id === a.account_id)?.zoom }
    },
  },
]
