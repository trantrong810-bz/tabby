import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { COOKIE_FLUSH_DELAY_MS, createCookieFlusher } from './cookie-flush'

describe('createCookieFlusher', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })
  afterEach(() => {
    vi.useRealTimers()
  })

  function setup(flush = vi.fn<(partition: string) => Promise<void>>(() => Promise.resolve())) {
    const onFlushed = vi.fn()
    return { flush, onFlushed, flusher: createCookieFlusher({ flush, onFlushed }) }
  }

  it('flushes once, a few seconds after the first of many changes', async () => {
    const { flush, onFlushed, flusher } = setup()
    flusher.changed('a')
    await vi.advanceTimersByTimeAsync(COOKIE_FLUSH_DELAY_MS - 1)
    // Trang đổi cookie liên tục không được đẩy lùi lần ghi.
    flusher.changed('a')
    expect(flush).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1)
    expect(flush.mock.calls).toEqual([['a']])
    expect(onFlushed.mock.calls).toEqual([['a']])
    await vi.advanceTimersByTimeAsync(COOKIE_FLUSH_DELAY_MS * 3)
    expect(flush).toHaveBeenCalledTimes(1)
  })

  it('schedules again for a change that arrives while the flush is running', async () => {
    let finish = (): void => undefined
    const flush = vi.fn<(partition: string) => Promise<void>>(
      () => new Promise<void>((resolve) => (finish = resolve)),
    )
    const { onFlushed, flusher } = setup(flush)
    flusher.changed('a')
    await vi.advanceTimersByTimeAsync(COOKIE_FLUSH_DELAY_MS)
    flusher.changed('a')
    finish()
    await vi.advanceTimersByTimeAsync(COOKIE_FLUSH_DELAY_MS)
    expect(flush).toHaveBeenCalledTimes(2)
    expect(onFlushed).toHaveBeenCalledTimes(1)
  })

  it('keeps accounts apart', async () => {
    const { flush, flusher } = setup()
    flusher.changed('a')
    await vi.advanceTimersByTimeAsync(1000)
    flusher.changed('b')
    await vi.advanceTimersByTimeAsync(COOKIE_FLUSH_DELAY_MS - 1000)
    expect(flush.mock.calls).toEqual([['a']])
    await vi.advanceTimersByTimeAsync(1000)
    expect(flush.mock.calls).toEqual([['a'], ['b']])
  })

  it('still reports, and works again, after a failed flush', async () => {
    const flush = vi.fn<(partition: string) => Promise<void>>(() =>
      Promise.reject(new Error('disk')),
    )
    const { onFlushed, flusher } = setup(flush)
    flusher.changed('a')
    await vi.advanceTimersByTimeAsync(COOKIE_FLUSH_DELAY_MS)
    expect(onFlushed).toHaveBeenCalledTimes(1)
    flusher.changed('a')
    await vi.advanceTimersByTimeAsync(COOKIE_FLUSH_DELAY_MS)
    expect(flush).toHaveBeenCalledTimes(2)
  })

  it('does nothing after stop, including for a flush that was still running', async () => {
    let finish = (): void => undefined
    const flush = vi.fn<(partition: string) => Promise<void>>(
      () => new Promise<void>((resolve) => (finish = resolve)),
    )
    const { onFlushed, flusher } = setup(flush)
    flusher.changed('a')
    await vi.advanceTimersByTimeAsync(COOKIE_FLUSH_DELAY_MS)
    flusher.changed('b')
    flusher.stop()
    finish()
    flusher.changed('c')
    await vi.advanceTimersByTimeAsync(COOKIE_FLUSH_DELAY_MS * 2)
    expect(flush.mock.calls).toEqual([['a']])
    expect(onFlushed).not.toHaveBeenCalled()
  })
})
