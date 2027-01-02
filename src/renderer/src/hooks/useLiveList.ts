import { useEffect, useState } from 'react'

/**
 * Dữ liệu nạp một lần rồi ghép các thay đổi main gửi sang. Thay đổi tới trong lúc đang nạp được ghép lại
 * lên kết quả nạp, nên không mất và không bị bản cũ hơn đè. Các hàm phải giữ nguyên tham chiếu.
 * `round` đổi thì nạp lại. Null khi chưa có gì.
 */
export function useLiveList<S, U>(
  load: () => Promise<S>,
  subscribe: (listener: (update: U) => void) => () => void,
  apply: (state: S | null, update: U) => S,
  round: unknown = null,
): S | null {
  const [state, setState] = useState<S | null>(null)
  useEffect(() => {
    let cancelled = false
    let waiting: U[] | null = []
    const unsubscribe = subscribe((update) => {
      if (cancelled) return
      waiting?.push(update)
      // Chưa nạp xong lần đầu thì chưa hiện: danh sách chỉ có vài dòng vừa đổi là sai.
      setState((prev) => (prev === null && waiting !== null ? prev : apply(prev, update)))
    })
    load().then(
      (loaded) => {
        if (cancelled) return
        const late = waiting ?? []
        waiting = null
        setState(late.reduce<S>(apply, loaded))
      },
      () => {
        const late = waiting ?? []
        waiting = null
        if (!cancelled && late.length > 0)
          setState((prev) => prev ?? late.reduce<S | null>(apply, null))
      },
    )
    return () => {
      cancelled = true
      unsubscribe()
    }
  }, [load, subscribe, apply, round])
  return state
}
