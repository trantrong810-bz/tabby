// Trình duyệt "Trống" cho giao diện và AI: mở, đổi proxy, lưu trang đang xem của trình duyệt bất kỳ thành
// tài khoản (docs/plans/luu-tai-khoan-moi-tab.md). CHỈ CLAUDE sửa: chép cookie đăng nhập.
import { NotFoundError } from '../shared/ipc-contract'
import type { Repository } from '../shared/repository-contract'
import type { BlankBrowsers } from './blank-browsers'
import type { BrowserLookup } from './browser-lookup'
import type { BrowserSessions } from './browser-sessions'
import type { BlankController } from './ipc/types'
import type { ProxyManager } from './proxies'
import type { ProxyStore } from './proxy-store'
import { SaveAccount } from './save-account'
import { cookiesSuffice, lookAtPage, saveSignIn } from './save-sign-in'
import type { TabManager } from './tabs'

export interface BlankControllerDeps {
  repo: Repository
  tabs: Pick<
    TabManager,
    'snapshot' | 'has' | 'reloadAll' | 'pageWebContents' | 'moveToAccount' | 'open' | 'refresh'
  >
  blanks: BlankBrowsers
  browsers: BrowserLookup
  sessions: Pick<BrowserSessions, 'editor' | 'mirror'>
  proxies: { store: Pick<ProxyStore, 'get'>; manager: Pick<ProxyManager, 'accountsChanged'> }
  /** Số tài khoản dùng proxy đổi. */
  publishProxies(): void
}

export function createBlankController(deps: BlankControllerDeps): BlankController {
  const { repo, tabs, blanks, browsers, sessions, proxies } = deps
  const saveAccount = new SaveAccount({
    page: (browserId, pageId) => {
      const tab = tabs.snapshot().tabs.find((t) => t.id === browserId)
      const page = tab?.pages.find((p) => p.id === pageId)
      if (!tab || !page) return null
      const account = repo.getAccount(browserId)
      const uid = browsers.uid(browserId)
      if (uid === null) return null
      return {
        uid,
        url: page.url,
        save: tab.pageSaves[pageId] ?? { kind: 'none' },
        browserTypeId: account?.typeId ?? null,
        others: tab.pages.filter((p) => p.id !== pageId).map((p) => p.url),
        proxyId: account ? account.proxyId : (tab.blank?.proxyId ?? null),
      }
    },
    types: () => repo.listAccountTypes(),
    accounts: (typeId) => repo.listAccounts(typeId),
    isOpen: (accountId) => tabs.has(accountId),
    detach: (accountId) => blanks.detach(accountId),
    reload: (accountId) => tabs.reloadAll(accountId),
    cookies: (uid) => sessions.editor.list(uid),
    signIn: (browserId, pageId, homeUrl, cookies) =>
      saveSignIn(homeUrl, cookies, Date.now(), () => {
        const wc = tabs.pageWebContents(browserId, pageId)
        return wc ? lookAtPage(wc) : Promise.resolve('unknown')
      }),
    cookiesSuffice,
    createType: (input) => repo.createAccountType(input),
    createAccount: (typeId, proxyId) => {
      const account = repo.createAccount({ typeId })
      // Tài khoản đi tiếp bằng đúng proxy đã dùng để đăng nhập.
      if (proxyId !== null) {
        repo.updateAccounts([account.id], { proxyId })
        deps.publishProxies()
      }
      return account.id
    },
    link: (browserId, pageId, typeId, accountId, once) =>
      blanks.link(browserId, pageId, typeId, accountId, once),
    mirror: (uid, records, site) => sessions.mirror(uid, records, site),
    move: (browserId, pageId, accountId, url) =>
      tabs.moveToAccount(browserId, pageId, accountId, url),
  })
  return {
    open: (typeId) => {
      if (!repo.getAccountType(typeId)) throw new NotFoundError()
      const { id } = blanks.create(typeId)
      tabs.open(id)
      return id
    },
    check: (browserId, pageId, target) => saveAccount.check(browserId, pageId, target),
    save: async (browserId, pageId, target, answers) => {
      const result = await saveAccount.save(browserId, pageId, target, answers)
      tabs.refresh()
      return result
    },
    setProxy: async (browserId, proxyId) => {
      if (!blanks.get(browserId)) throw new NotFoundError()
      if (proxyId !== null) proxies.store.get(proxyId)
      if (!blanks.setProxy(browserId, proxyId)) return
      tabs.refresh()
      await proxies.manager.accountsChanged([browserId])
    },
  }
}
