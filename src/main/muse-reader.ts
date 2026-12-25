// Đọc hạn mức và danh sách video của tài khoản Muse ở một trang ẩn, dùng phiên đăng nhập và proxy của
// chính tài khoản. CHỈ CLAUDE sửa file này.
//
// Chỉ xem: chỉ bấm vào nút tên "Settings" và mục "Settings" trong menu của nó, nút mở và đóng khung
// Activity, mở Library và mở xem video đầu tiên. Không
// nhận ra trang thì trả 'unreadable', không đoán. Không trả tên đăng nhập, cookie hay nội dung khác.
import type { DebuggerLike } from './debugger-lease'
import { isMuseUrl, MUSE_HOME } from '../shared/muse'
import {
  PAGE_WORLD,
  PageControl,
  withTimeout,
  type PageElement,
  type PageTarget,
} from './page-control'
import {
  parseActivity,
  TASK_SETTLE_MS,
  type ActivityItem,
  type MuseTask,
  type UsageBar,
} from './muse-parse'
import type { MuseReading } from './muse-watcher'

export const MUSE_LIBRARY = `${MUSE_HOME}library/media?view=video`
/** Cả lần đọc; quá thì đóng trang ẩn và ghi "Không đọc được". */
export const READ_TIMEOUT_MS = 90_000
const APPEAR_MS = 20_000
const MENU_MS = 5_000
const PANEL_MS = 8_000
const PEEK_MS = 5_000
const POLL_MS = 500

export interface MusePageTarget extends PageTarget {
  debugger: DebuggerLike
  loadURL(url: string): Promise<void>
}

export interface MuseReaderDeps {
  /** Tạo trang ẩn trong phiên của tài khoản, đã áp proxy; ném lỗi nếu chưa áp được proxy. */
  open(accountId: number): Promise<{ page: MusePageTarget; close(): void }>
  sleep?: (ms: number) => Promise<void>
  now?: () => number
}

/** Các thanh hạn mức: tên, chữ quanh thanh (khối to nhất chỉ chứa thanh đó), phần trăm khai báo. */
export const BARS_SCRIPT = `(() => {
  const SEL = '[role=progressbar],progress';
  const clean = (s) => String(s || '').replace(/\\s+/g, ' ').trim().slice(0, 400);
  return [...document.querySelectorAll(SEL)].slice(0, 20).map((bar) => {
    let box = bar;
    while (box.parentElement && box.parentElement !== document.body &&
      box.parentElement.querySelectorAll(SEL).length === 1) box = box.parentElement;
    const labelled = String(bar.getAttribute('aria-labelledby') || '').split(/\\s+/)
      .map((id) => (id && document.getElementById(id) ? document.getElementById(id).textContent : '')).join(' ');
    const now = parseFloat(bar.getAttribute('aria-valuenow') || bar.getAttribute('value') || '');
    const max = parseFloat(bar.getAttribute('aria-valuemax') || bar.getAttribute('max') || '100');
    return {
      name: clean(bar.getAttribute('aria-label') || labelled),
      text: clean(box.innerText) + ' ' + clean(bar.getAttribute('aria-valuetext')),
      percent: Number.isFinite(now) && max > 0 ? (now / max) * 100 : null,
    };
  });
})()`

/** Ô video trong lưới Library: có ảnh rồi mới là video thật, ô xám là đang tải. */
export const TILE_SELECTOR = 'button[data-testid*="media"]:has(img)'

/**
 * Tên file các video, mới nhất trước, ở dải xem của Library (nút "View <tên>.mp4"). Lưới không có tên
 * hay ngày tạo; dải chỉ hiện sau khi mở một video. `empty`: trang nói rõ chưa có video nào.
 */
export const VIDEOS_SCRIPT = `(() => {
  const names = [...document.querySelectorAll('button[aria-label^="View "]')]
    .map((el) => /^View (.+\\.(?:mp4|webm|mov|m4v))$/i.exec(el.getAttribute('aria-label')))
    .filter(Boolean).map((m) => m[1]);
  const root = document.querySelector('main') || document.body;
  const empty = names.length === 0 && /\\b(no (videos|media|results|items)|nothing here|library is empty)\\b/i.test(root.innerText);
  return { videos: names.slice(0, 200), empty };
})()`

/**
 * Khung bên phải của trang chủ (tab Activity) và video trong khung chat. Mỗi việc là một nút có dòng cuối
 * là giờ, đứng dưới nút ngày. `panel`: khung đang mở. Khung đóng thì `opener` là số ref của nút tròn hình
 * nhân vật ở giữa phía trên khung chat: tên nút là tên nhân vật người dùng đặt, nên tìm theo chỗ đứng.
 */
export const ACTIVITY_SCRIPT = `(() => {
  const DAY = /^(today|yesterday|[a-z]{3,9} \\d{1,2}(,? \\d{4})?)$/i;
  const TIME = /^\\d{1,2}:\\d{2}(\\s*[ap]m)?$/i;
  const buttons = [...document.querySelectorAll('button,[role=button],[role=tab]')];
  const nameOf = (el) => String(el.getAttribute('aria-label') || el.innerText || '').trim();
  const named = (re) => buttons.find((el) => re.test(nameOf(el)));
  const panel = !!named(/^activity$/i) && !!named(/^close panel$/i);
  const items = [];
  let day = '';
  for (const el of panel ? buttons : []) {
    const lines = String(el.innerText || '').split('\\n').map((s) => s.trim()).filter(Boolean);
    if (lines.length === 1 && DAY.test(lines[0])) day = lines[0];
    else if (day && lines.length > 1 && TIME.test(lines[lines.length - 1]))
      items.push({ day, time: lines[lines.length - 1], title: lines[0].slice(0, 200),
        summary: lines.slice(1, -1).join(' ').slice(0, 400) });
  }
  const videos = buttons.map((el) => /^Open (?:animated )?video (.+)$/i.exec(el.getAttribute('aria-label') || ''))
    .filter(Boolean).map((m) => m[1].slice(0, 200));
  let opener = null;
  const settings = named(/^settings\\b/i);
  if (!panel && settings) {
    const s = settings.getBoundingClientRect();
    const middle = (s.left + s.right + innerWidth) / 2;
    const found = buttons.find((el) => {
      const r = el.getBoundingClientRect();
      const x = (r.left + r.right) / 2, y = (r.top + r.bottom) / 2;
      return r.width > 24 && r.width < 120 && r.top >= 0 && y < 90 && Math.abs(x - middle) < 12 &&
        el.contains(document.elementFromPoint(x, y));
    });
    const at = found ? (window.__tabbyRefs || []).indexOf(found) : -1;
    if (at >= 0) opener = at;
  }
  return { panel, items: items.slice(0, 200), videos: videos.slice(-100), opener };
})()`

const SETTINGS = /^settings\b/i
const SIGN_IN = /^(log ?in|sign ?in|sign ?up|continue with|create account)\b/i
const SIGN_IN_PATH = /\/(login|signin|sign-in|log-in|auth|oauth)(\/|$)/i

export function isSignInUrl(url: string): boolean {
  if (!isMuseUrl(url)) return true
  return SIGN_IN_PATH.test(new URL(url).pathname)
}

export class MuseReader {
  private readonly sleep: (ms: number) => Promise<void>
  private readonly now: () => number

  constructor(private readonly deps: MuseReaderDeps) {
    this.sleep = deps.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)))
    this.now = deps.now ?? (() => Date.now())
  }

  async read(accountId: number): Promise<MuseReading> {
    let opened: Awaited<ReturnType<MuseReaderDeps['open']>>
    try {
      opened = await this.deps.open(accountId)
    } catch {
      return { error: 'offline' }
    }
    try {
      return await withTimeout(this.readPage(accountId, opened.page), READ_TIMEOUT_MS, 'timeout')
    } catch {
      return { error: 'unreadable' }
    } finally {
      opened.close()
    }
  }

  private async readPage(accountId: number, page: MusePageTarget): Promise<MuseReading> {
    if (!(await load(page, MUSE_HOME))) return { error: 'offline' }
    const control = new PageControl({
      target: () => page,
      uploadRoot: () => {
        throw new Error('not allowed')
      },
      fs: {
        realpath: () => Promise.reject(new Error('not allowed')),
        stat: () => Promise.reject(new Error('not allowed')),
      },
      sleep: this.sleep,
      now: this.now,
    })
    const elements = async (): Promise<PageElement[]> =>
      (await control.snapshot(accountId)).elements

    const start = await this.poll(APPEAR_MS, async () => {
      const list = await elements()
      const button = list.find((e) => SETTINGS.test(e.name))
      if (button) return button
      if (isSignInUrl(page.getURL()) || list.some((e) => SIGN_IN.test(e.name))) return 'signedOut'
      return null
    })
    if (start === 'signedOut') return { error: 'signedOut' }
    if (start === null) return { error: 'unreadable' }

    const activity = await this.readActivity(accountId, page, control)

    // Khung bên phải mở ra hoặc đóng lại thì số ref cũ không còn đúng: tìm lại nút.
    const settings = (await elements()).find((e) => SETTINGS.test(e.name)) ?? start
    await control.click(accountId, settings.ref)
    // Bấm "Settings" ra menu có mục "Settings Ctrl+,", hoặc ra thẳng hộp Settings.
    const next = await this.poll(MENU_MS, async () => {
      const bars = await readBars(page)
      if (bars.some(isWeekly)) return bars
      const items = (await elements()).filter((e) => SETTINGS.test(e.name))
      return items.find((e) => e.role === 'menuitem' || e.name !== start.name) ?? null
    })
    let bars: UsageBar[] | null = null
    if (Array.isArray(next)) bars = next
    else if (next !== null) {
      await control.click(accountId, next.ref)
      bars = await this.poll(APPEAR_MS, async () => {
        const list = await readBars(page)
        return list.some(isWeekly) ? list : null
      })
    }
    if (!bars) return { error: 'unreadable' }
    return { bars, videos: await this.readVideos(accountId, page, control), ...activity }
  }

  /** Đọc Activity ở trang chủ; khung đang đóng thì mở ra, đọc xong đóng lại như cũ. */
  private async readActivity(
    accountId: number,
    page: MusePageTarget,
    control: PageControl,
  ): Promise<{ tasks: MuseTask[] | null; pending: boolean }> {
    const none = { tasks: null, pending: false }
    try {
      let last = ''
      const panel = await this.poll(PANEL_MS, async () => {
        // Đánh số lại các nút: `opener` là số trong lần liệt kê gần nhất.
        await control.snapshot(accountId)
        const now = await readActivityPanel(page)
        if (now.panel) return 'open'
        // Nút phải đứng yên qua một nhịp: trang còn đang dựng thì chưa bấm.
        const seen = String(now.opener)
        const settled = now.opener !== null && seen === last
        last = seen
        return settled ? now.opener : null
      })
      if (panel === null) return none
      if (panel !== 'open') await control.click(accountId, panel)
      let items: ActivityItem[] = []
      let shown = false
      last = ''
      await this.poll(PANEL_MS, async () => {
        const now = await readActivityPanel(page)
        if (!now.panel) return null
        shown = true
        items = now.items
        // Chờ danh sách đứng yên một nhịp. Trống thì chờ hết giờ: danh sách có thể chưa tải xong.
        const seen = JSON.stringify(now.items)
        const settled = now.items.length > 0 && seen === last
        last = seen
        return settled ? true : null
      })
      if (panel !== 'open' && shown) {
        const list = (await control.snapshot(accountId)).elements
        const close = list.find((e) => /^close panel$/i.test(e.name))
        if (close) await control.click(accountId, close.ref)
      }
      if (!shown) return none
      const at = this.now()
      const tasks = parseActivity(items, new Date(at))
      const all = parseActivity(items, new Date(at + 2 * TASK_SETTLE_MS))
      return { tasks, pending: all.length > tasks.length }
    } catch {
      return none
    }
  }

  /** null = không đọc được Library (số video giữ nguyên, hạn mức vẫn lưu). */
  private async readVideos(
    accountId: number,
    page: MusePageTarget,
    control: PageControl,
  ): Promise<string[] | null> {
    if (!(await load(page, MUSE_LIBRARY))) return null
    let wasEmpty = false
    const tile = await this.poll(APPEAR_MS, async () => {
      const found = (await control.find(accountId, { selector: TILE_SELECTOR }, 1)).elements[0]
      if (found) return found
      const { empty } = await readNames(page)
      const settled = empty && wasEmpty
      wasEmpty = empty
      return settled ? 'empty' : null
    })
    if (tile === null) return null
    if (tile === 'empty') return []
    // Mở xem video đầu tiên thì dải tên file mới hiện; không bấm gì khác.
    await control.click(accountId, tile.ref)
    let last = ''
    return this.poll(APPEAR_MS, async () => {
      const { videos } = await readNames(page)
      // Chờ danh sách đứng yên một nhịp: trang còn đang chèn mục mới thì chưa tính.
      const seen = videos.join('\n')
      const settled = videos.length > 0 && seen === last
      last = seen
      return settled ? videos : null
    })
  }

  private async poll<T>(timeoutMs: number, probe: () => Promise<T | null>): Promise<T | null> {
    const start = this.now()
    for (;;) {
      // Trang vừa chuyển địa chỉ thì script có thể lỗi: thử lại ở nhịp sau.
      const found = await probe().catch(() => null)
      if (found !== null) return found
      if (this.now() - start >= timeoutMs) return null
      await this.sleep(POLL_MS)
    }
  }
}

const isWeekly = (bar: UsageBar): boolean => /weekly/i.test(bar.text)

/** false = không tới được trang (mất mạng, proxy hỏng). Trang tự chuyển hướng (ERR_ABORTED) thì không sao. */
async function load(page: MusePageTarget, url: string): Promise<boolean> {
  try {
    await page.loadURL(url)
    return true
  } catch (err) {
    return (err as { code?: unknown }).code === 'ERR_ABORTED'
  }
}

function run(page: MusePageTarget, code: string): Promise<unknown> {
  return page.executeJavaScriptInIsolatedWorld(PAGE_WORLD, [{ code }])
}

async function readBars(page: MusePageTarget): Promise<UsageBar[]> {
  const r = await run(page, BARS_SCRIPT)
  return Array.isArray(r) ? (r as UsageBar[]) : []
}

async function readNames(page: MusePageTarget): Promise<{ videos: string[]; empty: boolean }> {
  const r = (await run(page, VIDEOS_SCRIPT)) as { videos?: unknown; empty?: unknown } | null
  return {
    videos: Array.isArray(r?.videos) ? r.videos.map(String) : [],
    empty: r?.empty === true,
  }
}

interface ActivityPanel {
  panel: boolean
  items: ActivityItem[]
  videos: string[]
  opener: number | null
}

async function readActivityPanel(page: Pick<MusePageTarget, 'executeJavaScriptInIsolatedWorld'>) {
  const r = (await page.executeJavaScriptInIsolatedWorld(PAGE_WORLD, [
    { code: ACTIVITY_SCRIPT },
  ])) as Partial<ActivityPanel> | null
  const out: ActivityPanel = {
    panel: r?.panel === true,
    items: Array.isArray(r?.items) ? r.items : [],
    videos: Array.isArray(r?.videos) ? r.videos.map(String) : [],
    opener: typeof r?.opener === 'number' ? r.opener : null,
  }
  return out
}

/**
 * Ngó các trang Muse người dùng đang mở để biết có việc hay video mới: chỉ đọc chữ, không bấm, không mở
 * trang. null = không trang nào cho biết gì (trang trống, đang ở Library…).
 */
export async function peekMuse(
  pages: readonly Pick<MusePageTarget, 'executeJavaScriptInIsolatedWorld'>[],
  now: Date = new Date(),
): Promise<string[] | null> {
  const lists = await Promise.all(
    pages.map(async (page) => {
      try {
        const { items, videos } = await withTimeout(readActivityPanel(page), PEEK_MS, 'timeout')
        return [
          ...parseActivity(items, now).map((task) => `task ${task.key}`),
          ...videos.map((name) => `video ${name}`),
        ]
      } catch {
        return []
      }
    }),
  )
  const keys = lists.flat()
  return keys.length > 0 ? keys : null
}
