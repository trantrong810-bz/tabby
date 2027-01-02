import { applyChange, type ListChange } from '../../../shared/list-change'
import type { DownloadEntry } from '../../../shared/types'
import { useLiveList } from './useLiveList'

const NONE: DownloadEntry[] = []
const load = (): Promise<DownloadEntry[]> => window.api.listDownloads()
const subscribe = (listener: (change: ListChange<DownloadEntry>) => void): (() => void) =>
  window.api.onDownloads(listener)
const apply = (list: DownloadEntry[] | null, change: ListChange<DownloadEntry>): DownloadEntry[] =>
  applyChange(list ?? NONE, change)

/** Danh sách tải chung, mới nhất trước. `open`: mở hộp Tải về thì nạp lại để biết file nào đã mất. */
export const useDownloads = (open: boolean): DownloadEntry[] =>
  useLiveList(load, subscribe, apply, open) ?? NONE
