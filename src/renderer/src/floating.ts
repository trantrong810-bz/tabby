import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react'

export interface Point {
  x: number
  y: number
}

interface Box {
  left: number
  top: number
  right: number
  bottom: number
}

const GAP = 2
const MARGIN = 4

/**
 * Vị trí của menu/bảng nổi: neo vào một ô (`anchor`, canh mép phải, ở dưới) hoặc một điểm. Không đủ chỗ
 * bên dưới thì lật lên trên; luôn nằm trong `bounds`.
 */
export function placeFloating(
  anchor: Box,
  size: { width: number; height: number },
  bounds: Box,
  align: 'start' | 'end',
): { left: number; top: number } {
  const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(v, hi))
  const below = anchor.bottom + GAP
  const above = anchor.top - GAP - size.height
  const fitsBelow = below + size.height <= bounds.bottom - MARGIN
  const top = fitsBelow || above < bounds.top + MARGIN ? below : above
  const left = align === 'end' ? anchor.right - size.width : anchor.left
  return {
    left: clamp(left, bounds.left + MARGIN, bounds.right - MARGIN - size.width),
    top: clamp(top, bounds.top + MARGIN, bounds.bottom - MARGIN - size.height),
  }
}

/**
 * Đặt phần tử `ref` nổi trên mọi vùng cuộn bằng `position: fixed` (sửa giao diện đợt 4, mục 1 và 2: menu
 * hàng cuối và bảng lọc bị vùng cuộn cắt mất). `at` = điểm bấm chuột; không có thì neo vào phần tử cha.
 * Trong thanh bên thì không ra khỏi thanh bên, vì phần bên phải bị trang web che.
 */
export function useFloating(
  ref: RefObject<HTMLElement | null>,
  enabled: boolean,
  options: { at?: Point | null; align?: 'start' | 'end'; onClose?: () => void } = {},
): void {
  const { at = null, align = 'end', onClose } = options
  const x = at?.x ?? null
  const y = at?.y ?? null
  const closeRef = useRef(onClose)
  useEffect(() => {
    closeRef.current = onClose
  })

  useLayoutEffect(() => {
    const el = ref.current
    if (!enabled || !el) return
    const place = (): void => {
      const side = el.closest('.sidebar')?.getBoundingClientRect()
      const bounds: Box = {
        left: side?.left ?? 0,
        right: side?.right ?? window.innerWidth,
        top: 0,
        bottom: window.innerHeight,
      }
      Object.assign(el.style, {
        position: 'fixed',
        right: 'auto',
        bottom: 'auto',
        margin: '0',
        maxWidth: `${bounds.right - bounds.left - 2 * MARGIN}px`,
        maxHeight: `${bounds.bottom - bounds.top - 2 * MARGIN}px`,
      })
      const anchor: Box =
        x !== null && y !== null
          ? { left: x, right: x, top: y, bottom: y }
          : (el.parentElement ?? el).getBoundingClientRect()
      const size = { width: el.offsetWidth, height: el.offsetHeight }
      const pos = placeFloating(anchor, size, bounds, x === null ? align : 'start')
      el.style.left = `${pos.left}px`
      el.style.top = `${pos.top}px`
    }
    place()
    // Mở bằng chuột phải: cuộn thì đóng (như Windows). Neo vào nút: cuộn thì đi theo nút.
    const onScroll = (event: Event): void => {
      if (event.target instanceof Node && el.contains(event.target)) return
      if (x !== null) closeRef.current?.()
      else place()
    }
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place)
    observer?.observe(el)
    document.addEventListener('scroll', onScroll, true)
    window.addEventListener('resize', place)
    return () => {
      observer?.disconnect()
      document.removeEventListener('scroll', onScroll, true)
      window.removeEventListener('resize', place)
    }
  }, [ref, enabled, align, x, y])
}
