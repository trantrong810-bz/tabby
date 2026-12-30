import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { AccountType, ProxyServer } from '../../../shared/types'
import type { YesNo } from '../account-import-filter'
import {
  EMPTY_HAS_FILTER,
  HAS_FIELDS,
  toggleHas as withHasToggled,
  type HasField,
  type HasFilter,
  type ProxyFlag,
  type SortState,
  type StatusFilter,
} from '../accounts-table'
import {
  loadAccountsView,
  readSessionSelection,
  saveAccountsView,
  writeSessionSelection,
} from '../accounts-view-state'
import type { RowSelection } from '../row-selection'

const SCROLL_SAVE_MS = 300

export interface AccountsViewOptions {
  types: AccountType[]
  proxies: ProxyServer[]
  /** Chọn sẵn chip loại này. null = giữ bộ lọc đã nhớ. */
  initialTypeId: number | null
  /** Chỉ lọc theo proxy này. null = giữ bộ lọc đã nhớ. */
  initialProxyId: number | null
  /** Tìm sẵn chữ này, bỏ mọi bộ lọc, chọn sẵn các tài khoản. */
  initialSearch: { text: string; ids: number[]; only?: boolean } | null
}

/**
 * Trạng thái làm việc của màn Quản lý tài khoản: chữ tìm, chip lọc, sắp xếp, dòng đang chọn, vị trí cuộn.
 * Tự nhớ (`accounts-view-state.ts`); dòng đang chọn chỉ nhớ khi app đang chạy.
 */
export function useAccountsView({
  types,
  proxies,
  initialTypeId,
  initialProxyId,
  initialSearch,
}: AccountsViewOptions) {
  const [saved] = useState(() => loadAccountsView(window.localStorage))
  // Mở từ màn Quản lý proxy: chỉ lọc theo proxy đó để thấy đủ tài khoản đang dùng nó.
  const fromProxy = initialProxyId !== null
  // Hai lối vào này phải thấy đủ tài khoản được chỉ tới nên bỏ bộ lọc đã nhớ.
  const fresh = fromProxy || initialSearch !== null
  const [text, setText] = useState(initialSearch?.text ?? (fromProxy ? '' : saved.text))
  const [statuses, setStatuses] = useState<ReadonlySet<StatusFilter>>(
    () => new Set(fresh ? [] : saved.statuses),
  )
  const [typeIds, setTypeIds] = useState<ReadonlySet<number>>(
    () => new Set(initialTypeId !== null ? [initialTypeId] : fresh ? [] : saved.typeIds),
  )
  const [proxyFlags, setProxyFlags] = useState<ReadonlySet<ProxyFlag>>(
    () => new Set(fresh ? [] : saved.proxyFlags),
  )
  const [proxyIds, setProxyIds] = useState<ReadonlySet<number>>(
    () => new Set(fromProxy ? [initialProxyId] : fresh ? [] : saved.proxyIds),
  )
  const [has, setHas] = useState<HasFilter>(() =>
    fresh
      ? EMPTY_HAS_FILTER
      : {
          cookies: new Set(saved.has.cookies),
          username: new Set(saved.has.username),
          notes: new Set(saved.has.notes),
        },
  )
  const [sort, setSort] = useState<SortState>(saved.sort)
  const [selection, setSelection] = useState<RowSelection>(() => {
    if (initialSearch)
      return { ids: new Set(initialSearch.ids), anchor: initialSearch.ids[0] ?? null, cursor: null }
    const kept = readSessionSelection()
    return { ids: new Set(kept.ids), anchor: kept.anchor, cursor: null }
  })
  /** "Xem tài khoản vừa nhập", bấm một thông báo: chỉ hiện các tài khoản này (không nhớ khi đóng màn). */
  const [recentIds, setRecentIds] = useState<ReadonlySet<number> | null>(() =>
    initialSearch?.only ? new Set(initialSearch.ids) : null,
  )
  /** `recentIds` là từ thông báo, chưa phải vừa nhập ở màn này. */
  const [fromNotice, setFromNotice] = useState(initialSearch?.only === true)
  const scrollTop = useRef(saved.scrollTop)
  const scrollTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Chip của loại đã bị xóa không còn tác dụng: bỏ khỏi bộ lọc.
  const activeTypeIds = useMemo(() => {
    const known = new Set(types.map((type) => type.id))
    return new Set([...typeIds].filter((id) => known.has(id)))
  }, [typeIds, types])

  // Proxy đã bị xóa không còn tác dụng trong bộ lọc (vẫn nhớ id: danh sách có thể chưa tải xong).
  const activeProxyIds = useMemo(() => {
    const known = new Set(proxies.map((p) => p.id))
    return new Set([...proxyIds].filter((id) => known.has(id)))
  }, [proxyIds, proxies])

  const viewRef = useRef({
    text,
    statuses,
    typeIds: activeTypeIds,
    proxyFlags,
    proxyIds,
    has,
    sort,
  })
  useLayoutEffect(() => {
    viewRef.current = { text, statuses, typeIds: activeTypeIds, proxyFlags, proxyIds, has, sort }
  })
  const persist = useCallback((): void => {
    const v = viewRef.current
    saveAccountsView(window.localStorage, {
      text: v.text,
      statuses: [...v.statuses],
      typeIds: [...v.typeIds],
      proxyFlags: [...v.proxyFlags],
      proxyIds: [...v.proxyIds],
      has: {
        cookies: [...v.has.cookies],
        username: [...v.has.username],
        notes: [...v.has.notes],
      },
      sort: v.sort,
      scrollTop: scrollTop.current,
    })
  }, [])

  useEffect(persist, [text, statuses, typeIds, proxyFlags, proxyIds, has, sort, persist])
  useEffect(
    () => writeSessionSelection({ ids: [...selection.ids], anchor: selection.anchor }),
    [selection],
  )
  useEffect(
    () => () => {
      if (scrollTimer.current) clearTimeout(scrollTimer.current)
      persist()
    },
    [persist],
  )

  const onScrollChange = (top: number): void => {
    scrollTop.current = top
    if (scrollTimer.current) clearTimeout(scrollTimer.current)
    scrollTimer.current = setTimeout(persist, SCROLL_SAVE_MS)
  }

  const toggleStatus = (f: StatusFilter): void =>
    setStatuses((prev) => {
      const next = new Set(prev)
      if (next.has(f)) next.delete(f)
      else next.add(f)
      return next
    })

  const toggleType = (id: number): void =>
    setTypeIds(() => {
      const next = new Set(activeTypeIds)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const toggleHas = (field: HasField, value: YesNo): void =>
    setHas((prev) => withHasToggled(prev, field, value))

  const toggleProxyFlag = (f: ProxyFlag): void =>
    setProxyFlags((prev) => {
      const next = new Set(prev)
      if (next.has(f)) next.delete(f)
      else next.add(f)
      return next
    })

  const toggleProxy = (id: number): void =>
    setProxyIds(() => {
      const next = new Set(activeProxyIds)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const pickedProxies = proxies.filter((p) => activeProxyIds.has(p.id))
  const hasChips =
    statuses.size > 0 ||
    activeTypeIds.size > 0 ||
    proxyFlags.size > 0 ||
    pickedProxies.length > 0 ||
    HAS_FIELDS.some((field) => has[field].size > 0)
  /** Bỏ mọi chip lọc (giữ chữ đang gõ trong ô lọc). */
  const clearChips = (): void => {
    setStatuses(new Set())
    setTypeIds(new Set())
    setProxyFlags(new Set())
    setProxyIds(new Set())
    setHas(EMPTY_HAS_FILTER)
    setRecentIds(null)
  }
  const showChipRow = hasChips || recentIds !== null

  return {
    text,
    setText,
    statuses,
    toggleStatus,
    typeIds: activeTypeIds,
    toggleType,
    proxyFlags,
    toggleProxyFlag,
    /** Các proxy đang lọc và còn tồn tại. */
    proxyIds: activeProxyIds,
    pickedProxies,
    toggleProxy,
    clearProxies: (): void => setProxyIds(new Set()),
    has,
    toggleHas,
    recentIds,
    fromNotice,
    setRecentIds,
    /** Chỉ hiện các tài khoản vừa nhập ở màn này. */
    showImported: (ids: number[]): void => {
      setFromNotice(false)
      setRecentIds(new Set(ids))
    },
    hasChips,
    showChipRow,
    clearChips,
    sort,
    setSort,
    selection,
    setSelection,
    initialScrollTop: saved.scrollTop,
    onScrollChange,
  }
}

export type AccountsViewState = ReturnType<typeof useAccountsView>
