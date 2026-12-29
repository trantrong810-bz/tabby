import { accountMatches } from '../../shared/text'
import type { Account, AccountType, PageState, TabState, TabsSnapshot } from '../../shared/types'

/** Một nhóm trong ô chọn tài khoản: loại và các tài khoản khớp chữ tìm. */
export interface PickerGroup {
  type: AccountType
  accounts: Account[]
}

/** Một tab ở dải tab: trang và tài khoản (hoặc "Trống") của nó. */
export interface StripTab {
  tab: TabState
  page: PageState
}

/** Một trình duyệt riêng đang mở. */
export interface OpenBrowser {
  slot: number
  /** Tên người dùng đặt; không có thì theo tab đầu tiên. */
  name?: string
  /** Các tab theo thứ tự trên dải tab. */
  strip: StripTab[]
  /** Id tài khoản (âm là "Trống") theo thứ tự tab đầu tiên của mỗi tài khoản. */
  ids: number[]
}

/** Gom các tài khoản đang mở theo trình duyệt. */
export function openBrowsers({ tabs, pageOrder, browserNames }: TabsSnapshot): OpenBrowser[] {
  const rank = new Map(pageOrder.map((id, i) => [id, i]))
  const at = ({ page }: StripTab): number => rank.get(page.id) ?? Number.MAX_SAFE_INTEGER
  const bySlot = new Map<number, StripTab[]>()
  for (const tab of tabs) {
    const strip = bySlot.get(tab.slot) ?? []
    strip.push(...tab.pages.map((page) => ({ tab, page })))
    bySlot.set(tab.slot, strip)
  }
  return [...bySlot].map(([slot, tabsHere]) => {
    const strip = tabsHere.sort((a, b) => at(a) - at(b))
    const name = browserNames?.[slot]
    const ids = [...new Set(strip.map(({ tab }) => tab.id))]
    return { slot, ...(name ? { name } : {}), strip, ids }
  })
}

/**
 * Một dòng ở thanh bên: tài khoản, "Trống" (id âm), hoặc trình duyệt chứa nhiều tài khoản (các tài khoản
 * của nó là `child`, nằm ngay dưới).
 */
export type BrowserRow =
  | { kind: 'account'; key: string; slot: number; account: Account; child: boolean }
  | { kind: 'blank'; key: string; slot: number; tab: TabState; child: boolean }
  | { kind: 'browser'; key: string; slot: number; id: number; browser: OpenBrowser }

/** Id của dòng trình duyệt: số âm, xa hẳn id của trình duyệt "Trống". */
const browserRowId = (slot: number): number => -1_000_000_000 - slot

/** Mọi trình duyệt đang mở, xếp theo số thứ tự. Tài khoản chưa mở thì bỏ. */
export function browserRows(
  accounts: readonly Account[],
  blanks: readonly TabState[],
  slotFor: (accountId: number) => number | null,
  browsers: readonly OpenBrowser[] = [],
): BrowserRow[] {
  const shared = new Map(browsers.filter((b) => b.ids.length > 1).map((b) => [b.slot, b]))
  const rows: Exclude<BrowserRow, { kind: 'browser' }>[] = []
  for (const account of accounts) {
    const slot = slotFor(account.id)
    if (slot === null) continue
    rows.push({ kind: 'account', key: `a${account.id}`, slot, account, child: shared.has(slot) })
  }
  for (const tab of blanks) {
    rows.push({
      kind: 'blank',
      key: `a${tab.id}`,
      slot: tab.slot,
      tab,
      child: shared.has(tab.slot),
    })
  }
  const place = (row: (typeof rows)[number]): number =>
    shared.get(row.slot)?.ids.indexOf(row.kind === 'account' ? row.account.id : row.tab.id) ?? 0
  rows.sort((a, b) => a.slot - b.slot || place(a) - place(b))
  return rows.flatMap((row, i): BrowserRow[] => {
    const browser = shared.get(row.slot)
    if (!browser || rows[i - 1]?.slot === row.slot) return [row]
    const id = browserRowId(row.slot)
    return [{ kind: 'browser', key: `a${id}`, slot: row.slot, id, browser }, row]
  })
}

/** Tài khoản của mọi loại cho ô chọn, theo thứ tự loại; loại không còn tài khoản khớp thì bỏ. */
export function pickerGroups(
  types: readonly AccountType[],
  accounts: readonly Account[],
  query: string,
): PickerGroup[] {
  const q = query.trim().replace(/^#/, '')
  const groups: PickerGroup[] = []
  for (const type of types) {
    const matched = accounts.filter(
      (account) => account.typeId === type.id && accountMatches(account, q),
    )
    if (matched.length > 0) groups.push({ type, accounts: matched })
  }
  return groups
}
