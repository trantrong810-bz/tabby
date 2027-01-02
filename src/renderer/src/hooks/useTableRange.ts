import { useLayoutEffect, useState, type RefObject } from 'react'
import { visibleRows, type RowLayout } from '../row-layout'

const OVERSCAN = 8

/**
 * Các hàng cần vẽ của bảng dài: phần đang thấy thêm vài hàng hai đầu. Chưa đo được chiều cao (bảng bị ẩn,
 * môi trường test) thì là mọi hàng.
 */
export function useTableRange(
  scrollRef: RefObject<HTMLElement | null>,
  layout: RowLayout,
): { start: number; end: number } {
  const [range, setRange] = useState<{ start: number; end: number } | null>(null)
  useLayoutEffect(() => {
    const scroller = scrollRef.current
    if (!scroller) return
    const update = (): void => {
      const height = scroller.clientHeight
      const next = height === 0 ? null : visibleRows(layout, scroller.scrollTop, height, OVERSCAN)
      setRange((prev) => (prev?.start === next?.start && prev?.end === next?.end ? prev : next))
    }
    update()
    scroller.addEventListener('scroll', update, { passive: true })
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update)
    observer?.observe(scroller)
    return () => {
      scroller.removeEventListener('scroll', update)
      observer?.disconnect()
    }
  }, [scrollRef, layout])
  const count = layout.tops.length - 1
  return { start: Math.min(range?.start ?? 0, count), end: Math.min(range?.end ?? count, count) }
}
