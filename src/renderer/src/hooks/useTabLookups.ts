import { useCallback, useMemo } from 'react'
import type { MetricsSample, TabStatus, TabsSnapshot } from '../../../shared/types'

/** Tra nhanh theo tài khoản, dùng cho mỗi hàng của thanh bên và các bảng. */
export function useTabLookups(snapshot: TabsSnapshot, metricsSample: MetricsSample | null) {
  // Trạng thái tab theo tài khoản: chấm ở thanh bên và bộ lọc Đang mở / Đang ngủ.
  const statusById = useMemo(
    () => new Map(snapshot.tabs.map((tab) => [tab.id, tab.status] as const)),
    [snapshot.tabs],
  )
  const tabStatusFor = useCallback(
    (accountId: number): TabStatus | null => statusById.get(accountId) ?? null,
    [statusById],
  )
  const slotById = useMemo(
    () => new Map(snapshot.tabs.map((tab) => [tab.id, tab.slot] as const)),
    [snapshot.tabs],
  )
  const slotFor = useCallback(
    (accountId: number): number | null => slotById.get(accountId) ?? null,
    [slotById],
  )
  const memoryById = useMemo(
    () => new Map((metricsSample?.tabs ?? []).map((tab) => [tab.accountId, tab.memoryKB] as const)),
    [metricsSample],
  )
  const memoryFor = useCallback(
    (accountId: number): number | null => memoryById.get(accountId) ?? null,
    [memoryById],
  )

  return { tabStatusFor, slotFor, memoryFor }
}
