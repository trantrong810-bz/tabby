import { useEffect, useRef, type RefObject } from 'react'

/**
 * Bấm Lưu mà có ô sai: đưa bàn phím tới ô sai đầu tiên (sửa giao diện đợt 4, mục 10). Gọi `arm()` lúc
 * gửi form; lần vẽ lại đầu tiên có `aria-invalid` thì focus, kể cả khi lỗi do main trả về sau đó.
 */
export function useFocusInvalid(ref: RefObject<HTMLElement | null>): () => void {
  const armed = useRef(false)
  useEffect(() => {
    if (!armed.current) return
    const bad = ref.current?.querySelector<HTMLElement>('[aria-invalid="true"]:not(:disabled)')
    if (!bad) return
    armed.current = false
    bad.focus()
  })
  return () => {
    armed.current = true
  }
}
