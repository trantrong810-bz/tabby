import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ListChange } from '../../../shared/list-change'
import type { DownloadEntry } from '../../../shared/types'
import { createMockApi } from '../test-api'
import { useDownloads } from './useDownloads'

const entry = (id: number): DownloadEntry => ({
  id,
  accountId: 1,
  accountLabel: '1',
  fileName: `1_f${id}`,
  path: `/d/1_f${id}`,
  host: '',
  state: 'completed',
  receivedBytes: 0,
  totalBytes: 0,
  startedAt: '',
  endedAt: null,
  dangerous: false,
  canResume: false,
  missing: false,
})

describe('useDownloads', () => {
  let emit: (change: ListChange<DownloadEntry>) => void = () => undefined
  const unsubscribe = vi.fn()

  beforeEach(() => {
    unsubscribe.mockClear()
    window.api = createMockApi({
      listDownloads: vi.fn().mockResolvedValue([entry(1)]),
      onDownloads: vi.fn((listener: (change: ListChange<DownloadEntry>) => void) => {
        emit = listener
        return unsubscribe
      }),
    })
  })

  it('loads the list, then follows pushes from main', async () => {
    const { result, unmount } = renderHook(() => useDownloads(false))
    await waitFor(() => expect(result.current).toHaveLength(1))
    act(() => emit({ rows: [entry(2)], gone: [] }))
    expect(result.current.map((d) => d.id)).toEqual([2, 1])
    unmount()
    expect(unsubscribe).toHaveBeenCalled()
  })

  it('keeps a pushed list over a slower initial load', async () => {
    let resolve: (list: DownloadEntry[]) => void = () => undefined
    vi.mocked(window.api.listDownloads).mockReturnValueOnce(new Promise((r) => (resolve = r)))
    const { result } = renderHook(() => useDownloads(false))
    act(() => emit({ rows: [entry(3)], gone: [] }))
    await act(() => {
      resolve([])
      return Promise.resolve()
    })
    expect(result.current.map((d) => d.id)).toEqual([3])
  })
})
