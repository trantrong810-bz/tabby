// Trạng thái làm việc của màn Quản lý tài khoản. Chữ tìm, chip lọc, sắp xếp, vị trí cuộn lưu vào
// localStorage (còn sau khi tắt app). Dòng đang chọn chỉ giữ trong bộ nhớ khi app đang chạy.
import { isAccountColumnKey } from '../../shared/account-columns'
import type { AccountColumnKey } from '../../shared/types'
import type { ProxyFlag, SortState, StatusFilter } from './accounts-table'

export const ACCOUNTS_VIEW_KEY = 'tabby.accountsView.v1'

export interface AccountsView {
  text: string
  statuses: StatusFilter[]
  /** Loại đã chọn trong bộ lọc; rỗng = mọi loại. */
  typeIds: number[]
  /** Nhóm Proxy của bộ lọc. */
  proxyFlags: ProxyFlag[]
  proxyIds: number[]
  sort: SortState
  scrollTop: number
}

export const EMPTY_ACCOUNTS_VIEW: AccountsView = {
  text: '',
  statuses: [],
  typeIds: [],
  proxyFlags: [],
  proxyIds: [],
  sort: null,
  scrollTop: 0,
}

type ReadStorage = Pick<Storage, 'getItem'>
type WriteStorage = Pick<Storage, 'setItem'>

const STATUS_VALUES: readonly StatusFilter[] = ['open', 'sleeping', 'alwaysOn']
const PROXY_FLAGS: readonly ProxyFlag[] = ['with', 'without', 'bad']

function idList(v: unknown): number[] {
  const out: number[] = []
  if (Array.isArray(v))
    for (const id of v)
      if (typeof id === 'number' && Number.isInteger(id) && id > 0 && !out.includes(id))
        out.push(id)
  return out
}

function parseSort(v: unknown): SortState {
  if (typeof v !== 'object' || v === null) return null
  const { key, dir } = v as { key?: unknown; dir?: unknown }
  if (!isAccountColumnKey(key) || (dir !== 'asc' && dir !== 'desc')) return null
  return { key, dir }
}

/** Không lưu, hỏng hoặc đọc lỗi thì trả trạng thái trống; giá trị lạ bị bỏ. */
export function loadAccountsView(storage: ReadStorage): AccountsView {
  let value: unknown
  try {
    const raw = storage.getItem(ACCOUNTS_VIEW_KEY)
    if (raw === null) return { ...EMPTY_ACCOUNTS_VIEW }
    value = JSON.parse(raw)
  } catch {
    return { ...EMPTY_ACCOUNTS_VIEW }
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value))
    return { ...EMPTY_ACCOUNTS_VIEW }
  const v = value as Record<string, unknown>
  const statuses: StatusFilter[] = []
  if (Array.isArray(v.statuses))
    for (const s of v.statuses)
      if (STATUS_VALUES.includes(s as StatusFilter) && !statuses.includes(s as StatusFilter))
        statuses.push(s as StatusFilter)
  const typeIds = idList(v.typeIds)
  const proxyFlags: ProxyFlag[] = []
  if (Array.isArray(v.proxyFlags))
    for (const f of v.proxyFlags)
      if (PROXY_FLAGS.includes(f as ProxyFlag) && !proxyFlags.includes(f as ProxyFlag))
        proxyFlags.push(f as ProxyFlag)
  const scroll = v.scrollTop
  return {
    text: typeof v.text === 'string' ? v.text : '',
    statuses,
    typeIds,
    proxyFlags,
    proxyIds: idList(v.proxyIds),
    sort: parseSort(v.sort),
    scrollTop: typeof scroll === 'number' && Number.isFinite(scroll) && scroll > 0 ? scroll : 0,
  }
}

export function saveAccountsView(storage: WriteStorage, view: AccountsView): void {
  try {
    storage.setItem(ACCOUNTS_VIEW_KEY, JSON.stringify(view))
  } catch {
    // bộ nhớ đầy hoặc bị chặn: bỏ qua, lần sau mở màn về trạng thái trống
  }
}

export interface SessionSelection {
  ids: number[]
  anchor: number | null
}

let selection: SessionSelection = { ids: [], anchor: null }

export function readSessionSelection(): SessionSelection {
  return { ids: [...selection.ids], anchor: selection.anchor }
}

export function writeSessionSelection(next: SessionSelection): void {
  selection = { ids: [...next.ids], anchor: next.anchor }
}

/** Cho test. */
export function resetSessionSelection(): void {
  selection = { ids: [], anchor: null }
}

export const COLUMN_WIDTHS_KEY = 'tabby.accountsColumnWidths.v1'
export const MIN_COLUMN_WIDTH = 48
export const MAX_COLUMN_WIDTH = 800
export type ColumnWidths = Partial<Record<AccountColumnKey, number>>

export function clampColumnWidth(px: number): number {
  return Math.min(MAX_COLUMN_WIDTH, Math.max(MIN_COLUMN_WIDTH, Math.round(px)))
}

/** Độ rộng cột đã kéo (px); cột không có = độ rộng tự động. */
export function loadColumnWidths(storage: ReadStorage): ColumnWidths {
  let value: unknown
  try {
    const raw = storage.getItem(COLUMN_WIDTHS_KEY)
    if (raw === null) return {}
    value = JSON.parse(raw)
  } catch {
    return {}
  }
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return {}
  const out: ColumnWidths = {}
  for (const [key, px] of Object.entries(value as Record<string, unknown>))
    if (isAccountColumnKey(key) && typeof px === 'number' && Number.isFinite(px))
      out[key] = clampColumnWidth(px)
  return out
}

export function saveColumnWidths(storage: WriteStorage, widths: ColumnWidths): void {
  try {
    storage.setItem(COLUMN_WIDTHS_KEY, JSON.stringify(widths))
  } catch {
    // bỏ qua
  }
}
