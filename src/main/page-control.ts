// Cho AI thao tác trên trang của một tab (bấm, gõ, phím, cuộn, chờ, tải file lên) qua MCP.
// CHỈ CLAUDE sửa file này.
//
// Giống extension Claude in Chrome: gắn debugger (Chrome DevTools Protocol) vào ĐÚNG một tab lúc có
// lệnh rồi gỡ ra, không mở cổng debug cho chương trình khác. Đọc trang bằng script trong world
// riêng (trang không thấy, không sửa được kết quả; trang không bị thêm thuộc tính nào); bấm và gõ
// bằng sự kiện CDP Input nên trang nhận như người thật. Mật khẩu trong ô nhập không bao giờ trả về.
import { isAbsolute, relative } from 'node:path'
import { withDebugger, type DebuggerLike } from './debugger-lease'

/** World riêng cho thao tác trang (đọc chữ MCP dùng 1001). */
export const PAGE_WORLD = 1002
export const MAX_ELEMENTS = 300
export const MAX_TYPE_CHARS = 5000
export const MAX_UPLOAD_FILES = 10
export const WAIT_POLL_MS = 1000
/** Chờ phần tử: hỏi nhanh hơn chờ chữ, vì AI thường chờ đúng kết quả (vd thẻ video). */
export const ELEMENT_POLL_MS = 500
export const MAX_FOUND = 50
/** Chờ tải trang: hỏi mỗi 200 ms, và không coi là xong trước 250 ms (trang có thể chưa bắt đầu tải). */
export const LOAD_POLL_MS = 200
export const LOAD_GRACE_MS = 250

/** Phần webContents mà PageControl dùng (để test được bằng đối tượng giả). */
export interface PageTarget {
  debugger: DebuggerLike
  executeJavaScriptInIsolatedWorld(worldId: number, scripts: { code: string }[]): Promise<unknown>
  isDestroyed(): boolean
  isLoading(): boolean
  getURL(): string
  getTitle(): string
}

/**
 * Điều kiện tìm phần tử (dùng chung cho mọi trang). `text`: khớp tên hoặc chữ của phần tử, không
 * phân biệt hoa thường và dấu. `role`: đúng vai trò (button, link, textbox, video…). `selector`:
 * bộ chọn CSS; có thì xét mọi phần tử khớp (kể cả không bấm được như video, div) thay cho danh
 * sách phần tử tương tác.
 */
export interface ElementQuery {
  text?: string
  role?: string
  selector?: string
}

export interface PageElement {
  ref: number
  role: string
  name: string
  value?: string
  checked?: boolean
  disabled?: boolean
  in_view: boolean
  /** Link của video/âm thanh/ảnh. */
  src?: string
  /** Địa chỉ của link. */
  href?: string
}

export interface PageSnapshot {
  url: string
  title: string
  /** Số phần tử tìm thấy (có thể nhiều hơn số trả về). */
  total: number
  elements: PageElement[]
}

export const PAGE_KEYS = [
  'Enter',
  'Tab',
  'Escape',
  'Backspace',
  'Delete',
  'Space',
  'ArrowUp',
  'ArrowDown',
  'ArrowLeft',
  'ArrowRight',
  'PageUp',
  'PageDown',
  'Home',
  'End',
] as const
export type PageKey = (typeof PAGE_KEYS)[number]

interface KeyDef {
  key: string
  code: string
  windowsVirtualKeyCode: number
  text?: string
}

const KEYS: Record<PageKey, KeyDef> = {
  Enter: { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' },
  Tab: { key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 },
  Escape: { key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 },
  Backspace: { key: 'Backspace', code: 'Backspace', windowsVirtualKeyCode: 8 },
  Delete: { key: 'Delete', code: 'Delete', windowsVirtualKeyCode: 46 },
  Space: { key: ' ', code: 'Space', windowsVirtualKeyCode: 32, text: ' ' },
  ArrowUp: { key: 'ArrowUp', code: 'ArrowUp', windowsVirtualKeyCode: 38 },
  ArrowDown: { key: 'ArrowDown', code: 'ArrowDown', windowsVirtualKeyCode: 40 },
  ArrowLeft: { key: 'ArrowLeft', code: 'ArrowLeft', windowsVirtualKeyCode: 37 },
  ArrowRight: { key: 'ArrowRight', code: 'ArrowRight', windowsVirtualKeyCode: 39 },
  PageUp: { key: 'PageUp', code: 'PageUp', windowsVirtualKeyCode: 33 },
  PageDown: { key: 'PageDown', code: 'PageDown', windowsVirtualKeyCode: 34 },
  Home: { key: 'Home', code: 'Home', windowsVirtualKeyCode: 36 },
  End: { key: 'End', code: 'End', windowsVirtualKeyCode: 35 },
}

export class StaleElementError extends Error {
  override name = 'StaleElementError'
}

// ---- Script chạy trong world riêng. Viết dạng chuỗi để bản build không đổi gì bên trong. ----

/**
 * Liệt kê phần tử tương tác được (hoặc khớp `query`), lưu vào `globalThis.__tabbyRefs` của world
 * riêng. Bộ chọn CSS sai cú pháp trả `{ error: 'selector' }`.
 */
export function snapshotScript(max: number, query?: ElementQuery): string {
  return `(() => {
  const max = ${Math.trunc(max)};
  const q = ${JSON.stringify(query ?? {})};
  const fold = (s) => String(s || '').normalize('NFD').replace(/[\\u0300-\\u036f]/g, '').replace(/[đĐ]/g, 'd').toLowerCase();
  const needle = q.text ? fold(q.text).replace(/\\s+/g, ' ').trim() : '';
  if (q.selector) { try { document.querySelector(q.selector); } catch (e) { return { error: 'selector' }; } }
  const SEL = 'a[href],button,input,textarea,select,summary,[role=button],[role=link],[role=checkbox],[role=radio],[role=tab],[role=menuitem],[role=option],[role=switch],[role=combobox],[role=textbox],[role=slider],[contenteditable=""],[contenteditable=true],[tabindex]:not([tabindex="-1"])';
  const clean = (s) => String(s || '').replace(/\\s+/g, ' ').trim().slice(0, 120);
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    const cs = getComputedStyle(el);
    return cs.visibility !== 'hidden' && cs.display !== 'none' && Number(cs.opacity) !== 0;
  };
  const typeOf = (el) => (el.getAttribute('type') || 'text').toLowerCase();
  const roleOf = (el) => {
    const r = el.getAttribute('role');
    if (r) return r;
    const tag = el.tagName.toLowerCase();
    if (tag === 'a') return 'link';
    if (tag === 'button' || tag === 'summary') return 'button';
    if (tag === 'select') return 'combobox';
    if (tag === 'video' || tag === 'audio') return tag;
    if (tag === 'img') return 'image';
    if (tag === 'textarea') return 'textbox';
    if (tag === 'input') {
      const t = typeOf(el);
      if (t === 'file') return 'file input';
      if (t === 'checkbox' || t === 'radio') return t;
      if (t === 'button' || t === 'submit' || t === 'reset' || t === 'image') return 'button';
      if (t === 'range') return 'slider';
      return 'textbox';
    }
    if (el.isContentEditable) return 'textbox';
    return 'generic';
  };
  const nameOf = (el) => {
    const aria = el.getAttribute('aria-label');
    if (aria && clean(aria)) return clean(aria);
    const by = el.getAttribute('aria-labelledby');
    if (by) {
      const t = by.split(/\\s+/).map((id) => { const n = document.getElementById(id); return n ? n.innerText : ''; }).join(' ');
      if (clean(t)) return clean(t);
    }
    if (el.labels && el.labels.length) {
      const t = Array.from(el.labels).map((l) => l.innerText).join(' ');
      if (clean(t)) return clean(t);
    }
    const tag = el.tagName.toLowerCase();
    if (tag === 'input' || tag === 'textarea') {
      const t = typeOf(el);
      if (t === 'submit' || t === 'button' || t === 'reset') return clean(el.value);
      return clean(el.getAttribute('placeholder') || el.getAttribute('title') || el.getAttribute('name') || '');
    }
    const text = clean(el.innerText || el.textContent);
    if (text) return text;
    const img = el.querySelector('img[alt]');
    if (img) return clean(img.getAttribute('alt'));
    return clean(el.getAttribute('title') || '');
  };
  const refs = [];
  const elements = [];
  let total = 0;
  const consider = (el) => {
    const tag = el.tagName.toLowerCase();
    if (tag === 'input' && typeOf(el) === 'hidden') return;
    const file = tag === 'input' && typeOf(el) === 'file';
    if (!file && !visible(el)) return;
    const role = roleOf(el);
    const name = nameOf(el);
    if (q.role && role !== q.role) return;
    if (needle && !fold(name + ' ' + (el.innerText || el.textContent || '')).replace(/\\s+/g, ' ').includes(needle)) return;
    total++;
    if (elements.length >= max) return;
    const item = { ref: refs.length, role, name };
    if (tag === 'video' || tag === 'audio' || tag === 'img') {
      const src = el.currentSrc || el.src || (el.querySelector('source[src]') ? el.querySelector('source[src]').src : '');
      if (src) item.src = String(src).slice(0, 500);
    }
    if (tag === 'a' && el.href) item.href = String(el.href).slice(0, 500);
    if ((tag === 'input' || tag === 'textarea') && typeOf(el) !== 'password' && !file) {
      const t = typeOf(el);
      if (t === 'checkbox' || t === 'radio') item.checked = !!el.checked;
      else if (el.value) item.value = String(el.value).slice(0, 200);
    } else if (tag === 'select' && el.selectedIndex >= 0) {
      item.value = clean(el.options[el.selectedIndex].text);
    } else if (el.getAttribute('aria-checked')) {
      item.checked = el.getAttribute('aria-checked') === 'true';
    }
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') item.disabled = true;
    const r = el.getBoundingClientRect();
    item.in_view = r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth;
    refs.push(el);
    elements.push(item);
  };
  const walk = (root) => {
    for (const el of root.querySelectorAll('*')) {
      if (el.matches(q.selector || SEL)) consider(el);
      if (el.shadowRoot) walk(el.shadowRoot);
    }
  };
  walk(document);
  globalThis.__tabbyRefs = refs;
  return { url: location.href, title: document.title, total, elements };
})()`
}

/** Cuộn phần tử vào giữa màn và trả tâm của nó (tọa độ CSS trong khung nhìn). */
export function locateScript(ref: number): string {
  return `(() => {
  const el = (globalThis.__tabbyRefs || [])[${Math.trunc(ref)}];
  if (!el || !el.isConnected) return { error: 'stale' };
  const r0 = el.getBoundingClientRect();
  const inside = r0.top >= 0 && r0.left >= 0 && r0.bottom <= innerHeight && r0.right <= innerWidth;
  if (!inside) el.scrollIntoView({ block: 'center', inline: 'center' });
  const r = el.getBoundingClientRect();
  if (r.width <= 0 || r.height <= 0) return { error: 'hidden' };
  const x = r.left + r.width / 2;
  const y = r.top + r.height / 2;
  const top = document.elementFromPoint(x, y);
  const covered = !!top && top !== el && !el.contains(top) && !top.contains(el);
  return { x, y, scrolled: !inside, covered, coveredBy: covered ? String(top.innerText || top.tagName).trim().slice(0, 80) : '' };
})()`
}

/** Bộ chọn CSS duy nhất của ô chọn file (để CDP tìm đúng nút). */
export function fileInputSelectorScript(ref: number): string {
  return `(() => {
  const el = (globalThis.__tabbyRefs || [])[${Math.trunc(ref)}];
  if (!el || !el.isConnected) return { error: 'stale' };
  if (el.tagName.toLowerCase() !== 'input' || (el.getAttribute('type') || '').toLowerCase() !== 'file') return { error: 'not-file' };
  if (el.getRootNode() !== document) return { error: 'shadow' };
  const parts = [];
  let n = el;
  while (n && n !== document.documentElement) {
    const p = n.parentElement;
    if (!p) break;
    const i = Array.prototype.indexOf.call(p.children, n) + 1;
    parts.unshift(n.tagName.toLowerCase() + ':nth-child(' + i + ')');
    n = p;
  }
  parts.unshift('html');
  return { selector: parts.join(' > '), multiple: !!el.multiple };
})()`
}

export function hasTextScript(text: string): string {
  return `(() => {
  const body = document.body ? document.body.innerText : '';
  return body.toLowerCase().includes(${JSON.stringify(text.toLowerCase())});
})()`
}

const VIEWPORT_SCRIPT = '({ w: innerWidth, h: innerHeight })'
/** Vị trí cuộn của cả trang và mọi vùng đang cuộn dở (đủ để biết trang đã đứng yên chưa). */
const SCROLL_POSITION_SCRIPT =
  '[scrollX, scrollY, document.scrollingElement ? document.scrollingElement.scrollTop : 0]'
const SCROLL_SETTLE_MS = 100
const SCROLL_SETTLE_TRIES = 15

/** Chờ `p` tối đa `ms`; quá thì báo lỗi `message` (vd chụp trang đang treo). */
export function withTimeout<T>(p: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(message)), ms)
  })
  return Promise.race([p, late]).finally(() => clearTimeout(timer))
}

// ---- Kiểm đường dẫn file tải lên ----

export interface UploadFs {
  realpath(path: string): Promise<string>
  stat(path: string): Promise<{ isFile(): boolean }>
}

/**
 * Chỉ cho tải lên file nằm trong thư mục tải của Tabby (Downloads\Tabby). So bằng đường dẫn thật
 * để `..`, đường tắt hay ổ khác không lọt ra ngoài. Trả đường dẫn thật.
 */
export async function checkUploadPath(path: string, root: string, fs: UploadFs): Promise<string> {
  if (!isAbsolute(path)) throw new Error(`upload path must be absolute: ${path}`)
  let real: string
  try {
    real = await fs.realpath(path)
  } catch {
    throw new Error(`file not found: ${path}`)
  }
  const realRoot = await fs.realpath(root)
  const rel = relative(realRoot, real)
  if (
    rel === '' ||
    rel === '..' ||
    rel.startsWith('../') ||
    rel.startsWith('..\\') ||
    isAbsolute(rel)
  ) {
    throw new Error(`only files inside ${root} can be uploaded`)
  }
  if (!(await fs.stat(real)).isFile()) throw new Error(`not a file: ${path}`)
  return real
}

// ---- Điều khiển ----

export interface PageControlDeps {
  /** webContents của trang đang xem của tài khoản (tab ngủ được đánh thức). */
  target(accountId: number): PageTarget
  /** Thư mục được phép tải file lên (Downloads\Tabby). */
  uploadRoot(): string
  fs: UploadFs
  sleep?: (ms: number) => Promise<void>
  now?: () => number
}

type Located = { x: number; y: number; covered: boolean; coveredBy: string; scrolled?: boolean }

export class PageControl {
  private readonly sleep: (ms: number) => Promise<void>
  private readonly now: () => number

  constructor(private readonly deps: PageControlDeps) {
    this.sleep = deps.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)))
    this.now = deps.now ?? (() => Date.now())
  }

  async snapshot(accountId: number, max = MAX_ELEMENTS): Promise<PageSnapshot> {
    const limit = Math.max(1, Math.min(MAX_ELEMENTS, Math.trunc(max)))
    const r = (await this.run(this.target(accountId), snapshotScript(limit))) as PageSnapshot | null
    if (!r || !Array.isArray(r.elements)) throw new Error('could not read the page')
    return r
  }

  /** Tìm phần tử theo điều kiện (refs mới thay refs cũ). */
  async find(accountId: number, query: ElementQuery, max = 20): Promise<PageSnapshot> {
    const limit = Math.max(1, Math.min(MAX_FOUND, Math.trunc(max)))
    return this.query(this.target(accountId), limit, query)
  }

  /** Chờ phần tử khớp điều kiện xuất hiện (hoặc hết khi `gone`). Trả vài phần tử khớp cuối cùng. */
  async waitForElement(
    accountId: number,
    query: ElementQuery,
    gone: boolean,
    timeoutMs: number,
  ): Promise<{ found: boolean; waitedMs: number; elements: PageElement[] }> {
    const start = this.now()
    for (;;) {
      const snap = await this.query(this.target(accountId), 5, query)
      const waitedMs = this.now() - start
      if (snap.total > 0 !== gone) return { found: true, waitedMs, elements: snap.elements }
      if (waitedMs >= timeoutMs) return { found: false, waitedMs, elements: snap.elements }
      await this.sleep(Math.min(ELEMENT_POLL_MS, Math.max(1, timeoutMs - waitedMs)))
    }
  }

  /** Chờ trang tải xong (không còn đang tải và tài liệu đã đọc xong). */
  async waitForLoad(
    accountId: number,
    timeoutMs: number,
  ): Promise<{ loaded: boolean; waitedMs: number; url: string; title: string }> {
    const start = this.now()
    for (;;) {
      const wc = this.target(accountId)
      const busy = wc.isLoading()
      const waitedMs = this.now() - start
      if (!busy && waitedMs >= LOAD_GRACE_MS) {
        const state = await this.run(wc, 'document.readyState').catch(() => 'loading')
        if (state !== 'loading') {
          return { loaded: true, waitedMs, url: wc.getURL(), title: wc.getTitle() }
        }
      }
      if (waitedMs >= timeoutMs) {
        return { loaded: false, waitedMs, url: wc.getURL(), title: wc.getTitle() }
      }
      await this.sleep(Math.min(LOAD_POLL_MS, Math.max(1, timeoutMs - waitedMs)))
    }
  }

  /** Bấm chuột trái vào giữa phần tử. Trả chữ của phần tử đang che (nếu có). */
  async click(accountId: number, ref: number): Promise<{ coveredBy: string | null }> {
    const wc = this.target(accountId)
    const at = await this.locate(wc, ref)
    await withDebugger(wc.debugger, async () => {
      const base = { x: at.x, y: at.y, button: 'left', clickCount: 1 }
      await wc.debugger.sendCommand('Input.dispatchMouseEvent', {
        type: 'mouseMoved',
        x: at.x,
        y: at.y,
      })
      await wc.debugger.sendCommand('Input.dispatchMouseEvent', { ...base, type: 'mousePressed' })
      await wc.debugger.sendCommand('Input.dispatchMouseEvent', { ...base, type: 'mouseReleased' })
    })
    return { coveredBy: at.covered ? at.coveredBy : null }
  }

  /** Gõ chữ vào phần tử (bấm vào trước) hoặc vào ô đang có con trỏ nếu không có `ref`. */
  async type(
    accountId: number,
    ref: number | null,
    text: string,
    options: { clear?: boolean; submit?: boolean } = {},
  ): Promise<number> {
    if (text.length > MAX_TYPE_CHARS) throw new Error(`text is longer than ${MAX_TYPE_CHARS}`)
    if (ref !== null) await this.click(accountId, ref)
    const wc = this.target(accountId)
    await withDebugger(wc.debugger, async () => {
      if (options.clear) {
        await this.key(wc, { key: 'a', code: 'KeyA', windowsVirtualKeyCode: 65 }, 2, ['selectAll'])
        await this.key(wc, KEYS.Backspace)
      }
      if (text) await wc.debugger.sendCommand('Input.insertText', { text })
      if (options.submit) await this.key(wc, KEYS.Enter)
    })
    return text.length
  }

  async press(accountId: number, key: PageKey): Promise<void> {
    const def = KEYS[key]
    if (!def) throw new Error(`unsupported key: ${String(key)}`)
    const wc = this.target(accountId)
    await withDebugger(wc.debugger, () => this.key(wc, def))
  }

  async scroll(
    accountId: number,
    direction: 'up' | 'down',
    amount: number,
    ref: number | null,
  ): Promise<void> {
    const wc = this.target(accountId)
    let x: number
    let y: number
    if (ref !== null) {
      ;({ x, y } = await this.locate(wc, ref))
    } else {
      const v = (await this.run(wc, VIEWPORT_SCRIPT)) as { w?: number; h?: number } | null
      x = Math.max(1, Math.floor((v?.w ?? 800) / 2))
      y = Math.max(1, Math.floor((v?.h ?? 600) / 2))
    }
    const deltaY = direction === 'down' ? Math.abs(amount) : -Math.abs(amount)
    await withDebugger(wc.debugger, async () => {
      await wc.debugger.sendCommand('Input.dispatchMouseEvent', {
        type: 'mouseWheel',
        x,
        y,
        deltaX: 0,
        deltaY,
      })
    })
    // Bánh xe cuộn bất đồng bộ (cuộn mượt): chờ trang đứng yên để lệnh sau thấy đúng vị trí.
    let last = ''
    for (let i = 0; i < SCROLL_SETTLE_TRIES; i++) {
      await this.sleep(SCROLL_SETTLE_MS)
      const pos = JSON.stringify(await this.run(wc, SCROLL_POSITION_SCRIPT))
      if (pos === last) break
      last = pos
    }
  }

  /** Chờ chữ xuất hiện (hoặc biến mất nếu `gone`), không phân biệt hoa thường. */
  async waitForText(
    accountId: number,
    text: string,
    gone: boolean,
    timeoutMs: number,
  ): Promise<{ found: boolean; waitedMs: number }> {
    const start = this.now()
    const script = hasTextScript(text)
    for (;;) {
      const has = (await this.run(this.target(accountId), script)) === true
      const waitedMs = this.now() - start
      if (has !== gone) return { found: true, waitedMs }
      if (waitedMs >= timeoutMs) return { found: false, waitedMs }
      await this.sleep(Math.min(WAIT_POLL_MS, Math.max(1, timeoutMs - waitedMs)))
    }
  }

  /** Chọn file cho ô `input[type=file]`. Trả tên file đã chọn. */
  async upload(accountId: number, ref: number, paths: string[]): Promise<string[]> {
    if (paths.length === 0 || paths.length > MAX_UPLOAD_FILES) {
      throw new Error(`give 1 to ${MAX_UPLOAD_FILES} files`)
    }
    const root = this.deps.uploadRoot()
    const files: string[] = []
    for (const p of paths) files.push(await checkUploadPath(p, root, this.deps.fs))
    const wc = this.target(accountId)
    const r = (await this.run(wc, fileInputSelectorScript(ref))) as {
      error?: string
      selector?: string
      multiple?: boolean
    } | null
    if (!r || r.error === 'stale') throw staleError(ref)
    if (r.error === 'not-file') throw new Error(`element ${ref} is not a file input`)
    if (r.error === 'shadow') throw new Error('file inputs inside shadow DOM are not supported')
    if (!r.selector) throw new Error('could not find the file input')
    if (files.length > 1 && !r.multiple) throw new Error('this file input takes only one file')
    await withDebugger(wc.debugger, async () => {
      const doc = (await wc.debugger.sendCommand('DOM.getDocument', { depth: 0 })) as {
        root: { nodeId: number }
      }
      const found = (await wc.debugger.sendCommand('DOM.querySelector', {
        nodeId: doc.root.nodeId,
        selector: r.selector,
      })) as { nodeId: number }
      if (!found.nodeId) throw new Error('could not find the file input')
      await wc.debugger.sendCommand('DOM.setFileInputFiles', { files, nodeId: found.nodeId })
    })
    return files.map((f) => f.split(/[\\/]/).pop() ?? f)
  }

  private target(accountId: number): PageTarget {
    const wc = this.deps.target(accountId)
    if (wc.isDestroyed()) throw new Error(`tab ${accountId} is gone`)
    return wc
  }

  private async query(wc: PageTarget, max: number, query: ElementQuery): Promise<PageSnapshot> {
    const r = (await this.run(wc, snapshotScript(max, query))) as
      (PageSnapshot & { error?: string }) | null
    if (r?.error === 'selector') throw new Error(`invalid CSS selector: ${query.selector ?? ''}`)
    if (!r || !Array.isArray(r.elements)) throw new Error('could not read the page')
    return r
  }

  private run(wc: PageTarget, code: string): Promise<unknown> {
    return wc.executeJavaScriptInIsolatedWorld(PAGE_WORLD, [{ code }])
  }

  private async locate(wc: PageTarget, ref: number): Promise<Located> {
    let r = (await this.run(wc, locateScript(ref))) as (Located & { error?: string }) | null
    if (r && r.scrolled) {
      // Vừa cuộn phần tử vào màn: chờ trang vẽ lại để bấm đúng chỗ, rồi đo lại.
      await this.sleep(SCROLL_SETTLE_MS * 2)
      r = (await this.run(wc, locateScript(ref))) as (Located & { error?: string }) | null
    }
    if (!r || r.error === 'stale') throw staleError(ref)
    if (r.error === 'hidden') throw new Error(`element ${ref} is not visible`)
    if (typeof r.x !== 'number' || typeof r.y !== 'number') throw staleError(ref)
    return r
  }

  private async key(
    wc: PageTarget,
    def: KeyDef,
    modifiers = 0,
    commands: string[] = [],
  ): Promise<void> {
    const common = {
      key: def.key,
      code: def.code,
      windowsVirtualKeyCode: def.windowsVirtualKeyCode,
      nativeVirtualKeyCode: def.windowsVirtualKeyCode,
      modifiers,
    }
    await wc.debugger.sendCommand('Input.dispatchKeyEvent', {
      ...common,
      type: def.text ? 'keyDown' : 'rawKeyDown',
      ...(def.text ? { text: def.text, unmodifiedText: def.text } : {}),
      ...(commands.length ? { commands } : {}),
    })
    await wc.debugger.sendCommand('Input.dispatchKeyEvent', { ...common, type: 'keyUp' })
  }
}

function staleError(ref: number): StaleElementError {
  return new StaleElementError(
    `element ${ref} is no longer on the page: call get_page_elements again`,
  )
}
