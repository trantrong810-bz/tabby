// Đổi một dòng SQLite của bảng loại và tài khoản thành đối tượng dùng trong app (không có mật khẩu, 2FA).
import type { Account, AccountType } from '../shared/types'

export const ACCOUNT_TYPE_COLUMNS =
  'id, name, home_url, color, icon, auto_icon, icon_bg, sort_order, mcp_enabled, mcp_page_control, ai_notes, identity_cookie, updated_at'
export const ACCOUNT_COLUMNS =
  'id, type_id, uid, label, username, notes, tags, password_enc IS NOT NULL AS has_password, totp_enc IS NOT NULL AS has_totp, sort_order, mcp_enabled, always_on, sleep_after, close_after, proxy_id, created_at, edited_at, updated_at'

function parseTags(raw: unknown): string[] {
  try {
    const v: unknown = JSON.parse(typeof raw === 'string' ? raw : '[]')
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []
  } catch {
    return []
  }
}

export function mapAccountType(row: Record<string, unknown>): AccountType {
  return {
    id: Number(row.id),
    name: row.name as string,
    homeUrl: row.home_url as string,
    color: (row.color as string | null) ?? null,
    icon: (row.icon as string | null) ?? null,
    autoIcon: (row.auto_icon as string | null) ?? null,
    iconBg: (row.icon_bg as string | null) ?? null,
    sortOrder: Number(row.sort_order),
    mcpEnabled: Number(row.mcp_enabled) === 1,
    mcpPageControl: Number(row.mcp_page_control) === 1,
    aiNotes: typeof row.ai_notes === 'string' ? row.ai_notes : '',
    identityCookie: typeof row.identity_cookie === 'string' ? row.identity_cookie : '',
    updatedAt: row.updated_at as string,
  }
}

export function mapAccount(row: Record<string, unknown>): Account {
  return {
    id: Number(row.id),
    typeId: Number(row.type_id),
    uid: row.uid as string,
    nickname: row.label as string,
    username: (row.username as string | null) ?? null,
    notes: (row.notes as string | null) ?? '',
    tags: parseTags(row.tags),
    hasPassword: Number(row.has_password) === 1,
    hasTotp: Number(row.has_totp) === 1,
    sortOrder: Number(row.sort_order),
    mcpEnabled: Number(row.mcp_enabled) === 1,
    alwaysOn: Number(row.always_on) === 1,
    sleepAfterMinutes: row.sleep_after === null ? null : Number(row.sleep_after),
    closeAfterMinutes: row.close_after === null ? null : Number(row.close_after),
    proxyId: row.proxy_id === null || row.proxy_id === undefined ? null : Number(row.proxy_id),
    createdAt: (row.created_at as string | null) ?? null,
    updatedAt: (row.edited_at as string | null) ?? (row.updated_at as string),
  }
}
