// Đọc hạn mức và các khung chat của tài khoản Muse ở một trang ẩn, dùng phiên đăng nhập và proxy của
// chính tài khoản. CHỈ CLAUDE sửa file này.
//
// Chỉ xem: chỉ bấm vào nút tên "Settings" và mục "Settings" trong menu của nó, nút mở danh sách chat và
// tên chat trong danh sách; cuộn khung chat. Không nhận ra trang thì trả 'unreadable', không đoán. Chữ
// của tin nhắn chỉ dùng để biết loại tin (muse-chats.ts), không lưu, không trả ra ngoài.
import type { DebuggerLike } from './debugger-lease'
import { isMuseUrl, MUSE_HOME } from '../shared/muse'
import {
  PAGE_WORLD,
  PageControl,
  withTimeout,
  type PageElement,
  type PageTarget,
} from './page-control'
import { classifyMessage, isTodayMark, type MuseMessage } from './muse-chats'
import type { UsageBar } from './muse-parse'
import type { MuseAsk, MuseChatsReading, MuseReading } from './muse-watcher'

/** Cả lần đọc; quá thì đóng trang ẩn và ghi "Không đọc được". */
export const READ_TIMEOUT_MS = 90_000
/** Có đọc khung chat thì được thêm chừng này; phần đọc chat tự dừng trước đó và giữ những gì đã đọc. */
export const CHATS_TIMEOUT_MS = 180_000
const CHATS_BUDGET_MS = 150_000
const CHAT_MS = 45_000
const APPEAR_MS = 20_000
const MENU_MS = 5_000
/** Khung chat không có tin nào suốt chừng này thì coi là chat trống. */
const EMPTY_MS = 5_000
const POLL_MS = 500
/** Cuộn lên đầu mà trang không tải thêm tin cũ sau chừng này nhịp thì đã tới đầu chat. */
const CLIMB_TRIES = 5
/** Video vừa dựng có thể chưa ghi độ dài: chờ ngần này nhịp rồi mới nhận là chưa rõ. */
const LENGTH_TRIES = 6
export const MAX_CHATS = 30
/** Danh sách chat trống, hoặc chỉ có Main chat, phải đứng yên ngần này nhịp mới tin. */
const LIST_SETTLE = 4
/** Đọc nhanh: dừng sau ngần này chat phụ liền nhau không có gì mới. */
export const QUICK_STOP = 2
/** Đọc kỹ: dừng sau ngần này chat phụ liền nhau không có tin hôm nay. */
export const FULL_STOP = 3
/** Mã của Main chat; chat phụ dùng mã trong địa chỉ `/thread/<mã>`. */
export const MAIN_CHAT = 'main'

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
  const clean = (s) => String(s || '').normalize('NFC').replace(/\\s+/g, ' ').trim().slice(0, 400);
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

/** Mỗi chat trong danh sách, Main chat đứng đầu. Trang thật (2026-12-25) dùng `div role=button`. */
export const CHAT_ROWS = ':is(button, [role=button])[data-testid*="thread"]'

/** Một dòng trong khung chat: mốc giờ, hoặc tin nhắn. `folded`: tin ở xa, trang mới chỉ ghi chữ. */
export type LogItem =
  | { mark: string }
  | { id: string; user: boolean; text: string; videos: number; lengths?: string[]; folded: boolean }

/**
 * Các dòng của khung chat đang mở, cũ nhất trước; null = trang chưa có khung chat. Chữ của trang theo ngôn
 * ngữ của tài khoản: tiếng Anh, hoặc tiếng Việt (thấy từ 2026-12-26).
 */
export const LOG_SCRIPT = `(() => {
  const log = document.querySelector('[role=log]');
  if (!log) return null;
  return [...log.children].map((el) => {
    const text = String(el.innerText || el.textContent || '').normalize('NFC').trim();
    const id = el.getAttribute('data-message-id');
    if (!id) return { mark: text.slice(0, 80) };
    const role = /^(You|Bạn|User message|Tin nhắn của người dùng|Assistant message|Tin nhắn của Assistant):\\s*/.exec(text);
    const buttons = [...el.querySelectorAll(':is(button, [role=button])[aria-label]')]
      .filter((b) => /^(Open (animated )?video|Mở video) /i.test(b.getAttribute('aria-label').normalize('NFC'))).length;
    const durations = text.match(/(Video duration|Thời lượng video):/g) || [];
    return {
      id: id.slice(0, 100),
      user: !!role && !/Assistant/.test(role[1]),
      text: (role ? text.slice(role[0].length) : text).slice(0, 2000),
      lengths: [...text.matchAll(/(?:Video duration|Thời lượng video):\\s*(\\d{1,3}(?::\\d{2}){1,2})/g)].map((m) => m[1]).slice(0, 20),
      videos: Math.max(buttons, durations.length),
      folded: !!role && !/^(You|Bạn)$/.test(role[1]),
    };
  });
})()`

/** Cuộn khung chat tới dòng thứ `index` (trang chỉ dựng đủ tin ở gần chỗ đang xem). */
export const scrollScript = (index: number): string => `(() => {
  const log = document.querySelector('[role=log]');
  const el = log && log.children[${Math.trunc(index)}];
  if (el) el.scrollIntoView({ block: 'center' });
  return !!el;
})()`

const SETTINGS = /^(settings|cài đặt)(?![\p{L}\p{N}])/iu
const NEW_CHAT = /^(new side chat|đoạn chat phụ mới)$/i
const CHAT_LIST = /(open chat and side chats|mở đoạn chat và các đoạn chat phụ)$/i
const SIGN_IN =
  /^(log ?in|sign ?in|sign ?up|continue with|create account)\b|^(đăng nhập|đăng ký|tiếp tục với|tạo tài khoản)/i
const SIGN_IN_PATH = /\/(login|signin|sign-in|log-in|auth|oauth)(\/|$)/i

export function isSignInUrl(url: string): boolean {
  if (!isMuseUrl(url)) return true
  return SIGN_IN_PATH.test(new URL(url).pathname)
}

/** Mã chat phụ trong địa chỉ; null = không phải trang một chat phụ. */
export function chatIdOf(url: string): string | null {
  if (!isMuseUrl(url)) return null
  return /^\/thread\/([\w-]{1,100})\/?$/.exec(new URL(url).pathname)?.[1] ?? null
}

type LogMessage = Exclude<LogItem, { mark: string }>
/** Chỗ của phần tử cuối cùng khớp; -1 = không có. */
function lastIndex<T>(list: readonly T[], test: (item: T) => boolean): number {
  for (let i = list.length - 1; i >= 0; i--) if (test(list[i]!)) return i
  return -1
}

/** Mốc giờ có giờ ở cuối (`5:18 PM`, `Dec 24, 8:12 PM`), trang tiếng Việt thì ở đầu (`17:31 25 thg 12`). */
const TIME_MARK = /^(.{0,40}\b\d{1,2}:\d{2}(\s*[ap]\.?m\.?)?|\d{1,2}:\d{2}\s.{1,30})$/i
const isMark = (item: LogItem): item is { mark: string } => 'mark' in item

/**
 * Tin của hôm nay trong các dòng đang có. `complete` = chắc không còn tin hôm nay ở phía trên chưa tải:
 * đã thấy mốc giờ của ngày khác, hoặc tin đầu tiên là tin hôm nay đã biết từ lần đọc trước.
 */
export function todayItems(
  items: readonly LogItem[],
  known: ReadonlySet<string>,
): { from: number; complete: boolean } {
  // Dòng không có mã tin mà cũng không phải giờ (vd "đang trả lời…") thì bỏ qua.
  const older = lastIndex(
    items,
    (item) => isMark(item) && TIME_MARK.test(item.mark) && !isTodayMark(item.mark),
  )
  const firstMark = items.findIndex(
    (item, i) => i > older && isMark(item) && isTodayMark(item.mark),
  )
  if (older >= 0) return { from: firstMark < 0 ? items.length : firstMark, complete: true }
  const first = items.find((item): item is LogMessage => !isMark(item))
  if (first && known.has(first.id)) return { from: 0, complete: true }
  return { from: firstMark < 0 ? items.length : firstMark, complete: false }
}

export class MuseReader {
  private readonly sleep: (ms: number) => Promise<void>
  private readonly now: () => number

  constructor(private readonly deps: MuseReaderDeps) {
    this.sleep = deps.sleep ?? ((ms) => new Promise((resolve) => setTimeout(resolve, ms)))
    this.now = deps.now ?? (() => Date.now())
  }

  async read(accountId: number, ask: MuseAsk): Promise<MuseReading> {
    let opened: Awaited<ReturnType<MuseReaderDeps['open']>>
    try {
      opened = await this.deps.open(accountId)
    } catch {
      return { error: 'offline' }
    }
    const limit = READ_TIMEOUT_MS + (ask.chats ? CHATS_TIMEOUT_MS : 0)
    try {
      return await withTimeout(this.readPage(accountId, opened.page, ask), limit, 'timeout')
    } catch {
      return { error: 'unreadable' }
    } finally {
      opened.close()
    }
  }

  private async readPage(
    accountId: number,
    page: MusePageTarget,
    ask: MuseAsk,
  ): Promise<MuseReading> {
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

    const chats = ask.chats
      ? await this.readChats(accountId, page, control, ask.chats).catch(() => null)
      : null
    const bars = ask.quota
      ? await this.readQuota(accountId, page, control, start).catch(() => null)
      : null
    return { bars, chats }
  }

  private async readQuota(
    accountId: number,
    page: MusePageTarget,
    control: PageControl,
    start: PageElement,
  ): Promise<UsageBar[] | null> {
    const elements = async (): Promise<PageElement[]> =>
      (await control.snapshot(accountId)).elements
    // Đã xem các chat thì số ref cũ không còn đúng: tìm lại nút.
    const settings = (await elements()).find((e) => SETTINGS.test(e.name)) ?? start
    await control.click(accountId, settings.ref)
    // Bấm "Settings" ra menu có mục "Settings Ctrl+,", hoặc ra thẳng hộp Settings.
    const next = await this.poll(MENU_MS, async () => {
      const bars = await readBars(page)
      if (bars.some(isWeekly)) return bars
      const items = (await elements()).filter((e) => SETTINGS.test(e.name))
      return items.find((e) => e.role === 'menuitem' || e.name !== start.name) ?? null
    })
    if (next === null || Array.isArray(next)) return next
    await control.click(accountId, next.ref)
    return this.poll(APPEAR_MS, async () => {
      const list = await readBars(page)
      return list.some(isWeekly) ? list : null
    })
  }

  /**
   * Main chat trước, rồi chat phụ từ trên xuống (Muse xếp chat mới lên trên, danh sách không ghi giờ).
   * Dừng khi gặp vài chat liền nhau không có gì mới. null = không đọc được cả Main chat.
   */
  private async readChats(
    accountId: number,
    page: MusePageTarget,
    control: PageControl,
    ask: NonNullable<MuseAsk['chats']>,
  ): Promise<MuseChatsReading | null> {
    const until = this.now() + CHATS_BUDGET_MS
    const main = await this.readChat(page, ask.known[MAIN_CHAT] ?? [], null, until)
    if (!main) return null
    const chats = [{ id: MAIN_CHAT, messages: main.messages }]
    let shown = main.shown
    let quiet = 0
    for (let row = 1; row < MAX_CHATS; row++) {
      if (this.now() >= until) return { chats, incomplete: true }
      const rows = await this.chatRows(accountId, control)
      if (rows === null) return { chats, incomplete: true }
      const target = rows[row]
      if (!target) break
      const from = page.getURL()
      await control.click(accountId, target.ref)
      const id = await this.poll(APPEAR_MS, () => {
        const url = page.getURL()
        return Promise.resolve(url === from ? null : chatIdOf(url))
      })
      // Bấm mà không ra trang một chat: trang đã đổi, không bấm tiếp.
      if (id === null) return { chats, incomplete: true }
      const known = ask.known[id] ?? []
      const chat = await this.readChat(page, known, shown, until)
      if (!chat) return { chats, incomplete: true }
      shown = chat.shown
      if (!chats.some((c) => c.id === id)) chats.push({ id, messages: chat.messages })
      const seen = new Set(known.map(keyOf))
      const news = ask.full
        ? chat.messages.length > 0
        : chat.messages.some((m) => !seen.has(keyOf(m)))
      quiet = news ? 0 : quiet + 1
      if (quiet >= (ask.full ? FULL_STOP : QUICK_STOP)) break
    }
    return { chats, incomplete: false }
  }

  /**
   * Các chat trong danh sách. Trang rộng ghim sẵn danh sách (lúc đầu là khung xám, chưa có dòng nào), trang
   * khác phải bấm nút mới mở. Mảng rỗng = tài khoản chưa có chat phụ; null = không thấy danh sách.
   */
  private async chatRows(accountId: number, control: PageControl): Promise<PageElement[] | null> {
    let last = -1
    let same = 0
    let opened = false
    return this.poll(APPEAR_MS, async () => {
      const { elements: rows } = await control.find(accountId, { selector: CHAT_ROWS }, MAX_CHATS)
      same = rows.length === last ? same + 1 : 0
      last = rows.length
      // Mới thấy mỗi Main chat thì chờ thêm: chat phụ có thể hiện sau.
      if (rows.length > 0) return same >= (rows.length === 1 ? LIST_SETTLE : 1) ? rows : null
      const { elements } = await control.snapshot(accountId)
      if (elements.some((e) => NEW_CHAT.test(e.name))) return same >= LIST_SETTLE ? [] : null
      const button = elements.find((e) => CHAT_LIST.test(e.name))
      if (button && !opened) {
        opened = true
        await control.click(accountId, button.ref)
      }
      return null
    })
  }

  /**
   * Tin hôm nay của khung chat đang mở. `before` = tin cuối của chat vừa xem (để chờ trang đổi hẳn sang chat
   * mới). Tin bị thu gọn mà chưa biết loại thì cuộn tới cho trang dựng đủ.
   */
  private async readChat(
    page: MusePageTarget,
    known: readonly MuseMessage[],
    before: string | null,
    until: number,
  ): Promise<{ messages: MuseMessage[]; shown: string } | null> {
    let last: string | null = null
    let emptySince: number | null = null
    const shown = await this.poll(APPEAR_MS, async () => {
      const items = await readLog(page)
      if (items === null) return null
      const seen = signature(items)
      if (seen === '') {
        emptySince ??= this.now()
        return this.now() - emptySince >= EMPTY_MS ? seen : null
      }
      emptySince = null
      const settled = seen === last && lastId(items) !== before
      last = seen
      return settled ? lastId(items) : null
    })
    if (shown === null) return null
    if (shown === '') return { messages: [], shown }

    const byId = new Map(known.map((m) => [m.id, m]))
    const ids = new Set(byId.keys())
    /** Đã biết từ lần đọc trước, không phải đọc lại. Video chưa rõ độ dài thì đọc lại. */
    const settledBefore = (id: string): boolean => {
      const message = byId.get(id)
      return message !== undefined && hasLength(message)
    }
    const found = new Map<string, MuseMessage>()
    const waited = new Map<string, number>()
    const end = Math.min(until, this.now() + CHAT_MS)
    let tries = 0
    let count = 0
    while (this.now() < end) {
      const items = (await readLog(page).catch(() => null)) ?? []
      const { from, complete } = todayItems(items, ids)
      const today = items.slice(from).filter((item): item is LogMessage => !isMark(item))
      for (const m of today) {
        if (m.folded && !m.user) continue
        const message = understand(m)
        const waits = waited.get(m.id) ?? 0
        if (hasLength(message) || waits >= LENGTH_TRIES) found.set(m.id, message)
        else if (!settledBefore(m.id) || byId.get(m.id)?.videos !== message.videos)
          waited.set(m.id, waits + 1)
      }
      if (items.length > count) tries = 0
      count = items.length
      if (!complete && tries < CLIMB_TRIES) {
        tries += 1
        // Đang ở đầu sẵn thì trang không thấy cuộn: xen kẽ lùi xuống một chút rồi lên lại.
        await run(page, scrollScript(tries % 2 === 1 ? 0 : 3))
      } else {
        const unread =
          today[
            lastIndex(today, (m) => !found.has(m.id) && (waited.has(m.id) || !settledBefore(m.id)))
          ]
        if (!unread)
          return { messages: today.map((m) => found.get(m.id) ?? byId.get(m.id)!), shown }
        await run(page, scrollScript(items.indexOf(unread)))
      }
      await this.sleep(POLL_MS)
    }
    return null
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

const isWeekly = (bar: UsageBar): boolean => /weekly|hàng tuần/i.test(bar.text)
const keyOf = (m: MuseMessage): string => `${m.id} ${m.kind} ${m.videos} ${m.seconds ?? ''}`
const hasLength = (m: MuseMessage): boolean => m.kind !== 'video' || m.seconds !== undefined

/** Tổng giây của các độ dài `0:03`, `1:02:05`; null = thiếu hoặc không hiểu độ dài của video nào đó. */
export function totalSeconds(lengths: readonly string[], videos: number): number | null {
  if (lengths.length !== videos || !lengths.every((l) => /^(\d+:)?\d+:\d{2}$/.test(l))) return null
  return lengths.reduce(
    (sum, length) => sum + length.split(':').reduce((total, part) => total * 60 + Number(part), 0),
    0,
  )
}

const signature = (items: readonly LogItem[]): string =>
  items
    .map((item) => (isMark(item) ? '' : item.id))
    .join(' ')
    .trim()

const lastId = (items: readonly LogItem[]): string => {
  const last = items[lastIndex(items, (item) => !isMark(item))]
  return last === undefined || isMark(last) ? '' : last.id
}

const understand = (m: LogMessage): MuseMessage => {
  const kind = classifyMessage(m.user ? 'user' : 'muse', m.text, m.videos)
  if (kind !== 'video') return { id: m.id, kind, videos: 0 }
  const seconds = totalSeconds(m.lengths ?? [], m.videos)
  return { id: m.id, kind, videos: m.videos, ...(seconds === null ? {} : { seconds }) }
}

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

async function readLog(page: MusePageTarget): Promise<LogItem[] | null> {
  const r = await run(page, LOG_SCRIPT)
  return Array.isArray(r) ? (r as LogItem[]) : null
}
