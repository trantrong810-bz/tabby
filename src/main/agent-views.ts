// Dạng dữ liệu trả cho AI qua MCP. Không có tên đăng nhập, mật khẩu, cookie, uid/partition hay cờ nội bộ.
import type { Account, AccountType, ProxyServer, TabState, Trash } from '../shared/types'

export interface AgentType {
  id: number
  name: string
  home_url: string
  color: string | null
  ai_notes: string
}

export interface AgentAccount {
  id: number
  type_id: number
  name: string
  nickname: string
  notes: string
  tags: string[]
  always_on: boolean
  sleep_after_minutes: number | null
  close_after_minutes: number | null
  proxy_id: number | null
  has_username: boolean
  has_password: boolean
  has_totp: boolean
}

export interface AgentTab {
  account_id: number
  browser: 'account' | 'blank'
  /** Số của trình duyệt trong app; các tài khoản cùng số nằm chung một trình duyệt. */
  browser_number: number
  /** null: tab mới, chưa có loại. */
  type_id?: number | null
  proxy_id?: number | null
  saved_accounts?: { page_id: number; account_id: number }[]
  status: TabState['status']
  url: string
  title: string
  loading: boolean
  load_error?: string
  can_go_back: boolean
  can_go_forward: boolean
  zoom: number
  pages: {
    page_id: number
    home: boolean
    active: boolean
    url: string
    title: string
    loading: boolean
  }[]
}

export interface AgentProxy {
  id: number
  name: string
  protocol: ProxyServer['protocol']
  host: string
  port: number
  has_login: boolean
  has_password: boolean
  notes: string
  status: ProxyServer['status']
  exit_ip: string | null
  latency_ms: number | null
  checked_at: string | null
  expires_on: string | null
  account_count: number
}

export interface AgentTrash {
  types: (AgentType & { deleted_at: string; account_count: number })[]
  accounts: (AgentAccount & { deleted_at: string; type_name: string; type_deleted: boolean })[]
}

export function agentType(type: AccountType): AgentType {
  return {
    id: type.id,
    name: type.name,
    home_url: type.homeUrl,
    color: type.color,
    ai_notes: type.aiNotes,
  }
}

export function agentAccount(account: Account): AgentAccount {
  const nickname = account.nickname
  return {
    id: account.id,
    type_id: account.typeId,
    name: nickname === '' ? `#${account.id}` : `#${account.id} (${nickname})`,
    nickname: nickname,
    notes: account.notes,
    tags: account.tags,
    always_on: account.alwaysOn,
    sleep_after_minutes: account.sleepAfterMinutes,
    close_after_minutes: account.closeAfterMinutes,
    proxy_id: account.proxyId,
    has_username: account.username !== null && account.username !== '',
    has_password: account.hasPassword,
    has_totp: account.hasTotp,
  }
}

/**
 * `loadError`: lỗi tải của trang đang xem (null nếu trang tải được). `visible`: tài khoản AI được thấy;
 * trang đã lưu vào tài khoản khác thì không lộ id.
 */
export function agentTab(
  tab: TabState,
  loadError: string | null,
  visible: (accountId: number) => boolean,
): AgentTab {
  const blank = tab.blank
  const result: AgentTab = {
    account_id: tab.id,
    browser: blank !== null ? 'blank' : 'account',
    browser_number: tab.slot,
    status: tab.status,
    url: tab.url,
    title: tab.title,
    loading: tab.loading,
    can_go_back: tab.canGoBack,
    can_go_forward: tab.canGoForward,
    zoom: tab.zoom,
    pages: tab.pages.map((page) => ({
      page_id: page.id,
      home: page.home,
      active: page.id === tab.activePageId,
      url: page.url,
      title: page.title,
      loading: page.loading,
    })),
  }
  if (blank !== null) {
    result.type_id = blank.typeId
    result.proxy_id = blank.proxyId
  }
  const saved = tab.pages.flatMap(({ id }) => {
    const save = tab.pageSaves[id]
    return save?.kind === 'account' && save.accountId !== tab.id && visible(save.accountId)
      ? [{ page_id: id, account_id: save.accountId }]
      : []
  })
  if (blank !== null || saved.length > 0) result.saved_accounts = saved
  if (loadError !== null) {
    result.load_error = loadError
  }
  return result
}

export function agentProxy(proxy: ProxyServer): AgentProxy {
  return {
    id: proxy.id,
    name: proxy.name,
    protocol: proxy.protocol,
    host: proxy.host,
    port: proxy.port,
    has_login: proxy.username !== '',
    has_password: proxy.hasPassword,
    notes: proxy.notes,
    status: proxy.status,
    exit_ip: proxy.exitIp,
    latency_ms: proxy.latencyMs,
    checked_at: proxy.checkedAt,
    expires_on: proxy.expiresOn,
    account_count: proxy.accountCount,
  }
}

/** Chỉ phần AI được thấy: loại trong `visibleTypeIds` và tài khoản chưa bị tắt riêng của các loại đó. */
export function agentTrash(trash: Trash, visibleTypeIds: ReadonlySet<number>): AgentTrash {
  return {
    types: trash.types
      .filter((type) => visibleTypeIds.has(type.id))
      .map((type) => ({
        ...agentType(type),
        deleted_at: type.deletedAt,
        account_count: type.accountCount,
      })),
    accounts: trash.accounts
      .filter((account) => account.mcpEnabled && visibleTypeIds.has(account.typeId))
      .map((account) => ({
        ...agentAccount(account),
        deleted_at: account.deletedAt,
        type_name: account.typeName,
        type_deleted: account.typeDeleted,
      })),
  }
}
