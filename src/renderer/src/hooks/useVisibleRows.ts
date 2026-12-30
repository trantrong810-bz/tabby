import { useLayoutEffect, useRef, useState } from 'react'

/** Chiều cao một hàng gồm khe 2px (= --sidebar-row-height). Danh sách chỉ vẽ các hàng đang nhìn thấy. */
export const ROW_HEIGHT = 38
/** Số hàng vẽ thêm phía trên/dưới vùng nhìn thấy để cuộn không bị trống. */
const OVERSCAN = 12

/** Danh sách dài ở thanh bên: chỉ vẽ các hàng từ `start` tới trước `end`. */
export function useVisibleRows(count: number) {
  const scrollRef = useRef<HTMLDivElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const [range, setRange] = useState<{ start: number; end: number } | null>(null)

  // Chỉ vẽ các hàng trong vùng nhìn thấy của thanh bên (phần tử cuộn là .sidebar-scroll).
  useLayoutEffect(() => {
    const scroller = scrollRef.current
    const list = listRef.current
    if (!scroller || !list) return
    const update = (): void => {
      const height = scroller.clientHeight
      if (height === 0) {
        // Chưa có bố cục (test, cửa sổ ẩn): vẽ hết.
        setRange((prev) => (prev === null ? prev : null))
        return
      }
      const top = list.getBoundingClientRect().top - scroller.getBoundingClientRect().top
      const start = Math.max(0, Math.floor(-top / ROW_HEIGHT) - OVERSCAN)
      const end = Math.min(count, Math.ceil((height - top) / ROW_HEIGHT) + OVERSCAN)
      setRange((prev) =>
        prev !== null && prev.start === start && prev.end === end ? prev : { start, end },
      )
    }
    update()
    scroller.addEventListener('scroll', update, { passive: true })
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update)
    observer?.observe(scroller)
    return () => {
      scroller.removeEventListener('scroll', update)
      observer?.disconnect()
    }
  }, [count])

  return {
    scrollRef,
    listRef,
    start: range === null ? 0 : Math.min(range.start, count),
    end: range === null ? count : Math.min(range.end, count),
  }
}
