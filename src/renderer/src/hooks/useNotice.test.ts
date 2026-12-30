import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useNotice } from './useNotice'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

describe('useNotice', () => {
  it('hides after its time, and a newer notice starts the time again', () => {
    const { result } = renderHook(() => useNotice(4000))
    act(() => result.current.showNotice('success', 'Đã chép'))
    act(() => void vi.advanceTimersByTime(3000))
    act(() => result.current.showNotice('error', 'Không lưu được'))
    act(() => void vi.advanceTimersByTime(3000))
    expect(result.current.notice).toEqual({ kind: 'error', text: 'Không lưu được' })
    act(() => void vi.advanceTimersByTime(1000))
    expect(result.current.notice).toBeNull()
  })
})
