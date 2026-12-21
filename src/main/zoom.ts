// Phóng to/thu nhỏ trang web của tab, giống Chrome: Ctrl + lăn chuột, Ctrl + =/−, Ctrl + 0.
// Mức zoom nhớ theo tên miền (host), chung cho mọi tài khoản, lưu trong bảng settings.

/** Các mức zoom như Chrome. */
export const ZOOM_STEPS = [
  0.25, 0.33, 0.5, 0.67, 0.75, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3, 4, 5,
] as const

export type ZoomAction = 'in' | 'out' | 'reset'

export function isZoomAction(value: unknown): value is ZoomAction {
  return value === 'in' || value === 'out' || value === 'reset'
}

/** Mức kế tiếp theo hướng; mức lẻ (không nằm trong ZOOM_STEPS) nhảy tới mức gần nhất theo hướng đó. */
export function stepZoom(current: number, action: ZoomAction): number {
  if (action === 'reset') return 1
  const eps = 0.001
  if (action === 'in') {
    return ZOOM_STEPS.find((s) => s > current + eps) ?? ZOOM_STEPS[ZOOM_STEPS.length - 1]!
  }
  for (let i = ZOOM_STEPS.length - 1; i >= 0; i--) {
    if (ZOOM_STEPS[i]! < current - eps) return ZOOM_STEPS[i]!
  }
  return ZOOM_STEPS[0]
}

/** Khóa nhớ zoom: host của địa chỉ http(s), chữ thường; địa chỉ khác thì null. */
export function zoomKey(url: string): string | null {
  try {
    const parsed = new URL(url)
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null
    return parsed.hostname.toLowerCase() || null
  } catch {
    return null
  }
}

export interface ZoomKeyInput {
  type: string
  key: string
  control: boolean
  meta: boolean
  alt: boolean
}

/** Ctrl (Cmd) + = / + phóng to, Ctrl + - thu nhỏ, Ctrl + 0 về 100% (cả bàn phím số). Không kèm Alt. */
export function zoomShortcut(input: ZoomKeyInput): ZoomAction | null {
  if (input.type !== 'keyDown' || !(input.control || input.meta) || input.alt) return null
  if (input.key === '=' || input.key === '+') return 'in'
  if (input.key === '-' || input.key === '_') return 'out'
  if (input.key === '0') return 'reset'
  return null
}

/** Nơi lưu chuỗi JSON (bảng settings), để test được. */
export interface ZoomBackend {
  read(): string | null
  write(value: string | null): void
}

const MIN = ZOOM_STEPS[0]
const MAX = ZOOM_STEPS[ZOOM_STEPS.length - 1]!

/** Mức zoom theo host; 100% thì không lưu. */
export class ZoomStore {
  private readonly levels = new Map<string, number>()

  constructor(private readonly backend: ZoomBackend) {
    let parsed: unknown
    try {
      parsed = JSON.parse(backend.read() ?? 'null')
    } catch {
      parsed = null
    }
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      for (const [host, value] of Object.entries(parsed as Record<string, unknown>)) {
        if (typeof value === 'number' && value >= MIN && value <= MAX && value !== 1) {
          this.levels.set(host, value)
        }
      }
    }
  }

  /** Mức zoom của địa chỉ; chưa đặt hoặc không phải http(s) thì 1. */
  get(url: string): number {
    const key = zoomKey(url)
    return key === null ? 1 : (this.levels.get(key) ?? 1)
  }

  set(url: string, factor: number): void {
    const key = zoomKey(url)
    if (key === null) return
    if (Math.abs(factor - 1) < 0.001) this.levels.delete(key)
    else this.levels.set(key, Math.min(MAX, Math.max(MIN, factor)))
    this.backend.write(this.levels.size ? JSON.stringify(Object.fromEntries(this.levels)) : null)
  }
}
