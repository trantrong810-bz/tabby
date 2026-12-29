import type { Account, AccountType, ProxyServer, TabState } from '../../shared/types'

/** Tài khoản mẫu cho test. */
export function makeAccount(id: number, patch: Partial<Account> = {}): Account {
  return {
    id,
    typeId: 1,
    uid: `u${id}`,
    nickname: `Acc ${id}`,
    username: `user${id}`,
    notes: '',
    tags: [],
    hasPassword: false,
    hasTotp: false,
    sortOrder: id,
    mcpEnabled: true,
    alwaysOn: false,
    sleepAfterMinutes: null,
    closeAfterMinutes: null,
    proxyId: null,
    createdAt: null,
    updatedAt: '2026-12-20T00:00:00.000Z',
    ...patch,
  }
}

/** Proxy mẫu cho test. */
export function makeProxy(id: number, patch: Partial<ProxyServer> = {}): ProxyServer {
  return {
    id,
    name: `P${id}`,
    protocol: 'http',
    host: `p${id}.test`,
    port: 8000 + id,
    username: '',
    hasPassword: false,
    notes: '',
    status: 'unknown',
    exitIp: null,
    latencyMs: null,
    checkedAt: null,
    expiresOn: null,
    accountCount: 0,
    updatedAt: '2026-12-21T00:00:00.000Z',
    ...patch,
  }
}

/** Trình duyệt đang mở (một tab trang chủ) cho test; `id` là id tài khoản. */
export function makeTab(id: number, patch: Partial<TabState> = {}): TabState {
  const url = 'https://www.facebook.com/'
  return {
    id,
    blank: null,
    pageSaves: {
      1:
        id > 0 ? { kind: 'account', accountId: id } : { kind: 'unsaved', typeIds: [1], own: false },
    },
    slot: 1,
    status: 'running',
    url,
    title: 'Facebook',
    loading: false,
    canGoBack: false,
    canGoForward: false,
    pages: [{ id: 1, home: true, url, title: 'Facebook', loading: false }],
    activePageId: 1,
    zoom: 1,
    ...patch,
  }
}

/** Loại tài khoản mẫu cho test. */
export function makeType(id: number, patch: Partial<AccountType> = {}): AccountType {
  return {
    id,
    name: `Loại ${id}`,
    homeUrl: 'https://example.com/',
    color: null,
    icon: null,
    autoIcon: null,
    iconBg: null,
    sortOrder: id,
    mcpEnabled: false,
    mcpPageControl: false,
    aiNotes: '',
    identityCookie: '',
    updatedAt: '2026-12-20T00:00:00.000Z',
    ...patch,
  }
}
