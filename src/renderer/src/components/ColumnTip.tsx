import { useEffect, useRef } from 'react'
import { useFloating } from '../floating'

export interface ColumnTipProps {
  /** Id để nút tiêu đề trỏ tới bằng aria-describedby. */
  id: string
  /** Câu giải thích hiện khi di chuột vào ô tiêu đề hoặc focus nút bên trong. */
  text: string
  /** Gọi khi bấm Esc để đóng chú thích. */
  onClose: () => void
}

/** Chú thích của một cột, neo vào ô tiêu đề (phần tử cha). */
export function ColumnTip({ id, text, onClose }: ColumnTipProps) {
  const ref = useRef<HTMLSpanElement | null>(null)
  useFloating(ref, true)

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      onClose()
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('keydown', onKeyDown, true)
    }
  }, [onClose])

  return (
    <span ref={ref} id={id} role="tooltip" className="info-tip-bubble">
      {text}
    </span>
  )
}
