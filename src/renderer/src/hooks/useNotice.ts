import { useCallback, useEffect, useRef, useState } from 'react'

export interface Notice {
  kind: 'success' | 'error'
  text: string
}

/** Tin báo tự mất sau `ms`; tin mới thay tin cũ và đếm lại từ đầu. Hiện bằng `FloatingNotice`. */
export function useNotice(ms: number): {
  notice: Notice | null
  showNotice: (kind: Notice['kind'], text: string) => void
} {
  const [notice, setNotice] = useState<Notice | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current)
    },
    [],
  )
  const showNotice = useCallback(
    (kind: Notice['kind'], text: string): void => {
      setNotice({ kind, text })
      if (timer.current) clearTimeout(timer.current)
      timer.current = setTimeout(() => setNotice(null), ms)
    },
    [ms],
  )
  return { notice, showNotice }
}
