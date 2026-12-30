import { useEffect, useState } from 'react'
import type { FindResult } from '../../../shared/types'

/** Kết quả của thanh tìm (Ctrl+F). Thanh đóng lại (`open` về false) thì thôi tìm trong trang. */
export function useFindResult(open: boolean): FindResult | null {
  const [result, setResult] = useState<FindResult | null>(null)
  useEffect(() => window.api.onFindResult(setResult), [])
  useEffect(() => {
    if (!open) return
    return () => void window.api.stopFind(false).catch(() => undefined)
  }, [open])
  return result
}
