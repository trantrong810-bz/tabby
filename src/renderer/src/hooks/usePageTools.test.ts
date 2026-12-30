import { act, renderHook } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { PageToolEvent } from '../../../shared/page-tools'
import { createMockApi } from '../test-api'
import { usePageTools } from './usePageTools'

describe('usePageTools', () => {
  it('holds the last code and notice until closed', () => {
    let send: (event: PageToolEvent) => void = () => undefined
    const off = vi.fn()
    window.api = createMockApi({
      onPageTool: (listener) => {
        send = listener
        return off
      },
    })
    const { result, unmount } = renderHook(() => usePageTools())
    expect([result.current.qr, result.current.notice]).toEqual([null, null])

    act(() => send({ kind: 'qr', url: 'https://a.vn/', image: 'data:x' }))
    expect(result.current.qr).toEqual({ url: 'https://a.vn/', image: 'data:x' })
    act(() => result.current.closeQr())
    expect(result.current.qr).toBeNull()

    act(() => send({ kind: 'notice', notice: 'notArticle' }))
    const first = result.current.notice
    expect(first?.kind).toBe('notArticle')
    act(() => send({ kind: 'notice', notice: 'notArticle' }))
    expect(result.current.notice?.n).not.toBe(first?.n)
    act(() => result.current.closeNotice())
    expect(result.current.notice).toBeNull()

    unmount()
    expect(off).toHaveBeenCalled()
  })
})
