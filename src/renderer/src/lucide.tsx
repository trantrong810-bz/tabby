// Thư viện icon Lucide cho icon loại tài khoản (ui-dot-3). Nạp lười (dynamic import) để app mở nhanh.
// Icon được vẽ lại bằng React từ dữ liệu hình (path, circle…), không chèn SVG/HTML thô.
import { useEffect, useState } from 'react'

/** Dữ liệu một icon Lucide: danh sách [thẻ, thuộc tính]. */
export type LucideNode = [tag: string, attrs: Record<string, string>][]
export type LucideMap = ReadonlyMap<string, LucideNode>

const ALLOWED_TAGS = new Set(['path', 'circle', 'rect', 'line', 'polyline', 'polygon', 'ellipse'])
const ALLOWED_ATTRS = new Set([
  'd',
  'cx',
  'cy',
  'r',
  'rx',
  'ry',
  'x',
  'y',
  'x1',
  'y1',
  'x2',
  'y2',
  'width',
  'height',
  'points',
])

/** `ShoppingCart` → `shopping-cart`, `Clock3` → `clock-3`, `ALargeSmall` → `a-large-small`. */
export function toKebab(name: string): string {
  return name
    .replace(/([a-z0-9])([A-Z])/g, '$1-$2')
    .replace(/([A-Z])([A-Z][a-z])/g, '$1-$2')
    .replace(/([a-zA-Z])(\d)/g, '$1-$2')
    .toLowerCase()
}

let loading: Promise<LucideMap> | null = null

/** Nạp thư viện một lần (tên kebab → hình). */
export function loadLucide(): Promise<LucideMap> {
  loading ??= import('lucide').then(
    (mod) =>
      new Map(
        Object.entries(mod.icons as Record<string, LucideNode>).map(([name, node]) => [
          toKebab(name),
          node,
        ]),
      ),
  )
  return loading
}

/** Thư viện Lucide khi đã nạp xong, null trong lúc nạp. */
export function useLucide(): LucideMap | null {
  const [map, setMap] = useState<LucideMap | null>(null)
  useEffect(() => {
    let alive = true
    void loadLucide().then((m) => {
      if (alive) setMap(m)
    })
    return () => {
      alive = false
    }
  }, [])
  return map
}

/**
 * Tìm icon theo tên (tiếng Anh, vd "mail", "shop cart"): mọi từ phải có trong tên.
 * Trùng hẳn trước, rồi bắt đầu bằng từ đầu, rồi còn lại theo ABC. Tối đa `limit` tên.
 */
export function searchLucide(map: LucideMap, query: string, limit = 60): string[] {
  const words = query
    .toLowerCase()
    .trim()
    .split(/[\s-]+/)
    .filter(Boolean)
  if (words.length === 0) return []
  const joined = words.join('-')
  const hits = [...map.keys()].filter((name) => words.every((w) => name.includes(w)))
  const rank = (name: string) => (name === joined ? 0 : name.startsWith(words[0]!) ? 1 : 2)
  hits.sort((a, b) => rank(a) - rank(b) || a.localeCompare(b))
  return hits.slice(0, limit)
}

/** Vẽ một icon Lucide (nét 2, màu chữ hiện tại), ẩn với trình đọc màn hình. */
export function LucideSvg({ node, size = 16 }: { node: LucideNode; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {node.map(([tag, attrs], i) => {
        if (!ALLOWED_TAGS.has(tag)) return null
        const props: Record<string, string> = {}
        for (const [k, v] of Object.entries(attrs)) {
          if (ALLOWED_ATTRS.has(k) && typeof v === 'string') props[k] = v
        }
        const Tag = tag as 'path'
        return <Tag key={i} {...props} />
      })}
    </svg>
  )
}
