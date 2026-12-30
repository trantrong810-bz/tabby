import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Account, TabState, TabStatus } from '../../../shared/types'
import { accountMatches, normalizeText } from '../../../shared/text'
import type { OpenBrowser } from '../browser-list'

/** Bộ lọc trạng thái (chip). Bộ lọc loại dùng id loại. Không lưu khi tắt app. */
export type StatusFilter = 'sleeping' | 'alwaysOn'
export const STATUS_FILTERS: StatusFilter[] = ['sleeping', 'alwaysOn']
export const STATUS_LABEL: Record<StatusFilter, string> = {
  sleeping: 'sidebar.filterSleeping',
  alwaysOn: 'sidebar.filterAlwaysOn',
}

interface SidebarFilterInput {
  accounts: readonly Account[]
  blanks: readonly TabState[]
  browsers: readonly OpenBrowser[]
  filter: string
  slotFor: (accountId: number) => number | null
  tabStatusFor: ((accountId: number) => TabStatus | null) | undefined
}

/** Bộ lọc của thanh bên (chữ, trạng thái, loại) và các trình duyệt đang khớp. */
export function useSidebarFilters({
  accounts,
  blanks,
  browsers,
  filter,
  slotFor,
  tabStatusFor,
}: SidebarFilterInput) {
  const { t } = useTranslation()
  const blankName = t('sidebar.blank')
  const [statusFilters, setStatusFilters] = useState<ReadonlySet<StatusFilter>>(() => new Set())
  const [typeFilters, setTypeFilters] = useState<ReadonlySet<number>>(() => new Set())
  const hasChips = statusFilters.size > 0 || typeFilters.size > 0
  const clear = (): void => {
    setStatusFilters(new Set())
    setTypeFilters(new Set())
  }

  const toggleStatus = (f: StatusFilter): void =>
    setStatusFilters((prev) => {
      const next = new Set(prev)
      if (!next.delete(f)) next.add(f)
      return next
    })
  const toggleType = (id: number): void =>
    setTypeFilters((prev) => {
      const next = new Set(prev)
      if (!next.delete(id)) next.add(id)
      return next
    })

  const nameBySlot = useMemo(() => new Map(browsers.map((b) => [b.slot, b.name ?? ''])), [browsers])
  /** Tên trình duyệt chứa chữ đang lọc thì hiện mọi tài khoản trong đó. */
  const nameMatches = useCallback(
    (slot: number | null): boolean => {
      const q = normalizeText(filter.trim())
      return q !== '' && normalizeText(nameBySlot.get(slot ?? 0) ?? '').includes(q)
    },
    [filter, nameBySlot],
  )

  /** Tài khoản đang mở khớp bộ lọc. */
  const shownAccounts = useMemo(
    () =>
      accounts.filter((account) => {
        if (!accountMatches(account, filter) && !nameMatches(slotFor(account.id))) return false
        if (typeFilters.size > 0 && !typeFilters.has(account.typeId)) return false
        if (statusFilters.has('sleeping')) {
          const status = tabStatusFor?.(account.id) ?? null
          if (status !== 'sleeping' && status !== 'unloaded') return false
        }
        return !statusFilters.has('alwaysOn') || account.alwaysOn
      }),
    [accounts, filter, nameMatches, slotFor, typeFilters, statusFilters, tabStatusFor],
  )

  /** Trình duyệt "Trống" khớp bộ lọc: tìm theo chữ "Trống" và tiêu đề trang; loại là loại chọn lúc mở. */
  const shownBlanks = useMemo(() => {
    const q = normalizeText(filter.trim())
    return blanks.filter((tab) => {
      const text = normalizeText(`${blankName} ${tab.title}`)
      if (q !== '' && !text.includes(q) && !nameMatches(tab.slot)) return false
      if (typeFilters.size > 0 && !typeFilters.has(tab.blank?.typeId ?? 0)) return false
      if (statusFilters.has('alwaysOn')) return false
      return (
        !statusFilters.has('sleeping') || tab.status === 'sleeping' || tab.status === 'unloaded'
      )
    })
  }, [blanks, blankName, filter, nameMatches, typeFilters, statusFilters])

  return {
    statusFilters,
    typeFilters,
    toggleStatus,
    toggleType,
    hasChips,
    clear,
    filtering: filter.trim() !== '' || hasChips,
    nameBySlot,
    shownAccounts,
    shownBlanks,
  }
}

export type SidebarFiltersState = ReturnType<typeof useSidebarFilters>
