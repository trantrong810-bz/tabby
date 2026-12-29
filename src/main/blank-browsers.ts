import { createHash } from 'node:crypto'
import { belongsToSite } from '../shared/cookies'
import {
  isGoogleSearch,
  isGoogleSignIn,
  typeForUrl,
  typesForUrl,
  typeSite,
} from '../shared/type-match'
import type { AccountType, BlankBrowser, CookieRecord, PageSave, PageState } from '../shared/types'

export type BlankPage = Omit<PageState, 'loading'>

/** Tài khoản đã lưu từ một trang của trình duyệt riêng. */
export interface SavedLink {
  accountId: number
  typeId: number
  /** Trang đã bấm Lưu. */
  pageId: number
  /** SHA-256 (hex) của cookie nhận dạng; null nếu chưa thấy hoặc loại không có. */
  identity: string | null
  /** false: tài khoản đã được mở riêng, thôi nhận cookie từ đây. */
  syncing: boolean
}

/**
 * Trình duyệt "Trống" (chưa thuộc tài khoản nào, id âm), giữ lại qua các lần tắt mở app. Trình duyệt của
 * tài khoản (id dương, `uid` và `typeId` là của tài khoản) dùng cùng dạng, chỉ để nhớ `links`.
 */
export interface BlankRecord {
  /** Số âm, không trùng id tài khoản; số dương là trình duyệt của tài khoản đó. */
  id: number
  uid: string
  /** null: tab mới, chưa có loại; trang chủ là Google. */
  typeId: number | null
  pages: BlankPage[]
  activePageId: number
  links: SavedLink[]
  /** Proxy chọn cho cả trình duyệt; null = không dùng. */
  proxyId: number | null
  /**
   * Trình duyệt của tài khoản đang đăng nhập người khác: SHA-256 của người lúc mở, để tắt mở app vẫn
   * còn nút Lưu.
   */
  own?: string
}

export interface BlankBrowsersDeps {
  /** Đọc/ghi JSON trong bảng settings. */
  read(): string | null
  write(value: string | null): void
  /** Các loại chưa xóa. */
  types(): Pick<AccountType, 'id' | 'homeUrl' | 'identityCookie'>[]
  /** uid của tài khoản; null nếu đã xóa. */
  accountUid(accountId: number): string | null
  /** Mọi cookie của phiên. */
  cookies(uid: string): Promise<CookieRecord[]>
  /** Làm cookie thuộc `site` của phiên `uid` giống hệt `records`. */
  mirror(uid: string, records: CookieRecord[], site: string): Promise<void>
  /** `pageSaves` của trình duyệt nào đó vừa đổi (đổi người đăng nhập). */
  onChanged(): void
  newUid(): string
}

function isRecord(v: unknown): v is BlankRecord {
  if (typeof v !== 'object' || v === null) return false
  const r = v as Partial<Record<keyof BlankRecord, unknown>>
  return (
    Number.isSafeInteger(r.id) &&
    r.id !== 0 &&
    typeof r.uid === 'string' &&
    (r.typeId === null || Number.isSafeInteger(r.typeId)) &&
    Number.isSafeInteger(r.activePageId) &&
    Array.isArray(r.pages) &&
    Array.isArray(r.links) &&
    (r.own === undefined || typeof r.own === 'string')
  )
}

function load(text: string | null): BlankRecord[] {
  try {
    const data: unknown = JSON.parse(text ?? '[]')
    if (!Array.isArray(data)) return []
    return data.filter(isRecord).map((record) => ({
      ...record,
      // Bản lưu cũ không có proxyId, hoặc giá trị không dùng được: coi như không dùng proxy.
      proxyId:
        Number.isSafeInteger(record.proxyId) && (record.proxyId as number) > 0
          ? (record.proxyId as number)
          : null,
    }))
  } catch {
    return []
  }
}

const isWeb = (url: string): boolean => /^https?:\/\//i.test(url)

/** Ai đang đăng nhập (SHA-256 của cookie nhận dạng) ở trình duyệt của tài khoản đang mở. */
interface Person {
  /** Lúc mở; null nếu chưa ai đăng nhập. */
  own: string | null
  changed: boolean
}

const sha256 = (text: string): string => createHash('sha256').update(text).digest('hex')

export class BlankBrowsers {
  private readonly records: Map<number, BlankRecord>
  private lastId: number
  /** Việc chép cookie đang chạy hoặc chờ, theo trình duyệt. */
  private readonly queues = new Map<number, Promise<void>>()
  /** Trình duyệt của tài khoản đang mở. */
  private readonly people = new Map<number, Person>()

  constructor(private readonly deps: BlankBrowsersDeps) {
    this.records = new Map(load(deps.read()).map((record) => [record.id, record]))
    this.lastId = Math.min(0, ...this.records.keys())
  }

  /** Các trình duyệt "Trống". */
  list(): BlankRecord[] {
    return [...this.records.values()].filter((record) => record.id < 0)
  }

  /** Trình duyệt "Trống"; null với id khác. */
  get(id: number): BlankRecord | null {
    return (id < 0 && this.records.get(id)) || null
  }

  create(typeId: number | null): BlankRecord {
    const record: BlankRecord = {
      id: --this.lastId,
      uid: this.deps.newUid(),
      typeId,
      pages: [],
      activePageId: 0,
      links: [],
      proxyId: null,
    }
    this.records.set(record.id, record)
    this.store()
    return record
  }

  /** Đổi proxy của trình duyệt và ghi lại; false nếu không có trình duyệt đó hoặc proxy không đổi. */
  setProxy(id: number, proxyId: number | null): boolean {
    const record = this.get(id)
    if (!record || record.proxyId === proxyId) return false
    record.proxyId = proxyId
    this.store()
    return true
  }

  /** Id các trình duyệt đang dùng proxy. */
  usingProxy(proxyId: number): number[] {
    return this.list()
      .filter((record) => record.proxyId === proxyId)
      .map((record) => record.id)
  }

  /** Các proxy vừa bị xóa: trình duyệt đang dùng về "không dùng proxy". Trả id trình duyệt bị đổi. */
  dropProxies(proxyIds: readonly number[]): number[] {
    const dropped: number[] = []
    for (const record of this.records.values()) {
      if (record.proxyId !== null && proxyIds.includes(record.proxyId)) {
        record.proxyId = null
        dropped.push(record.id)
      }
    }
    if (dropped.length > 0) this.store()
    return dropped
  }

  /** Nhớ các tab để mở lại lần sau; gọi mỗi khi trạng thái tab đổi. */
  remember(id: number, pages: readonly BlankPage[], activePageId: number): void {
    const record = this.records.get(id)
    if (!record) return
    const next = pages.map(({ id, home, url, title }) => ({ id, home, url, title }))
    const same =
      record.activePageId === activePageId &&
      record.pages.length === next.length &&
      next.every((page, i) => {
        const old = record.pages[i]!
        return (
          old.id === page.id &&
          old.home === page.home &&
          old.url === page.url &&
          old.title === page.title
        )
      })
    if (same) return
    record.pages = next
    record.activePageId = activePageId
    if (id < 0 || record.links.length > 0) this.store()
  }

  /** Phần riêng của trình duyệt "Trống"; null với id khác. */
  state(id: number): BlankBrowser | null {
    const record = this.get(id)
    return record ? { typeId: record.typeId, proxyId: record.proxyId } : null
  }

  /**
   * Vừa mở trình duyệt của tài khoản: nhớ ai đang đăng nhập để biết khi đổi người. `resumed`: dựng lại
   * đúng như lúc tắt app (ô 29 của flow), nên vẫn là người lúc mở lần trước và chép cookie tiếp.
   */
  opened(accountId: number, typeId: number, resumed = false): Promise<void> {
    const uid = this.deps.accountUid(accountId)
    if (uid === null) return Promise.resolve()
    const before = this.records.get(accountId)
    const links = before?.links ?? []
    const own = resumed ? before?.own : undefined
    const record: BlankRecord = {
      id: accountId,
      uid,
      typeId,
      pages: [],
      activePageId: 0,
      links,
      proxyId: null,
      ...(own === undefined ? {} : { own }),
    }
    this.records.set(accountId, record)
    this.people.set(accountId, { own: own ?? null, changed: own !== undefined })
    if (before?.own !== own) this.store()
    return this.enqueue(accountId, async () => {
      if (resumed) await this.copyAll(record)
      await this.watchPerson(record)
    })
  }

  /** Trình duyệt của tài khoản vừa đóng: chép lần cuối, thôi đồng bộ, vẫn nhớ tài khoản đã lưu. */
  closed(accountId: number): Promise<void> {
    this.people.delete(accountId)
    const record = accountId > 0 ? this.records.get(accountId) : undefined
    if (!record) return Promise.resolve()
    const forget = record.own !== undefined
    delete record.own
    if (record.links.length === 0) this.records.delete(accountId)
    if (forget) this.store()
    return this.stop(record, () => true)
  }

  /** Mở app, đã dựng lại phiên trước: trình duyệt của tài khoản nào không mở lại thì coi như vừa đóng. */
  async settle(): Promise<void> {
    const ids = [...this.records.keys()].filter((id) => id > 0 && !this.people.has(id))
    await Promise.all(ids.map((id) => this.closed(id)))
  }

  /** Trình duyệt của tài khoản đang đăng nhập người khác với lúc mở. */
  personChanged(accountId: number): boolean {
    return this.people.get(accountId)?.changed ?? false
  }

  /** Từng trang thuộc tài khoản nào, có lưu được không (ô 2 đến 9 của flow). */
  pageSaves(id: number, pages: readonly BlankPage[]): Record<number, PageSave> {
    const record = this.records.get(id)
    if (!record || (id > 0 && !this.people.has(id))) return {}
    const types = this.deps.types()
    const links = record.links.filter((link) => this.deps.accountUid(link.accountId) !== null)
    const pageSave = (page: BlankPage): PageSave => {
      if (isGoogleSignIn(page.url)) return { kind: 'none' }
      const typeIds = typesForUrl(types, page.url, record.typeId).map((type) => type.id)
      // Trang chủ ở địa chỉ lạ là đang tải, hoặc đang đăng nhập ở trang khác của chính loại đó.
      if (
        id > 0 &&
        (typeIds.some((typeId) => typeId === record.typeId) || (page.home && typeIds.length === 0))
      )
        return this.personChanged(id)
          ? { kind: 'unsaved', typeIds, own: true }
          : { kind: 'account', accountId: id }
      if (!isWeb(page.url)) return { kind: 'none' }
      // Tab cùng loại dùng chung đăng nhập nên cùng là đã lưu; trang lạ thì chỉ tab đã bấm.
      const link = links.find((l) =>
        typeIds.length > 0 ? typeIds.includes(l.typeId) : l.pageId === page.id,
      )
      if (link) return { kind: 'account', accountId: link.accountId }
      // Tab mới mở Google: không mời lưu, trừ khi có loại lấy đúng trang này làm trang chủ.
      if (isGoogleSearch(page.url) && !types.some((t) => isGoogleSearch(t.homeUrl)))
        return { kind: 'none' }
      return { kind: 'unsaved', typeIds, own: false }
    }
    return Object.fromEntries(pages.map((page) => [page.id, pageSave(page)]))
  }

  /** Trang để tới khi người dùng mở tài khoản đã lưu; null nếu tài khoản không còn đi theo đây. */
  locate(accountId: number): { browserId: number; pageId: number } | null {
    for (const record of this.records.values()) {
      const link = record.links.find((l) => l.syncing && l.accountId === accountId)
      if (!link) continue
      const page =
        record.pages.find((p) => p.id === link.pageId) ??
        record.pages.find(
          (p) => typeForUrl(this.deps.types(), p.url, link.typeId)?.id === link.typeId,
        ) ??
        record.pages.find((p) => p.home)
      if (page) return { browserId: record.id, pageId: page.id }
    }
    return null
  }

  /**
   * Ghi nhận tài khoản vừa lưu và chép cookie của loại sang ngay. `once`: tài khoản đang mở ở nơi khác
   * (ô 14) nên chỉ chép lần này, sau đó hai bên đi riêng.
   */
  link(id: number, pageId: number, typeId: number, accountId: number, once = false): Promise<void> {
    const record = this.records.get(id)
    if (!record) return Promise.resolve()
    const link: SavedLink = { accountId, typeId, pageId, identity: null, syncing: true }
    record.links = [...record.links.filter((l) => l.typeId !== typeId), link]
    this.store()
    return this.enqueue(id, async () => {
      try {
        await this.copy(record, link)
      } finally {
        if (once) {
          link.syncing = false
          this.store()
        }
      }
    })
  }

  /** Chép cookie hiện có sang mọi tài khoản đã lưu, và xem có đổi người không. */
  sync(id: number): Promise<void> {
    const record = this.records.get(id)
    if (!record) return Promise.resolve()
    return this.enqueue(id, async () => {
      await this.copyAll(record)
      await this.watchPerson(record)
    })
  }

  /** Tài khoản được mở riêng: chép lần cuối rồi thôi, để không đè đăng nhập mới của nó. */
  detach(accountId: number): Promise<void> {
    const jobs = [...this.records.values()].map((record) =>
      this.stop(record, (link) => link.accountId === accountId),
    )
    return Promise.all(jobs).then(() => undefined)
  }

  /** Chép lần cuối sang các tài khoản được chọn rồi thôi đồng bộ; vẫn nhớ là đã lưu. */
  private stop(record: BlankRecord, wanted: (link: SavedLink) => boolean): Promise<void> {
    const links = record.links.filter((link) => link.syncing && wanted(link))
    if (links.length === 0) return Promise.resolve()
    const jobs = links.map((link) => {
      // Lần chép cuối dùng bản chụp: `link` thôi đồng bộ từ bây giờ.
      const last = { ...link }
      link.syncing = false
      return this.enqueue(record.id, () => this.copy(record, last))
    })
    this.store()
    return Promise.all(jobs).then(() => undefined)
  }

  /** Đóng hẳn: quên ngay, chép lần cuối; xong thì xóa được dữ liệu của phiên. */
  remove(id: number): Promise<void> {
    const record = this.records.get(id)
    if (!record) return Promise.resolve()
    this.records.delete(id)
    this.store()
    return this.enqueue(id, () => this.copyAll(record))
  }

  private store(): void {
    // Trình duyệt của tài khoản chỉ cần nhớ khi có tab đã lưu thành tài khoản khác,
    // hoặc đang đăng nhập người khác.
    const kept = [...this.records.values()].filter(
      (r) => r.id < 0 || r.links.length > 0 || r.own !== undefined,
    )
    this.deps.write(kept.length === 0 ? null : JSON.stringify(kept))
  }

  private enqueue(id: number, job: () => Promise<void>): Promise<void> {
    const next = (this.queues.get(id) ?? Promise.resolve()).then(job).catch(() => undefined)
    this.queues.set(id, next)
    void next.then(() => {
      if (this.queues.get(id) === next) this.queues.delete(id)
    })
    return next
  }

  private async copyAll(record: BlankRecord): Promise<void> {
    for (const link of [...record.links]) await this.copy(record, link).catch(() => undefined)
  }

  /** Đọc cookie nhận dạng của loại của chính trình duyệt; đăng xuất thì chưa phải là đổi người. */
  private async watchPerson(record: BlankRecord): Promise<void> {
    const person = this.people.get(record.id)
    const type = this.deps.types().find((t) => t.id === record.typeId)
    const site = type ? typeSite(type) : null
    if (!person || !type || site === null || type.identityCookie === '') return
    const value = (await this.deps.cookies(record.uid)).find(
      (c) => c.name === type.identityCookie && c.value !== '' && belongsToSite(c.domain, site),
    )?.value
    // Đã đóng, hoặc đóng rồi mở lại, trong lúc đọc.
    if (value === undefined || this.people.get(record.id) !== person) return
    const now = sha256(value)
    person.own ??= now
    const changed = now !== person.own
    if (changed === person.changed) return
    person.changed = changed
    if (changed) record.own = person.own
    else delete record.own
    this.store()
    this.deps.onChanged()
  }

  private async copy(record: BlankRecord, link: SavedLink): Promise<void> {
    const uid = this.deps.accountUid(link.accountId)
    const type = this.deps.types().find((t) => t.id === link.typeId)
    const site = type ? typeSite(type) : null
    if (uid === null || !type || site === null) return
    const cookies = (await this.deps.cookies(record.uid)).filter((c) =>
      belongsToSite(c.domain, site),
    )
    if (type.identityCookie !== '') {
      const value = cookies.find((c) => c.name === type.identityCookie && c.value !== '')?.value
      // Đã đăng xuất: chép tiếp thì tài khoản đã lưu cũng mất đăng nhập.
      if (value === undefined && link.identity !== null) return
      if (value !== undefined) {
        const identity = sha256(value)
        if (link.identity !== null && link.identity !== identity) {
          // Người khác đăng nhập: tài khoản đã lưu giữ nguyên, tab trở lại là chưa lưu.
          record.links = record.links.filter((l) => l.accountId !== link.accountId)
          if (this.records.has(record.id)) this.store()
          this.deps.onChanged()
          return
        }
        if (link.identity === null) {
          link.identity = identity
          if (this.records.has(record.id)) this.store()
        }
      }
    }
    if (link.syncing) await this.deps.mirror(uid, cookies, site)
  }
}
