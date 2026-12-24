import { useEffect, useId, useRef, useState } from 'react'
import { useFloating } from '../floating'
import { InfoIcon } from './icons'

export interface InfoTipProps {
  /** Tên nút cho trình đọc màn hình. */
  label: string
  /** Câu giải thích hiện khi di chuột hoặc focus. */
  text: string
}

/** Chữ (i) nhỏ cạnh một nhãn: di chuột, focus hoặc bấm thì hiện câu giải thích. */
export function InfoTip({ label, text }: InfoTipProps) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const bubbleRef = useRef<HTMLSpanElement | null>(null)
  useFloating(bubbleRef, open)

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      setOpen(false)
    }
    document.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('keydown', onKeyDown, true)
    }
  }, [open])

  return (
    <span
      className="info-tip"
      onMouseEnter={() => {
        setOpen(true)
      }}
      onMouseLeave={() => {
        setOpen(false)
      }}
      onFocus={() => {
        setOpen(true)
      }}
      onBlur={() => {
        setOpen(false)
      }}
    >
      <button
        type="button"
        className="info-tip-button"
        aria-label={label}
        aria-describedby={open ? id : undefined}
        onClick={(event) => {
          event.stopPropagation()
          setOpen(true)
        }}
        onDoubleClick={(event) => {
          event.stopPropagation()
        }}
      >
        <InfoIcon />
      </button>
      {open ? (
        <span ref={bubbleRef} id={id} role="tooltip" className="info-tip-bubble">
          {text}
        </span>
      ) : null}
    </span>
  )
}
