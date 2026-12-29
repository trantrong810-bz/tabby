import { describe, expect, it } from 'vitest'
import type { Account, AccountType, ProxyServer, TabState } from '../shared/types'
import { agentAccount, agentProxy, agentTab, agentTrash, agentType } from './agent-views'

const type: AccountType = {
  id: 2,
  name: 'Gmail',
  homeUrl: 'https://mail.google.com/',
  color: null,
  icon: null,
  autoIcon: 'data:image/png;base64,AA',
  iconBg: null,
  sortOrder: 1,
  mcpEnabled: true,
  mcpPageControl: true,
  aiNotes: 'Không gửi thư.',
  identityCookie: 'sid',
  updatedAt: '2026-12-24T00:00:00Z',
}
const account: Account = {
  id: 7,
  typeId: 2,
  uid: 'uid-7',
  nickname: 'Shop',
  username: 'an@x.vn',
  notes: 'khách sỉ',
  tags: ['vip'],
  hasPassword: true,
  hasTotp: false,
  sortOrder: 1,
  mcpEnabled: true,
  alwaysOn: true,
  sleepAfterMinutes: 5,
  closeAfterMinutes: 10,
  proxyId: 3,
  createdAt: null,
  updatedAt: '2026-12-24T00:00:00Z',
}
const viewed = {
  id: 7,
  type_id: 2,
  name: '#7 (Shop)',
  nickname: 'Shop',
  notes: 'khách sỉ',
  tags: ['vip'],
  always_on: true,
  sleep_after_minutes: 5,
  close_after_minutes: 10,
  proxy_id: 3,
  has_username: true,
  has_password: true,
  has_totp: false,
}
const viewedType = {
  id: 2,
  name: 'Gmail',
  home_url: 'https://mail.google.com/',
  color: null,
  ai_notes: 'Không gửi thư.',
}
const tab: TabState = {
  id: 7,
  blank: null,
  pageSaves: { 11: { kind: 'account', accountId: 7 } },
  slot: 1,
  status: 'running',
  url: 'https://b/',
  title: 'B',
  loading: false,
  canGoBack: true,
  canGoForward: false,
  pages: [
    { id: 11, home: true, url: 'https://a/', title: 'A', loading: false },
    { id: 12, home: false, url: 'https://b/', title: 'B', loading: false },
  ],
  activePageId: 12,
  zoom: 1,
}

describe('what an AI agent sees', () => {
  it('shows a type without icons, cookies or switches', () => {
    expect(agentType(type)).toEqual(viewedType)
  })

  it('shows an account without the username itself', () => {
    expect(agentAccount(account)).toEqual(viewed)
    const bare = { ...account, nickname: '', username: '' }
    expect(agentAccount(bare)).toMatchObject({ name: '#7', has_username: false })
    expect(agentAccount({ ...account, username: null }).has_username).toBe(false)
  })

  it('shows every page of a tab and marks the active one', () => {
    expect(agentTab(tab, null, () => true)).toStrictEqual({
      account_id: 7,
      browser: 'account',
      browser_number: 1,
      status: 'running',
      url: 'https://b/',
      title: 'B',
      loading: false,
      can_go_back: true,
      can_go_forward: false,
      zoom: 1,
      pages: [
        { page_id: 11, home: true, active: false, url: 'https://a/', title: 'A', loading: false },
        { page_id: 12, home: false, active: true, url: 'https://b/', title: 'B', loading: false },
      ],
    })
    expect(agentTab(tab, 'ERR_FAILED', () => true).load_error).toBe('ERR_FAILED')
  })

  it('shows pages of an account browser saved as other accounts, only those the AI may see', () => {
    const pageSaves: TabState['pageSaves'] = {
      11: { kind: 'account', accountId: 7 },
      12: { kind: 'account', accountId: 9 },
    }
    expect(agentTab({ ...tab, pageSaves }, null, () => true).saved_accounts).toEqual([
      { page_id: 12, account_id: 9 },
    ])
    expect(agentTab({ ...tab, pageSaves }, null, () => false).saved_accounts).toBeUndefined()
  })

  it('shows the type, proxy and saved accounts of a blank browser', () => {
    const blank = { typeId: 2, proxyId: null }
    const pageSaves: TabState['pageSaves'] = {
      11: { kind: 'account', accountId: 9 },
      12: { kind: 'unsaved', typeIds: [], own: false },
    }
    expect(agentTab({ ...tab, id: -1, blank, pageSaves }, null, () => true)).toMatchObject({
      account_id: -1,
      browser: 'blank',
      type_id: 2,
      proxy_id: null,
      saved_accounts: [{ page_id: 11, account_id: 9 }],
    })
  })

  it('shows a proxy without its login', () => {
    const proxy: ProxyServer = {
      id: 3,
      name: 'VN 1',
      protocol: 'http',
      host: 'p.x.vn',
      port: 8080,
      username: 'proxyuser',
      hasPassword: true,
      notes: 'thuê tháng',
      status: 'ok',
      exitIp: '1.2.3.4',
      latencyMs: 80,
      checkedAt: '2026-12-24T00:00:00Z',
      expiresOn: null,
      accountCount: 2,
      updatedAt: '2026-12-24T00:00:00Z',
    }
    expect(agentProxy(proxy)).toEqual({
      id: 3,
      name: 'VN 1',
      protocol: 'http',
      host: 'p.x.vn',
      port: 8080,
      has_login: true,
      has_password: true,
      notes: 'thuê tháng',
      status: 'ok',
      exit_ip: '1.2.3.4',
      latency_ms: 80,
      checked_at: '2026-12-24T00:00:00Z',
      expires_on: null,
      account_count: 2,
    })
    expect(agentProxy({ ...proxy, username: '' }).has_login).toBe(false)
  })

  it('shows only the visible part of the trash', () => {
    const deleted = { deletedAt: '2026-12-24T01:00:00Z' }
    const inTrash = { ...account, ...deleted, typeName: 'Gmail', typeDeleted: true }
    const trash = {
      types: [
        { ...type, ...deleted, accountCount: 1 },
        { ...type, id: 5, ...deleted, accountCount: 0 },
      ],
      accounts: [
        inTrash,
        { ...inTrash, id: 8, mcpEnabled: false },
        { ...inTrash, id: 9, typeId: 5 },
      ],
    }
    expect(agentTrash(trash, new Set([2]))).toEqual({
      types: [{ ...viewedType, deleted_at: deleted.deletedAt, account_count: 1 }],
      accounts: [
        { ...viewed, deleted_at: deleted.deletedAt, type_name: 'Gmail', type_deleted: true },
      ],
    })
  })
})
