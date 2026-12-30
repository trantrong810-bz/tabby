import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { useCoversPage } from './usePageCovers'

/** Giá trị của một mục; null là mục "không dùng". */
export type PickerValue = number | null

/** Trạng thái của một ô chọn có ô tìm (`PickerFrame` vẽ khung). */
export function usePicker() {
  const listId = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  /** Mục đang được chỉ tới; undefined = chưa chỉ, theo mặc định của ô chọn. */
  const [pointed, setPointed] = useState<PickerValue | undefined>(undefined)

  useCoversPage(open)
  useEffect(() => {
    if (!open) return
    inputRef.current?.focus()
    const onPointer = (event: PointerEvent): void => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointer, true)
    return () => document.removeEventListener('pointerdown', onPointer, true)
  }, [open])

  return {
    listId,
    rootRef,
    buttonRef,
    inputRef,
    open,
    query,
    pointed,
    setPointed,
    toggle: (): void => {
      setQuery('')
      setPointed(undefined)
      setOpen((prev) => !prev)
    },
    search: (text: string): void => {
      setQuery(text)
      setPointed(undefined)
    },
    close: useCallback((): void => setOpen(false), []),
    /** Đóng và trả con trỏ về nút mở. */
    closeToButton: useCallback((): void => {
      setOpen(false)
      buttonRef.current?.focus()
    }, []),
  }
}

export type Picker = ReturnType<typeof usePicker>
