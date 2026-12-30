import { useEffect, useLayoutEffect, useRef } from 'react'

/** Khe giữa ô được chú thích và mũi nhọn; mũi nhọn cao 6 px (khớp `.tooltip-arrow`). */
const GAP = 2
const ARROW = 6
const EDGE = 4
/** Mũi nhọn không chạm góc bo của hộp. */
const ARROW_INSET = 12

export interface TooltipPlace {
  left: number
  top: number
  side: 'above' | 'below'
  /** Tâm mũi nhọn, tính từ mép trái của hộp. */
  arrow: number
}

/** Hộp nằm giữa phía trên ô, thiếu chỗ thì xuống dưới; mũi nhọn luôn trỏ vào giữa ô. */
export function placeTooltip(
  anchor: { left: number; right: number; top: number; bottom: number },
  size: { width: number; height: number },
  view: { width: number },
): TooltipPlace {
  const center = (anchor.left + anchor.right) / 2
  const above = anchor.top - GAP - ARROW - size.height
  const side = above >= EDGE ? 'above' : 'below'
  const left = Math.max(EDGE, Math.min(center - size.width / 2, view.width - EDGE - size.width))
  return {
    left,
    top: side === 'above' ? above : anchor.bottom + GAP + ARROW,
    side,
    arrow: Math.max(ARROW_INSET, Math.min(center - left, size.width - ARROW_INSET)),
  }
}

export interface TooltipProps {
  /** Id để phần tử được chú thích trỏ tới bằng aria-describedby. */
  id: string
  text: string
  /** Gọi khi ấn phím bất kỳ, hoặc bấm chuột ra ngoài ô được chú thích. */
  onClose: () => void
}

/**
 * Chú thích dùng chung: hộp nền tương phản có mũi nhọn trỏ vào phần tử cha. Esc chỉ đóng chú thích, không
 * lan ra menu hay hộp thoại; phím khác vẫn làm việc của nó.
 */
export function Tooltip({ id, text, onClose }: TooltipProps) {
  const ref = useRef<HTMLSpanElement | null>(null)
  const arrowRef = useRef<HTMLSpanElement | null>(null)

  useLayoutEffect(() => {
    const el = ref.current
    const anchor = el?.parentElement
    if (!el || !anchor) return
    const place = (): void => {
      const pos = placeTooltip(
        anchor.getBoundingClientRect(),
        { width: el.offsetWidth, height: el.offsetHeight },
        { width: window.innerWidth },
      )
      el.style.left = `${pos.left}px`
      el.style.top = `${pos.top}px`
      el.dataset.side = pos.side
      if (arrowRef.current) arrowRef.current.style.left = `${pos.arrow}px`
    }
    place()
    document.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    return () => {
      document.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
    }
  }, [text])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
      }
      onClose()
    }
    const onMouseDown = (event: MouseEvent): void => {
      if (!ref.current?.parentElement?.contains(event.target as Node)) onClose()
    }
    document.addEventListener('keydown', onKeyDown, true)
    document.addEventListener('mousedown', onMouseDown, true)
    return () => {
      document.removeEventListener('keydown', onKeyDown, true)
      document.removeEventListener('mousedown', onMouseDown, true)
    }
  }, [onClose])

  return (
    <span ref={ref} id={id} role="tooltip" className="tooltip">
      {text}
      <span ref={arrowRef} className="tooltip-arrow" aria-hidden="true" />
    </span>
  )
}
