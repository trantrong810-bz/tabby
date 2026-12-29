import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { TabsSnapshot } from '../../../shared/types'
import { createMockApi } from '../test-api'
import { useTabs } from './useTabs'

const tab = (id: number) => ({
  id,
  url: `https://site/${id}`,
  title: `T${id}`,
  status: 'running' as const,
  loading: false,
  canGoBack: false,
  canGoForward: false,
  pages: [],
  activePageId: 0,
  slot: 1,
  blank: null,
  pageSaves: {},
  zoom: 1,
})

describe('useTabs', () => {
  let emit: (s: TabsSnapshot) => void = () => undefined
  const unsubscribe = vi.fn()

  beforeEach(() => {
    unsubscribe.mockClear()
    window.api = createMockApi({
      listTabs: vi.fn().mockResolvedValue({ tabs: [tab(1)], activeId: 1, pageOrder: [] }),
      onTabsChanged: vi.fn((listener: (s: TabsSnapshot) => void) => {
        emit = listener
        return unsubscribe
      }),
    })
  })

  it('starts empty, then loads the current tabs', async () => {
    const { result } = renderHook(() => useTabs())
    expect(result.current).toEqual({ tabs: [], activeId: null, pageOrder: [] })
    await waitFor(() => expect(result.current.activeId).toBe(1))
    expect(result.current.tabs).toEqual([tab(1)])
  })

  it('follows changes pushed from main', async () => {
    const { result } = renderHook(() => useTabs())
    await waitFor(() => expect(result.current.activeId).toBe(1))
    act(() => emit({ tabs: [tab(1), tab(2)], activeId: 2, pageOrder: [] }))
    expect(result.current.activeId).toBe(2)
    expect(result.current.tabs).toHaveLength(2)
  })

  it('unsubscribes on unmount', () => {
    const { unmount } = renderHook(() => useTabs())
    unmount()
    expect(unsubscribe).toHaveBeenCalled()
  })
})
