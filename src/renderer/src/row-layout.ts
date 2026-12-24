// Vị trí các hàng cao thấp khác nhau trong bảng chỉ vẽ phần đang thấy. Hàm thuần.

export interface RowLayout {
  /** Mép trên của từng hàng (px), thêm một phần tử cuối bằng tổng chiều cao. */
  tops: number[]
  total: number
}

export function rowLayout(heights: readonly number[]): RowLayout {
  const tops = [0]
  let total = 0
  for (const height of heights) {
    total += height
    tops.push(total)
  }
  return { tops, total }
}

/** Hàng đầu tiên có đáy dưới `y` (đáy đúng bằng `y` thì không tính). */
function firstRowBelow(tops: readonly number[], count: number, y: number): number {
  let lo = 0
  let hi = count
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if ((tops[mid + 1] ?? Infinity) > y) hi = mid
    else lo = mid + 1
  }
  return lo
}

/** Hàng đầu tiên có đỉnh chạm tới `y` (đỉnh đúng bằng `y` thì không tính). */
function firstRowAt(tops: readonly number[], count: number, y: number): number {
  let lo = 0
  let hi = count
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if ((tops[mid] ?? Infinity) >= y) hi = mid
    else lo = mid + 1
  }
  return lo
}

export function visibleRows(
  layout: RowLayout,
  scrollTop: number,
  height: number,
  overscan: number,
): { start: number; end: number } {
  const { tops } = layout
  const count = tops.length - 1
  if (count === 0) return { start: 0, end: 0 }

  const start = firstRowBelow(tops, count, scrollTop)
  // Cuộn quá cuối: giữ hàng cuối, không cộng thêm overscan.
  if (start >= count) return { start: count - 1, end: count }

  const end = firstRowAt(tops, count, scrollTop + height)
  return {
    start: Math.max(0, start - overscan),
    end: Math.min(count, end + overscan),
  }
}
