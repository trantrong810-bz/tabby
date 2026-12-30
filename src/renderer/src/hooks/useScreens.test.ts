import { act, renderHook } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { createMockApi } from '../test-api'
import { useScreens } from './useScreens'

describe('useScreens', () => {
  beforeEach(() => {
    window.api = createMockApi()
  })

  it('shows one screen at a time, and goes back to the page', () => {
    const { result } = renderHook(() => useScreens())
    expect(result.current.screen).toBeNull()
    act(() => result.current.open({ kind: 'proxies', selectId: 3 }))
    act(() => result.current.open({ kind: 'accounts' }))
    expect(result.current.screen).toEqual({ kind: 'accounts' })
    act(() => result.current.close())
    expect(result.current.screen).toBeNull()
  })

  it('raises the AI panel above the bottom bar of a screen', () => {
    const { result } = renderHook(() => useScreens())
    expect(window.api.raiseAiPanel).toHaveBeenLastCalledWith(false)
    act(() => result.current.open({ kind: 'notifications', accountId: null }))
    expect(window.api.raiseAiPanel).toHaveBeenLastCalledWith(true)
    act(() => result.current.close())
    expect(window.api.raiseAiPanel).toHaveBeenLastCalledWith(false)
  })
})
