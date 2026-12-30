// Dấu hiệu AI ở vùng trang web: viền quanh trang, dòng báo giữa phía trên, bảng nổi góc dưới phải.
// Trang web (WebContentsView) vẽ trên HTML nên các phần này là lớp riêng của cửa sổ, đặt trên trang và
// dưới lớp khóa. File này chỉ tính vị trí và xếp lớp; ai-overlay-setup.ts tạo view thật.
import type { AiOverlayPart, Rect } from '../shared/types'

/** Thứ tự từ dưới lên. */
export const AI_LAYERS = ['frame', 'top', 'bottom', 'left', 'right', 'pill', 'panel'] as const
export type AiLayerName = (typeof AI_LAYERS)[number]

export type AiOverlayMark = 'control' | 'view' | 'stopped'

export interface Size {
  width: number
  height: number
}

export interface AiOverlayInput {
  /** Vùng nội dung cửa sổ. */
  window: Size
  /** Vùng trang web đang hiện; null khi không có hoặc đang ẩn (hộp thoại, màn quản lý). */
  page: Rect | null
  /** Trạng thái AI của trang đang hiện; null nếu AI không dùng trang này. */
  mark: AiOverlayMark | null
  /** Hiện bảng nổi. */
  panel: boolean
  /** Màn có thanh đáy: đưa bảng lên trên thanh đó. */
  raised: boolean
  /** Trang bo góc: viền là một khung nằm dưới trang; không thì bốn thanh trên trang. */
  rounded: boolean
  pillSize: Size
  panelSize: Size
  /** Khoảng người dùng đã kéo bảng khỏi góc dưới phải. */
  panelOffset: { x: number; y: number }
}

export const BORDER_WIDTH = { control: 3, view: 2 } as const
/** Cao hơn thanh đáy của bảng quản lý (44 px). */
export const PANEL_RAISE = 48

/** Cỡ tạm trước khi trang của lớp tự đo xong (nền trong suốt nên không thấy). */
export const INITIAL_SIZE: Record<AiOverlayPart, Size> = {
  pill: { width: 420, height: 48 },
  panel: { width: 280, height: 200 },
}

export interface AiOverlayDeps {
  /** Đưa lớp lên trên cùng cửa sổ (tạo ở lần đầu). */
  add(layer: AiLayerName): void
  remove(layer: AiLayerName): void
  setBounds(layer: AiLayerName, rect: Rect): void
}

function roundRect(rect: Rect): Rect {
  return {
    x: Math.round(rect.x),
    y: Math.round(rect.y),
    width: Math.round(rect.width),
    height: Math.round(rect.height),
  }
}

function clampPosition(value: number, far: number): number {
  return Math.max(0, Math.min(value, Math.max(0, far)))
}

function sameRect(a: Rect, b: Rect): boolean {
  return a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
}

function panelBase(input: AiOverlayInput): { x: number; y: number } {
  const width = Math.round(input.panelSize.width)
  const height = Math.round(input.panelSize.height)
  return {
    x: input.window.width - width,
    y: input.window.height - height - (input.raised ? PANEL_RAISE : 0),
  }
}

export function layoutAiOverlay(input: AiOverlayInput): Partial<Record<AiLayerName, Rect>> {
  const out: Partial<Record<AiLayerName, Rect>> = {}
  const { page, mark } = input

  if (page) {
    if (mark === 'control' || mark === 'view') {
      const border = BORDER_WIDTH[mark]
      if (input.rounded) {
        out.frame = roundRect({
          x: page.x - border,
          y: page.y - border,
          width: page.width + 2 * border,
          height: page.height + 2 * border,
        })
      } else {
        out.top = roundRect({ x: page.x, y: page.y, width: page.width, height: border })
        out.bottom = roundRect({
          x: page.x,
          y: page.y + page.height - border,
          width: page.width,
          height: border,
        })
        out.left = roundRect({
          x: page.x,
          y: page.y + border,
          width: border,
          height: page.height - 2 * border,
        })
        out.right = roundRect({
          x: page.x + page.width - border,
          y: page.y + border,
          width: border,
          height: page.height - 2 * border,
        })
      }
    }
    if (mark !== null) {
      const width = Math.round(Math.min(input.pillSize.width, page.width))
      out.pill = roundRect({
        x: page.x + (page.width - width) / 2,
        y: page.y,
        width,
        height: input.pillSize.height,
      })
    }
  }

  if (input.panel) {
    const width = Math.round(input.panelSize.width)
    const height = Math.round(input.panelSize.height)
    const base = panelBase(input)
    out.panel = roundRect({
      x: clampPosition(base.x + input.panelOffset.x, input.window.width - width),
      y: clampPosition(base.y + input.panelOffset.y, input.window.height - height),
      width,
      height,
    })
  }

  return out
}

export class AiOverlay {
  private state: AiOverlayInput = {
    window: { width: 0, height: 0 },
    page: null,
    mark: null,
    panel: false,
    raised: false,
    rounded: false,
    pillSize: INITIAL_SIZE.pill,
    panelSize: INITIAL_SIZE.panel,
    panelOffset: { x: 0, y: 0 },
  }

  private readonly rects = new Map<AiLayerName, Rect>()

  constructor(private readonly deps: AiOverlayDeps) {}

  update(patch: Partial<Omit<AiOverlayInput, 'pillSize' | 'panelSize' | 'panelOffset'>>): void {
    const state = this.state
    this.state = {
      ...state,
      window: patch.window ?? state.window,
      page: patch.page !== undefined ? patch.page : state.page,
      mark: patch.mark !== undefined ? patch.mark : state.mark,
      panel: patch.panel ?? state.panel,
      raised: patch.raised ?? state.raised,
      rounded: patch.rounded ?? state.rounded,
    }
    this.apply()
  }

  setSize(part: AiOverlayPart, size: Size): void {
    this.state =
      part === 'pill' ? { ...this.state, pillSize: size } : { ...this.state, panelSize: size }
    this.apply()
  }

  movePanel(dx: number, dy: number): void {
    const offset = this.state.panelOffset
    this.state = { ...this.state, panelOffset: { x: offset.x + dx, y: offset.y + dy } }
    this.apply()
    const shown = this.rects.get('panel')
    if (shown) {
      const base = panelBase(this.state)
      this.state = {
        ...this.state,
        panelOffset: { x: shown.x - base.x, y: shown.y - base.y },
      }
    }
  }

  /** Có trang mới chèn lên trên: đưa các lớp đang hiện lên lại. */
  raise(): void {
    const shown = AI_LAYERS.filter((layer) => this.rects.has(layer))
    for (const layer of shown) this.deps.remove(layer)
    for (const layer of shown) this.deps.add(layer)
  }

  private apply(): void {
    const wanted = layoutAiOverlay(this.state)

    for (const layer of AI_LAYERS) {
      if (!wanted[layer] && this.rects.has(layer)) {
        this.deps.remove(layer)
        this.rects.delete(layer)
      }
    }

    // Lớp mới phải nằm dưới các lớp đang hiện đứng sau nó trong AI_LAYERS:
    // gỡ các lớp đó ra rồi thêm lại theo thứ tự sau khi đã thêm lớp mới.
    const firstNew = AI_LAYERS.findIndex((layer) => wanted[layer] && !this.rects.has(layer))
    if (firstNew >= 0) {
      for (const layer of AI_LAYERS.slice(firstNew + 1)) {
        if (!this.rects.has(layer)) continue
        this.deps.remove(layer)
        this.rects.delete(layer)
      }
    }

    for (const layer of AI_LAYERS) {
      const rect = wanted[layer]
      if (!rect) continue
      const prev = this.rects.get(layer)
      if (!prev) {
        this.deps.add(layer)
        this.deps.setBounds(layer, rect)
        this.rects.set(layer, rect)
      } else if (!sameRect(prev, rect)) {
        this.deps.setBounds(layer, rect)
        this.rects.set(layer, rect)
      }
    }
  }
}
