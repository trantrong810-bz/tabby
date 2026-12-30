import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Trả hàm đưa con trỏ bàn phím về trang web (vd vừa lưu xong, nút Lưu mất). Trang còn bị hộp thoại che
 * (`hidden`) thì chờ trang hiện lại: trang bị ẩn sẽ mất con trỏ. Gọi sau hiệu ứng của `TabArea`, nên main
 * nhận vùng trang trước.
 */
export function usePageFocus(hidden: boolean): () => void {
  const [wanted, setWanted] = useState(0)
  const done = useRef(0)
  useEffect(() => {
    if (hidden || done.current === wanted) return
    done.current = wanted
    void window.api.focusPage().catch(() => undefined)
  }, [hidden, wanted])
  return useCallback(() => setWanted((n) => n + 1), [])
}
