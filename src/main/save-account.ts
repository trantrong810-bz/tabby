import { belongsToSite } from '../shared/cookies'
import { NotFoundError } from '../shared/ipc-contract'
import { nextSaveStep } from '../shared/save-steps'
import { typeSite, typesForUrl } from '../shared/type-match'
import type {
  AccountType,
  CookieRecord,
  NewAccountType,
  PageSave,
  SaveAnswers,
  SaveCheck,
  SaveResult,
  SaveSignIn,
  SaveTarget,
} from '../shared/types'
import { ValidationError } from '../shared/validation'

type SaveType = Pick<AccountType, 'id' | 'homeUrl' | 'identityCookie'>

/** Trang người dùng muốn lưu. */
export interface SavePage {
  /** Phiên của trình duyệt. */
  uid: string
  /** Địa chỉ đang xem. */
  url: string
  /** Trang thuộc tài khoản nào, có lưu được không (`BlankBrowsers.pageSaves`). */
  save: PageSave
  /** Loại của tài khoản mà trình duyệt đang mở; null với trình duyệt "Trống". */
  browserTypeId: number | null
  /** Địa chỉ các tab khác của cùng trình duyệt. */
  others: string[]
  /** Proxy của trình duyệt; null = không dùng. */
  proxyId: number | null
}

export interface SaveAccountDeps {
  /** null nếu trình duyệt hoặc trang không còn mở. */
  page(browserId: number, pageId: number): SavePage | null
  types(): SaveType[]
  /** Tài khoản chưa xóa của loại. */
  accounts(typeId: number): { id: number; uid: string }[]
  /** Đang có tab riêng (kể cả ngủ). */
  isOpen(accountId: number): boolean
  /** Trình duyệt khác đang chép cookie sang tài khoản thì chép lần cuối rồi thôi. */
  detach(accountId: number): Promise<void>
  /** Tải lại các tab đang chạy của tài khoản. */
  reload(accountId: number): void
  cookies(uid: string): Promise<CookieRecord[]>
  signIn(
    browserId: number,
    pageId: number,
    homeUrl: string,
    cookies: CookieRecord[],
  ): Promise<SaveSignIn>
  /** Chỉ chép cookie là đủ để giữ đăng nhập ở phiên khác. */
  cookiesSuffice(homeUrl: string): boolean
  createType(input: NewAccountType): SaveType
  /** Tạo tài khoản, dùng đúng proxy đã đăng nhập; trả id. */
  createAccount(typeId: number, proxyId: number | null): number
  /** Lưu tại chỗ: chép cookie của loại sang tài khoản, từ giờ và về sau. `once`: chỉ lần này. */
  link(
    browserId: number,
    pageId: number,
    typeId: number,
    accountId: number,
    once: boolean,
  ): Promise<void>
  /** Làm cookie thuộc `site` của phiên `uid` giống hệt `records`. */
  mirror(uid: string, records: CookieRecord[], site: string): Promise<void>
  /** Đổi tab tại chỗ thành của tài khoản, vẫn ở `url`; tài khoản đang mở thì tới đó và đóng trang cũ. */
  move(browserId: number, pageId: number, accountId: number, url: string): void
}

/** Giá trị cookie nhận dạng của loại trong một phiên; null nếu không có. */
function identityValue(cookies: CookieRecord[], name: string, site: string): string | null {
  const found = cookies.find(
    (c) => c.name === name && c.value !== '' && belongsToSite(c.domain, site),
  )
  return found ? found.value : null
}

interface ResolvedTarget {
  type: SaveType | null
  homeUrl: string
  newType: NewAccountType | null
}

/** Lưu một trang của trình duyệt bất kỳ thành tài khoản (ô 10 đến 23 của flow). Task 2. */
export class SaveAccount {
  private queue: Promise<void> = Promise.resolve()

  constructor(private readonly deps: SaveAccountDeps) {}

  /** Chỉ xem, không đổi gì. */
  async check(browserId: number, pageId: number, target: SaveTarget): Promise<SaveCheck> {
    const page = this.deps.page(browserId, pageId)
    if (!page) throw new NotFoundError('page')
    if (page.save.kind !== 'unsaved') throw new ValidationError('pageId', 'page is already saved')
    const resolved = this.resolveTarget(target, page)
    const cookies = await this.deps.cookies(page.uid)
    const signIn = await this.deps.signIn(browserId, pageId, resolved.homeUrl, cookies)
    const existing = resolved.type ? await this.findExisting(page, resolved.type, cookies) : null
    const move = this.moveState(page, resolved.type, resolved.homeUrl)
    return { signIn, existing, move }
  }

  /** Xem lại từ đầu rồi mới lưu; còn điều chưa hỏi thì ném ValidationError, chưa đổi gì. */
  save(
    browserId: number,
    pageId: number,
    target: SaveTarget,
    answers: SaveAnswers,
  ): Promise<SaveResult> {
    const result = this.queue.then(() => this.runSave(browserId, pageId, target, answers))
    this.queue = result.then(
      () => undefined,
      () => undefined,
    )
    return result
  }

  private resolveTarget(target: SaveTarget, page: SavePage): ResolvedTarget {
    if ('typeId' in target) {
      const type = this.deps.types().find((t) => t.id === target.typeId)
      if (!type) throw new NotFoundError('type')
      if (page.save.kind === 'unsaved') {
        const { typeIds } = page.save
        if (typeIds.length > 0 && !typeIds.includes(type.id)) {
          throw new ValidationError('typeId', 'page does not belong to this type')
        }
      }
      return { type, homeUrl: type.homeUrl, newType: null }
    }
    const newType: NewAccountType = { name: target.name, homeUrl: target.homeUrl }
    return { type: null, homeUrl: target.homeUrl, newType }
  }

  private async findExisting(
    page: SavePage,
    type: SaveType,
    cookies: CookieRecord[],
  ): Promise<SaveCheck['existing']> {
    const site = typeSite(type)
    if (type.identityCookie === '' || site === null) return null
    const value = identityValue(cookies, type.identityCookie, site)
    if (value === null) return null
    for (const account of this.deps.accounts(type.id)) {
      if (account.uid === page.uid) continue
      let list: CookieRecord[]
      try {
        list = await this.deps.cookies(account.uid)
      } catch {
        continue
      }
      if (identityValue(list, type.identityCookie, site) === value) {
        return { accountId: account.id, open: this.deps.isOpen(account.id) }
      }
    }
    return null
  }

  private moveState(page: SavePage, type: SaveType | null, homeUrl: string): SaveCheck['move'] {
    if (!type) return 'no'
    const typeId = type.id
    const otherTab = page.others.some((url) =>
      typesForUrl(this.deps.types(), url).some((t) => t.id === typeId),
    )
    if (page.browserTypeId !== typeId && !otherTab) return 'no'
    return this.deps.cookiesSuffice(homeUrl) ? 'sure' : 'warn'
  }

  private async runSave(
    browserId: number,
    pageId: number,
    target: SaveTarget,
    answers: SaveAnswers,
  ): Promise<SaveResult> {
    const check = await this.check(browserId, pageId, target)
    const step = nextSaveStep(check, answers)
    if (step !== 'save') throw new ValidationError('answers', step)
    const page = this.deps.page(browserId, pageId)
    if (!page) throw new NotFoundError('page')
    const resolved = this.resolveTarget(target, page)
    let type = resolved.type
    if (!type) {
      if (!resolved.newType) throw new ValidationError('target', 'missing new type')
      type = this.deps.createType(resolved.newType)
    }
    const accountId =
      typeof answers.account === 'number'
        ? answers.account
        : this.deps.createAccount(type.id, page.proxyId)
    // Cập nhật tài khoản đang mở (ô 14): chép một lần, tải lại các tab của nó.
    const open = check.existing?.accountId === accountId && check.existing.open
    if (typeof answers.account === 'number') await this.deps.detach(accountId)
    const site = typeSite(type)
    if (check.move === 'no' || site === null) {
      await this.deps.link(browserId, pageId, type.id, accountId, open)
      if (open) this.deps.reload(accountId)
      return { accountId, moved: false }
    }
    const account = this.deps.accounts(type.id).find((a) => a.id === accountId)
    if (!account) throw new ValidationError('answers', 'account not found')
    const session = await this.deps.cookies(page.uid)
    const records = session.filter((c) => belongsToSite(c.domain, site))
    await this.deps.mirror(account.uid, records, site)
    if (open) this.deps.reload(accountId)
    this.deps.move(browserId, pageId, accountId, page.url)
    return { accountId, moved: true }
  }
}
