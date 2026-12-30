import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useAppDialogs } from './useAppDialogs'

describe('useAppDialogs', () => {
  it('keeps settings open under quick search, and closes only what is named', () => {
    const { result } = renderHook(() => useAppDialogs())
    act(() => result.current.openSettings('mcp'))
    act(() => result.current.show('palette'))
    expect(result.current.isOpen('settings')).toBe(true)
    expect(result.current.isOpen('palette')).toBe(true)
    act(() => result.current.hide('settings', 'trash'))
    expect(result.current.isOpen('settings')).toBe(false)
    expect(result.current.isOpen('palette')).toBe(true)
    expect(result.current.section).toBe('mcp')
  })

  it('gives the same show and hide on every render, so listeners are not set up again', () => {
    const { result } = renderHook(() => useAppDialogs())
    const { show, hide } = result.current
    act(() => show('trash'))
    expect(result.current.show).toBe(show)
    expect(result.current.hide).toBe(hide)
  })
})
