export interface CookieFlushDeps {
  /** Ghi cookie của partition xuống đĩa. */
  flush(partition: string): Promise<void>
  /** Gọi sau mỗi lần ghi, kể cả khi ghi lỗi. */
  onFlushed(partition: string): void
  /** Chờ bao lâu kể từ lần đổi đầu tiên (ms). */
  delayMs?: number
}

export interface CookieFlusher {
  /** Cookie của partition vừa đổi. */
  changed(partition: string): void
  /** Hủy mọi lần ghi đang chờ (đóng app). */
  stop(): void
}

export const COOKIE_FLUSH_DELAY_MS = 3000

export function createCookieFlusher(deps: CookieFlushDeps): CookieFlusher {
  const delayMs = deps.delayMs ?? COOKIE_FLUSH_DELAY_MS
  const pending = new Map<string, ReturnType<typeof setTimeout>>()
  let stopped = false

  const runFlush = (partition: string): void => {
    pending.delete(partition)
    if (stopped) return

    const report = (): void => {
      if (!stopped) deps.onFlushed(partition)
    }

    let promise: Promise<void>
    try {
      promise = deps.flush(partition)
    } catch {
      report()
      return
    }
    void promise.then(report, report)
  }

  return {
    changed(partition) {
      if (stopped) return
      if (pending.has(partition)) return
      const timer = setTimeout(() => {
        runFlush(partition)
      }, delayMs)
      pending.set(partition, timer)
    },
    stop() {
      stopped = true
      for (const timer of pending.values()) clearTimeout(timer)
      pending.clear()
    },
  }
}
