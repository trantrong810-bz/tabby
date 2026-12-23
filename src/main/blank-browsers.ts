import { createHash } from 'node:crypto'
import { belongsToSite } from '../shared/cookies'
import { typeForUrl, typeSite } from '../shared/type-match'
import type { AccountType, BlankBrowser, CookieRecord, PageState } from '../shared/types'

export type BlankPage = Omit<PageState, 'loading'>

/** Tài khoản đã lưu từ một trang của trình duyệt "Trống". */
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

/** Trình duyệt "Trống" (chưa thuộc tài khoản nào), giữ lại qua các lần tắt mở app. */
export interface BlankRecord {
  /** Số âm, không trùng id tài khoản. */
  id: number
  uid: string
  typeId: number
  pages: BlankPage[]
  activePageId: number
  links: SavedLink[]
  /** Proxy chọn cho cả trình duyệt; null = không dùng. */
  proxyId: number | null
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
  /** Có tài khoản thôi được coi là đã lưu (đổi người đăng nhập). */
  onChanged(): void
  newUid(): string
}

function isRecord(v: unknown): v is BlankRecord {
  if (typeof v !== 'object' || v === null) return false
  const r = v as Partial<Record<keyof BlankRecord, unknown>>
  return (
    Number.isSafeInteger(r.id) &&
    (r.id as number) < 0 &&
    typeof r.uid === 'string' &&
    Number.isSafeInteger(r.typeId) &&
    Number.isSafeInteger(r.activePageId) &&
    Array.isArray(r.pages) &&
    Array.isArray(r.links)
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

const sha256 = (text: string): string => createHash('sha256').update(text).digest('hex')

export class BlankBrowsers {
  private readonly records: Map<number, BlankRecord>
  private lastId: number
  /** Việc chép cookie đang chạy hoặc chờ, theo trình duyệt. */
  private readonly queues = new Map<number, Promise<void>>()

  constructor(private readonly deps: BlankBrowsersDeps) {
    this.records = new Map(load(deps.read()).map((record) => [record.id, record]))
    this.lastId = Math.min(0, ...this.records.keys())
  }

  list(): BlankRecord[] {
    return [...this.records.values()]
  }

  get(id: number): BlankRecord | null {
    return this.records.get(id) ?? null
  }

  create(typeId: number): BlankRecord {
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
    const record = this.records.get(id)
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
    this.store()
  }

  state(id: number, pages: readonly BlankPage[]): BlankBrowser | null {
    const record = this.records.get(id)
    if (!record) return null
    const types = this.deps.types()
    const links = record.links.filter((link) => this.deps.accountUid(link.accountId) !== null)
    const saved: BlankBrowser['saved'] = {}
    for (const page of pages) {
      // Tab cùng loại dùng chung đăng nhập nên cùng là đã lưu; trang lạ thì chỉ tab đã bấm.
      const type = typeForUrl(types, page.url, record.typeId)
      const link = links.find((l) => (type ? l.typeId === type.id : l.pageId === page.id))
      saved[page.id] = link?.accountId ?? null
    }
    return { typeId: record.typeId, saved, proxyId: record.proxyId }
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

  /** Ghi nhận tài khoản vừa lưu và chép cookie của loại sang ngay. */
  link(id: number, pageId: number, typeId: number, accountId: number): Promise<void> {
    const record = this.records.get(id)
    if (!record) return Promise.resolve()
    const link: SavedLink = { accountId, typeId, pageId, identity: null, syncing: true }
    record.links = [...record.links.filter((l) => l.typeId !== typeId), link]
    this.store()
    return this.enqueue(id, () => this.copy(record, link))
  }

  /** Chép cookie hiện có sang mọi tài khoản đã lưu. */
  sync(id: number): Promise<void> {
    const record = this.records.get(id)
    return record ? this.enqueue(id, () => this.copyAll(record)) : Promise.resolve()
  }

  /** Tài khoản được mở riêng: chép lần cuối rồi thôi, để không đè đăng nhập mới của nó. */
  detach(accountId: number): Promise<void> {
    const jobs = this.list().flatMap((record) =>
      record.links
        .filter((link) => link.syncing && link.accountId === accountId)
        .map((link) => {
          // Lần chép cuối dùng bản chụp: `link` thôi đồng bộ từ bây giờ.
          const last = { ...link }
          link.syncing = false
          return this.enqueue(record.id, () => this.copy(record, last))
        }),
    )
    if (jobs.length > 0) this.store()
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
    this.deps.write(this.records.size === 0 ? null : JSON.stringify(this.list()))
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

  private async copy(record: BlankRecord, link: SavedLink): Promise<void> {
    if (!link.syncing) return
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
    await this.deps.mirror(uid, cookies, site)
  }
}
