// Kênh IPC: Trình duyệt, tab, ô địa chỉ, tìm trong trang, ngủ và đóng tab. CHỈ CLAUDE sửa file này.
import { IPC, MAX_FIND_TEXT, PAGE_SHORTCUTS } from '../../shared/ipc-contract'
import {
  ValidationError,
  resolveAddressInput,
  validateAccountLifecyclePatch,
  validateAddressText,
  validateBoolean,
  validateBrowserId,
  validateBrowserName,
  validateId,
  validateRect,
  validateSaveAnswers,
  validateSaveTarget,
  validateTabLifecycleSettings,
  validateTestTabCount,
} from '../../shared/validation'
import { isZoomAction } from '../zoom'
import type { Handle, IpcDeps } from './types'

export function registerTabs(
  handle: Handle,
  { repo, tabs, lifecycle, address, blanks, pageKeys }: IpcDeps,
): void {
  handle(IPC.tabsList, () => tabs.snapshot())
  handle(IPC.tabsOpen, (id) => tabs.show(validateId(id)))
  handle(IPC.tabsOpenBackground, (id) => tabs.ensureRunning(validateId(id)))
  handle(IPC.tabsSuggest, (id, text) =>
    address.suggest(validateBrowserId(id), validateAddressText(text)),
  )
  handle(IPC.tabsOpenPageInput, (id, text) => {
    tabs.openPage(validateBrowserId(id), resolveAddressInput(text))
  })
  handle(IPC.tabsPasteAndGo, async (id) => {
    const accountId = validateBrowserId(id)
    tabs.navigate(accountId, resolveAddressInput(await address.clipboardText()))
  })
  handle(IPC.tabsSwitchAccount, (fromId, toId) =>
    tabs.switchAccount(validateBrowserId(fromId, 'fromId'), validateId(toId, 'toId')),
  )
  handle(IPC.tabsOpenIn, (id, browserId) =>
    tabs.openIn(validateId(id), validateBrowserId(browserId, 'browserId')),
  )
  handle(IPC.tabsOpenBlank, (typeId) => blanks.open(validateId(typeId, 'typeId')))
  handle(IPC.tabsCheckSave, (browserId, pageId, target) =>
    blanks.check(
      validateBrowserId(browserId, 'browserId'),
      validateId(pageId, 'pageId'),
      validateSaveTarget(target),
    ),
  )
  handle(IPC.tabsSaveAccount, (browserId, pageId, target, answers) =>
    blanks
      .save(
        validateBrowserId(browserId, 'browserId'),
        validateId(pageId, 'pageId'),
        validateSaveTarget(target),
        validateSaveAnswers(answers),
      )
      .then((result) => {
        // Nút Lưu vừa mất: đưa con trỏ về trang đang xem.
        pageKeys.focusPage()
        return result
      }),
  )
  handle(IPC.tabsSetBlankProxy, (browserId, proxyId) =>
    blanks.setProxy(
      validateBrowserId(browserId, 'browserId'),
      proxyId === null ? null : validateId(proxyId, 'proxyId'),
    ),
  )
  handle(IPC.tabsClose, (id) => tabs.close(validateBrowserId(id)))
  handle(IPC.tabsActivate, (id) => tabs.activate(validateBrowserId(id)))
  // Ô địa chỉ: không phải địa chỉ thì tìm trên Google (MCP vẫn chỉ nhận địa chỉ, xem mcp/tools.ts).
  handle(IPC.tabsNavigate, (id, url) =>
    tabs.navigate(validateBrowserId(id), resolveAddressInput(url)),
  )
  handle(IPC.tabsBack, (id) => tabs.goBack(validateBrowserId(id)))
  handle(IPC.tabsForward, (id) => tabs.goForward(validateBrowserId(id)))
  handle(IPC.tabsReload, (id) => tabs.reload(validateBrowserId(id)))
  handle(IPC.tabsOpenNewTab, (id) => {
    tabs.openNewTab(validateBrowserId(id))
  })
  handle(IPC.tabsRenameBrowser, (id, name) =>
    tabs.renameBrowser(validateBrowserId(id), validateBrowserName(name)),
  )
  handle(IPC.tabsActivatePage, (id, pageId) =>
    tabs.showPage(validateBrowserId(id), validateId(pageId)),
  )
  handle(IPC.tabsClosePage, (id, pageId) => {
    if (!tabs.closeInStrip(validateBrowserId(id), validateId(pageId)))
      throw new Error('the home page of an account cannot be closed')
  })
  handle(IPC.tabsPageShortcut, (id, action) => {
    const shortcut = PAGE_SHORTCUTS.find((name) => name === action)
    if (!shortcut) throw new ValidationError('action', 'is not a page shortcut')
    const browserId = validateBrowserId(id)
    if (!tabs.runPageShortcut(browserId, shortcut)) return false
    // Tab mới là một "Trống" khác, không còn là `browserId`.
    if (shortcut === 'newPage') pageKeys.focusAddress(tabs.snapshot().activeId ?? browserId)
    else pageKeys.focusPage()
    return true
  })
  handle(IPC.findStart, (id, text, forward) => {
    if (typeof text !== 'string' || text.length > MAX_FIND_TEXT)
      throw new ValidationError('text', `must be text of at most ${MAX_FIND_TEXT} characters`)
    pageKeys.find(validateBrowserId(id), text, validateBoolean(forward))
  })
  handle(IPC.findStop, (focusPage) => {
    const focus = validateBoolean(focusPage)
    pageKeys.stopFind()
    if (focus) pageKeys.focusPage()
  })
  handle(IPC.tabsZoom, (id, action) => {
    if (!isZoomAction(action)) throw new ValidationError('action', 'must be in, out or reset')
    tabs.zoom(validateBrowserId(id), action)
  })
  handle(IPC.tabsSetArea, (rect) => tabs.setArea(validateRect(rect)))
  handle(IPC.tabsLifecycleGet, () => lifecycle.get())
  handle(IPC.tabsLifecycleSet, (settings) => lifecycle.set(validateTabLifecycleSettings(settings)))
  handle(IPC.accountsSetLifecycle, (id, patch) => {
    const account = repo.setAccountLifecycle(validateId(id), validateAccountLifecyclePatch(patch))
    lifecycle.accountChanged(account)
    return account
  })
  handle(IPC.tabsOpenTest, (n) => {
    const count = validateTestTabCount(n)
    const typeOrder = new Map(repo.listAccountTypes().map((t, i) => [t.id, i]))
    const candidates = repo
      .listAccounts()
      .filter((a) => typeOrder.has(a.typeId) && !tabs.has(a.id))
      .sort((a, b) => typeOrder.get(a.typeId)! - typeOrder.get(b.typeId)!)
      .slice(0, count)
    for (const a of candidates) tabs.open(a.id)
    return candidates.length
  })
}
