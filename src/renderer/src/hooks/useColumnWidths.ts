import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import { clampColumnWidth } from '../accounts-view-state'

/** Kéo mép cột của một bảng. Dùng chung cho mọi bảng kéo được cột. */
export interface ColumnSizing<K extends string> {
  /** Cho cả `th` và `td`; undefined = độ rộng tự động. */
  style: (key: K) => CSSProperties | undefined
  startResize: (key: K) => (event: PointerEvent<HTMLElement>) => void
  reset: (key: K) => void
}

/** `onResize` nhận độ rộng khi thả chuột (px, đã giới hạn), hoặc null khi về mặc định. */
export function useColumnDrag<K extends string>(
  widths: Partial<Record<K, number>>,
  onResize: ((key: K, width: number | null) => void) | undefined,
): ColumnSizing<K> {
  /** Độ rộng đang kéo (chưa lưu). */
  const [dragging, setDragging] = useState<{ key: K; width: number } | null>(null)
  /** Gỡ listener của lần kéo đang dở. */
  const stop = useRef<(() => void) | null>(null)
  useEffect(() => () => stop.current?.(), [])

  const widthOf = (key: K): number | undefined =>
    dragging?.key === key ? dragging.width : widths[key]

  const style = (key: K): CSSProperties | undefined => {
    const w = widthOf(key)
    return w === undefined ? undefined : { width: w, minWidth: w, maxWidth: w }
  }

  const startResize = (key: K) => (event: PointerEvent<HTMLElement>) => {
    event.preventDefault()
    event.stopPropagation()
    stop.current?.()
    const th = event.currentTarget.closest('th')
    const startWidth = widthOf(key) ?? th?.getBoundingClientRect().width ?? 0
    const startX = event.clientX
    // Giữ con trỏ ở tay nắm: thả chuột ở chỗ khác trong ô tiêu đề không bị tính là bấm sắp xếp.
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // con trỏ đã nhả, hoặc môi trường test không có hàm này: vẫn kéo được
    }
    const widthAt = (e: globalThis.PointerEvent): number =>
      clampColumnWidth(startWidth + e.clientX - startX)
    const move = (e: globalThis.PointerEvent): void => setDragging({ key, width: widthAt(e) })
    const end = (): void => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      stop.current = null
    }
    const up = (e: globalThis.PointerEvent): void => {
      end()
      setDragging(null)
      onResize?.(key, widthAt(e))
    }
    // Hệ thống hủy con trỏ: bỏ, không lưu.
    const cancel = (): void => {
      end()
      setDragging(null)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    stop.current = end
  }

  return { style, startResize, reset: (key) => onResize?.(key, null) }
}

function loadWidths<K extends string>(
  storageKey: string,
  keys: readonly K[],
): Partial<Record<K, number>> {
  const out: Partial<Record<K, number>> = {}
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(storageKey) ?? 'null')
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return out
    const saved = value as Record<string, unknown>
    for (const key of keys) {
      const px = saved[key]
      if (typeof px === 'number' && Number.isFinite(px)) out[key] = clampColumnWidth(px)
    }
  } catch {
    // dữ liệu hỏng hoặc bị chặn: dùng độ rộng tự động
  }
  return out
}

/** Như `useColumnDrag`, nhớ độ rộng ở `localStorage[storageKey]`. Dữ liệu lưu hỏng thì bỏ qua. */
export function useColumnWidths<K extends string>(
  storageKey: string,
  keys: readonly K[],
): ColumnSizing<K> {
  const [initial] = useState(() => loadWidths(storageKey, keys))
  const [widths, setWidths] = useState(initial)
  useEffect(() => {
    // Chưa đổi gì thì không ghi.
    if (widths === initial) return
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(widths))
    } catch {
      // bộ nhớ đầy hoặc bị chặn: bỏ qua
    }
  }, [storageKey, widths, initial])
  return useColumnDrag<K>(widths, (key, width) =>
    setWidths((prev) => {
      const next = { ...prev }
      if (width === null) delete next[key]
      else next[key] = width
      return next
    }),
  )
}
