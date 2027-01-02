// Ảnh gộp icon các trang video, tạo bằng scripts/site-icons.mjs. Chỉ nạp khi có chỗ cần hiện.

export interface SiteSprite {
  url: string
  columns: number
  /** Mã trang → ô thứ mấy, trái sang phải, trên xuống dưới. */
  index: ReadonlyMap<string, number>
}

let sprite: SiteSprite | null = null
let asked = false
const listeners = new Set<() => void>()

async function load(): Promise<void> {
  const [{ default: data }, { default: url }] = await Promise.all([
    import('./assets/site-icons.json'),
    import('./assets/site-icons.webp'),
  ])
  sprite = { url, columns: data.columns, index: new Map(data.ids.map((id, i) => [id, i])) }
  for (const listener of listeners) listener()
}

/** Cho `useSyncExternalStore`; null khi chưa nạp xong (lúc đó hiện ô chữ cái). */
export const siteSprite = {
  get: (): SiteSprite | null => sprite,
  subscribe: (listener: () => void): (() => void) => {
    listeners.add(listener)
    if (!asked) {
      asked = true
      load().catch(() => undefined)
    }
    return () => listeners.delete(listener)
  },
}
