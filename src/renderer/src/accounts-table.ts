// Hàm thuần của bảng quản lý tài khoản: lọc, sắp xếp, chọn theo đoạn.
import type {
  Account,
  AccountColumnKey,
  AccountType,
  MuseUsage,
  ProxyServer,
  TabStatus,
} from '../../shared/types'
import { accountMatches } from '../../shared/text'
import type { YesNo } from './account-import-filter'

export type StatusFilter = 'open' | 'sleeping' | 'alwaysOn'
/** Chip nhóm Proxy: có proxy, không dùng proxy, proxy lỗi (lần kiểm tra/tải cuối). */
export type ProxyFlag = 'with' | 'without' | 'bad'

/** Bộ lọc nhóm Proxy: OR giữa các chip và các proxy đã chọn; không chọn gì = không lọc. */
export interface ProxyFilter {
  flags: ReadonlySet<ProxyFlag>
  ids: ReadonlySet<number>
}
/** Ba nhóm Có / Không có của bộ lọc. */
export type HasField = 'cookies' | 'username' | 'notes'
export const HAS_FIELDS: readonly HasField[] = ['cookies', 'username', 'notes']
export type HasFilter = Readonly<Record<HasField, ReadonlySet<YesNo>>>
export const EMPTY_HAS_FILTER: HasFilter = {
  cookies: new Set(),
  username: new Set(),
  notes: new Set(),
}
export function toggleHas(filter: HasFilter, field: HasField, value: YesNo): HasFilter {
  const next = new Set(filter[field])
  if (next.has(value)) next.delete(value)
  else next.add(value)
  return { ...filter, [field]: next }
}
export type SortState = { key: AccountColumnKey; dir: 'asc' | 'desc' } | null

export interface RowContext {
  statusFor: (id: number) => TabStatus | null
  memoryFor: (id: number) => number | null
  /** Số cookie của trang chủ loại; null = chưa đếm. */
  cookiesFor?: (id: number) => number | null
  /** Số liệu Muse; undefined = không phải tài khoản Muse, hoặc chưa tải. */
  museFor?: (id: number) => MuseUsage | undefined
  /** Tên loại (cột Loại). */
  typeNameFor?: (typeId: number) => string
  /** Loại (vẽ icon ở cột Loại; `mcpEnabled` false thì khóa ô cột MCP). */
  typeFor?: (
    typeId: number,
  ) =>
    | (Pick<AccountType, 'name' | 'icon' | 'autoIcon'> & Partial<Pick<AccountType, 'mcpEnabled'>>)
    | undefined
  /** Proxy của tài khoản (cột Proxy, bộ lọc Proxy); undefined nếu không có hoặc chưa tải. */
  proxyFor?: (proxyId: number) => Pick<ProxyServer, 'id' | 'name' | 'status'> | undefined
  /** Thứ tự của loại trên thanh bên (để thứ tự mặc định giống thanh bên: theo loại, rồi trong loại). */
  typeOrderFor?: (typeId: number) => number
  /** Cột có nghĩa với tài khoản này không (loại không có cột đó thì ô "Không có"). Mặc định có. */
  appliesTo?: (account: Account, key: AccountColumnKey) => boolean
}

/**
 * Chữ theo accountMatches; chip trạng thái là AND (open = có tab, sleeping = sleeping/unloaded);
 * chip loại là OR giữa các loại đã chọn, không chọn loại nào = mọi loại.
 * Nhóm Có / Không có: mỗi nhóm phải khớp (matchesHas).
 */
export function filterAccounts(
  accounts: Account[],
  text: string,
  statuses: ReadonlySet<StatusFilter>,
  ctx: RowContext,
  typeIds: ReadonlySet<number> = new Set(),
  proxy: ProxyFilter = { flags: new Set(), ids: new Set() },
  has: HasFilter = EMPTY_HAS_FILTER,
): Account[] {
  return accounts.filter((account) => {
    if (typeIds.size > 0 && !typeIds.has(account.typeId)) return false
    if (!matchesProxy(account, proxy, ctx)) return false
    if (!matchesHas(account, has, ctx)) return false
    if (!accountMatches(account, text)) return false
    const status = ctx.statusFor(account.id)
    if (statuses.has('open') && status === null) return false
    if (statuses.has('sleeping') && status !== 'sleeping' && status !== 'unloaded') return false
    if (statuses.has('alwaysOn') && !account.alwaysOn) return false
    return true
  })
}

/** Nhóm Proxy: tài khoản khớp nếu khớp một chip hoặc dùng một proxy đã chọn. */
export function matchesProxy(account: Account, proxy: ProxyFilter, ctx: RowContext): boolean {
  if (proxy.flags.size === 0 && proxy.ids.size === 0) return true
  const id = account.proxyId
  if (id === null) return proxy.flags.has('without')
  if (proxy.flags.has('with') || proxy.ids.has(id)) return true
  return proxy.flags.has('bad') && ctx.proxyFor?.(id)?.status === 'bad'
}

/**
 * Ba nhóm Có / Không có: nhóm không chọn gì hoặc chọn cả hai chip thì bỏ qua, còn lại phải khớp
 * mọi nhóm. Cookie chưa đếm (null) không khớp chip nào.
 */
export function matchesHas(account: Account, has: HasFilter, ctx: RowContext): boolean {
  const yes = (v: boolean): YesNo => (v ? 'yes' : 'no')
  for (const field of HAS_FIELDS) {
    const picked = has[field]
    if (picked.size === 0 || picked.size === 2) continue
    if (field === 'cookies') {
      const count = ctx.cookiesFor?.(account.id) ?? null
      if (count === null) return false
      if (!picked.has(yes(count > 0))) return false
    } else if (field === 'username') {
      if (!picked.has(yes((account.username ?? '').trim() !== ''))) return false
    } else if (!picked.has(yes(account.notes.trim() !== ''))) {
      return false
    }
  }
  return true
}

const STATUS_RANK: Record<TabStatus, number> = { active: 0, running: 1, sleeping: 2, unloaded: 3 }

/** Giá trị so sánh của một ô; null = trống (luôn xếp cuối). */
function sortValue(
  account: Account,
  key: AccountColumnKey,
  ctx: RowContext,
): string | number | null {
  if (ctx.appliesTo && !ctx.appliesTo(account, key)) return null
  switch (key) {
    case 'id':
      return account.id
    case 'nickname':
      return account.nickname.trim() || null
    case 'type':
      return ctx.typeNameFor?.(account.typeId) || null
    case 'username':
      return account.username?.trim() || null
    case 'proxy':
      return account.proxyId === null ? null : (ctx.proxyFor?.(account.proxyId)?.name ?? null)
    case 'museQuota': {
      const quota = ctx.museFor?.(account.id)?.quota
      // Tăng dần = dùng ít trước; hết tuần thì xếp theo phần bổ sung đã dùng.
      if (!quota || quota.weekUsed === null) return null
      return quota.weekUsed < 100 ? quota.weekUsed : 100 + (quota.extraUsed ?? 100)
    }
    case 'museVideos': {
      const usage = ctx.museFor?.(account.id)
      return usage && usage.chatsReadAt !== null ? usage.videosToday : null
    }
    case 'museTasks': {
      const usage = ctx.museFor?.(account.id)
      return usage && usage.chatsReadAt !== null ? usage.requestsToday : null
    }
    case 'tags':
      return account.tags.length > 0 ? account.tags.join(', ') : null
    case 'notes':
      return account.notes.trim() || null
    case 'status': {
      const status = ctx.statusFor(account.id)
      return status === null ? 4 : STATUS_RANK[status]
    }
    case 'alwaysOn':
      return account.alwaysOn ? 0 : 1
    case 'mcp':
      return account.mcpEnabled ? 0 : 1
    case 'cookies':
      return ctx.cookiesFor?.(account.id) ?? null
    case 'secrets':
      return (account.hasPassword ? 0 : 2) + (account.hasTotp ? 0 : 1)
    case 'memory':
      return ctx.memoryFor(account.id)
    case 'updatedAt':
      return account.updatedAt
    case 'createdAt':
      return account.createdAt ?? null
  }
}

/** Thứ tự thanh bên: theo thứ tự loại, rồi thứ tự tài khoản trong loại. */
function sidebarOrder(ctx: RowContext): (a: Account, b: Account) => number {
  const typeOrder = ctx.typeOrderFor ?? (() => 0)
  return (a, b) =>
    typeOrder(a.typeId) - typeOrder(b.typeId) ||
    a.typeId - b.typeId ||
    a.sortOrder - b.sortOrder ||
    a.id - b.id
}

/** Không đổi mảng gốc. null = thứ tự thanh bên. Ô trống xếp cuối ở cả hai chiều. */
export function sortAccounts(accounts: Account[], sort: SortState, ctx: RowContext): Account[] {
  const out = [...accounts]
  const bySidebarOrder = sidebarOrder(ctx)
  if (sort === null) return out.sort(bySidebarOrder)
  const sign = sort.dir === 'asc' ? 1 : -1
  const values = new Map(out.map((a) => [a.id, sortValue(a, sort.key, ctx)]))
  return out.sort((a, b) => {
    const va = values.get(a.id) ?? null
    const vb = values.get(b.id) ?? null
    if (va === null && vb === null) return bySidebarOrder(a, b)
    if (va === null) return 1
    if (vb === null) return -1
    const cmp =
      typeof va === 'number' && typeof vb === 'number'
        ? va - vb
        : String(va).localeCompare(String(vb), 'vi')
    return cmp !== 0 ? sign * cmp : bySidebarOrder(a, b)
  })
}

/** Tăng → giảm → bỏ; bấm cột khác thì tăng. */
export function nextSort(current: SortState, key: AccountColumnKey): SortState {
  if (current === null || current.key !== key) return { key, dir: 'asc' }
  return current.dir === 'asc' ? { key, dir: 'desc' } : null
}

/** Loại chung của các tài khoản, hoặc null nếu khác loại. */
export function commonTypeId(accounts: readonly Account[], ids: readonly number[]): number | null {
  const set = new Set(accounts.filter((a) => ids.includes(a.id)).map((a) => a.typeId))
  return set.size === 1 ? [...set][0]! : null
}
