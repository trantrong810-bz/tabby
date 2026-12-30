// Dấu hiệu AI (docs/plans/dau-hieu-ai.md): viền là các View màu, dòng báo và bảng nổi là hai trang giao
// diện nhỏ nền trong suốt. Nằm trên trang web, dưới lớp khóa; chỉ tạo khi AI dùng tab lần đầu.
import { View, WebContentsView, type BrowserWindow } from 'electron'
import { AI_COLOR } from '../shared/ai-colors'
import { IPC_EVENTS } from '../shared/ipc-contract'
import { PAGE_RADIUS } from '../shared/theme'
import type { AiActivitySnapshot, AiOverlayPart, Rect } from '../shared/types'
import { AiOverlay, BORDER_WIDTH, type AiLayerName } from './ai-overlay'
import type { AiController } from './ipc/types'
import { AiActivity } from './mcp/activity'
import type { TabManager } from './tabs'

/** AI nghỉ chừng này thì đóng hai trang nổi (khoảng 200 MB RAM), lần sau tạo lại. */
const IDLE_MS = 60_000

export interface AiOverlaySetupDeps {
  win: BrowserWindow
  area(): Rect
  createPage(part: AiOverlayPart): WebContentsView
  /** Đưa lớp khóa lên lại trên cùng. */
  raiseLock(): void
  tabs(): Pick<TabManager, 'activeBrowserId' | 'activePageOf' | 'visiblePage' | 'inFullScreen'>
  /** Tên cho người dùng ('' = trình duyệt "Trống"); null nếu không còn. */
  nameOf(browserId: number): string | null
  quitting(): boolean
}

export interface AiOverlaySetup {
  activity: AiActivity
  controller: AiController
  /** Hai trang nổi đang có. */
  pages(): WebContentsView[]
  /** Có trang web mới chèn lên trên: đưa các lớp lên lại. */
  raise(): void
  /** Tính lại dấu hiệu: gọi khi đổi tab, đổi cỡ cửa sổ. */
  refresh(): void
}

export function setupAiOverlay(deps: AiOverlaySetupDeps): AiOverlaySetup {
  const { win } = deps
  const views = new Map<AiLayerName, View>()
  let snapshot: AiActivitySnapshot = { tabs: [], shownId: null }
  let idle: NodeJS.Timeout | null = null

  const pages = (): WebContentsView[] =>
    [...views.values()].filter((view) => view instanceof WebContentsView)
  const viewOf = (layer: AiLayerName): View => {
    const known = views.get(layer)
    if (known) return known
    let view: View
    if (layer === 'pill' || layer === 'panel') view = deps.createPage(layer)
    else {
      view = new View()
      // View trơn không có lớp vẽ riêng nên bị trang web phủ mất; bật làm mờ nền thì Electron tạo lớp
      // riêng cho nó (nền đục nên không thấy mờ). scripts/e2e/dau-hieu-ai.mjs kiểm màu viền thật.
      view.setBackgroundBlur(1)
      view.setBackgroundColor(AI_COLOR)
      if (layer === 'frame') view.setBorderRadius(PAGE_RADIUS + BORDER_WIDTH.control)
    }
    views.set(layer, view)
    return view
  }
  const overlay = new AiOverlay({
    add: (layer) => {
      // Khung viền nằm dưới mọi trang web, chỉ thò ra quanh mép trang đang hiện.
      if (layer === 'frame') win.contentView.addChildView(viewOf(layer), 0)
      else win.contentView.addChildView(viewOf(layer))
      deps.raiseLock()
    },
    remove: (layer) => win.contentView.removeChildView(viewOf(layer)),
    setBounds: (layer, rect) => viewOf(layer).setBounds(rect),
  })
  const activity = new AiActivity({
    nameOf: (id) => deps.nameOf(id),
    pageOf: (id) => deps.tabs().activePageOf(id),
    onChanged: () => refresh(),
  })
  const closePages = (): void => {
    for (const part of ['pill', 'panel'] as const) {
      const view = views.get(part)
      views.delete(part)
      if (view instanceof WebContentsView && !view.webContents.isDestroyed())
        view.webContents.close()
    }
  }
  const refresh = (): void => {
    if (deps.quitting() || win.isDestroyed()) return
    const tabs = deps.tabs()
    const list = activity.list()
    const active = tabs.activeBrowserId
    const shown =
      list.find(
        (t) => t.browserId === active && (t.stopped || t.pageId === tabs.activePageOf(t.browserId)),
      ) ?? null
    const next = { tabs: list, shownId: shown?.browserId ?? null }
    if (JSON.stringify(next) !== JSON.stringify(snapshot)) {
      snapshot = next
      for (const wc of [win.webContents, ...pages().map((view) => view.webContents)])
        if (!wc.isDestroyed()) wc.send(IPC_EVENTS.aiChanged, next)
    }
    if (list.length > 0 && idle) {
      clearTimeout(idle)
      idle = null
    } else if (list.length === 0 && !idle && pages().length > 0)
      idle = setTimeout(() => {
        idle = null
        if (!deps.quitting() && !win.isDestroyed()) closePages()
      }, IDLE_MS)
    overlay.update({
      window: deps.area(),
      page: tabs.visiblePage()?.area ?? null,
      mark: shown ? (shown.stopped ? 'stopped' : shown.kind) : null,
      // Video toàn màn hình của tab khác: không che.
      panel: list.length > 0 && !tabs.inFullScreen,
      rounded: !tabs.inFullScreen,
    })
  }
  return {
    activity,
    pages,
    refresh,
    raise: () => overlay.raise(),
    controller: {
      state: () => snapshot,
      stop: (ids) => activity.stop(ids),
      resume: (ids) => activity.resume(ids),
      goTo: (id) => {
        if (!win.isDestroyed()) win.webContents.send(IPC_EVENTS.aiGoTo, id)
      },
      setSize: (part, size) => overlay.setSize(part, size),
      movePanel: (dx, dy) => overlay.movePanel(dx, dy),
      raisePanel: (raised) => overlay.update({ raised }),
    },
  }
}
