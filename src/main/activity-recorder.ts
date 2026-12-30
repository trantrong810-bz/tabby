// Ghi ai (Bạn hay AI) vừa thêm, sửa, xóa tài khoản, proxy, cookie, cho chuông thông báo.
import { AsyncLocalStorage } from 'node:async_hooks'
import type {
  ActivityAction,
  ActivityActor,
  ActivityEntry,
  ActivityField,
} from '../shared/activity'
import type { Repository } from '../shared/ipc-contract'
import type {
  Account,
  AccountSecretsPatch,
  CookieKey,
  CookieRecord,
  ProxyServer,
} from '../shared/types'
import type { CookiesController, ProxiesController } from './ipc/types'

export interface ActivityRecorderDeps {
  log: { record(entry: ActivityEntry): void }
  /** Kho gốc (không ghi nhật ký). */
  repo: Repository
}

/** Phần sửa cookie của hộp Cookie. */
export type CookieEdits = Pick<
  CookiesController,
  'save' | 'remove' | 'undoRemove' | 'importRecords' | 'importFile'
>

export interface ActivityRecorder {
  /** Mọi thay đổi trong `fn` (cả sau await) là của `actor`. Ngoài ra thì app tự làm, không ghi. */
  runAs<T>(actor: ActivityActor, fn: () => T): T
  /** Như kho gốc, có ghi nhật ký tài khoản. */
  repo: Repository
  /** Vừa lưu xong mật khẩu hoặc khóa 2FA. */
  secretsChanged(accountId: number, patch: AccountSecretsPatch): void
  /** Cookie của tài khoản vừa đổi; id âm (trình duyệt "Trống") hoặc `amount` 0 thì bỏ qua. */
  cookiesChanged(browserId: number, action: ActivityAction, amount: number): void
  /** Như `cookies`, có ghi nhật ký. */
  cookies<T extends CookieEdits>(cookies: T): T
  /** Như `proxies`, có ghi nhật ký. */
  proxies(proxies: ProxiesController): ProxiesController
}

/** Trường của tài khoản và cách so, đúng thứ tự hiện trong thông báo. */
const ACCOUNT_FIELDS: readonly [ActivityField, (a: Account) => unknown][] = [
  ['nickname', (a) => a.nickname],
  ['username', (a) => a.username],
  ['notes', (a) => a.notes],
  ['tags', (a) => JSON.stringify(a.tags)],
  ['type', (a) => a.typeId],
  ['proxy', (a) => a.proxyId],
  ['alwaysOn', (a) => a.alwaysOn],
  ['idle', (a) => `${a.sleepAfterMinutes}/${a.closeAfterMinutes}`],
  ['mcp', (a) => a.mcpEnabled],
]
const PROXY_FIELDS = ['name', 'protocol', 'host', 'port', 'username', 'notes', 'expiresOn'] as const

const byId = <T extends { id: number }>(list: readonly T[]): Map<number, T> =>
  new Map(list.map((x) => [x.id, x]))
/** Phần tử của `list` không có trong `other`. */
const missingFrom = <T extends { id: number }>(
  list: readonly T[],
  other: readonly { id: number }[],
): T[] => {
  const ids = new Set(other.map((x) => x.id))
  return list.filter((x) => !ids.has(x.id))
}

export function createActivityRecorder(deps: ActivityRecorderDeps): ActivityRecorder {
  const { repo: plain, log } = deps
  const context = new AsyncLocalStorage<ActivityActor>()

  const emit = (entry: Pick<ActivityEntry, 'kind' | 'action'> & Partial<ActivityEntry>): void => {
    const actor = context.getStore()
    if (!actor || !entry.targetIds?.length) return
    log.record({
      targetIds: [],
      name: '',
      typeName: null,
      fields: [],
      amount: null,
      ...entry,
      actor,
    })
  }

  const typeNames = (): Map<number, string> =>
    new Map([...plain.listTrash().types, ...plain.listAccountTypes()].map((t) => [t.id, t.name]))
  const accountsEntry = (accounts: readonly Account[], names: Map<number, string>) => {
    const typeIds = new Set(accounts.map((a) => a.typeId))
    return {
      targetIds: accounts.map((a) => a.id).sort((a, b) => a - b),
      name: accounts.length === 1 ? accounts[0]!.nickname : '',
      typeName: typeIds.size === 1 ? (names.get([...typeIds][0]!) ?? null) : null,
    }
  }

  /** Sửa tài khoản: chỉ ghi các tài khoản và trường đổi thật. */
  const recordUpdate = <T>(change: () => T): T => {
    if (!context.getStore()) return change()
    const before = byId(plain.listAccounts())
    const result = change()
    const fields = new Set<ActivityField>()
    const changed = plain.listAccounts().filter((after) => {
      const old = before.get(after.id)
      if (!old) return false
      const edited = ACCOUNT_FIELDS.filter(([, of]) => of(old) !== of(after))
      for (const [field] of edited) fields.add(field)
      return edited.length > 0
    })
    emit({
      kind: 'account',
      action: 'update',
      ...accountsEntry(changed, typeNames()),
      fields: ACCOUNT_FIELDS.map(([field]) => field).filter((field) => fields.has(field)),
    })
    return result
  }

  /** Vào hoặc ra khỏi Thùng rác, xóa hẳn: các tài khoản có mặt ở bên này mà không ở bên kia. */
  const recordMove = <T>(action: 'delete' | 'restore' | 'purge', change: () => T): T => {
    if (!context.getStore()) return change()
    const list = (): Account[] =>
      action === 'purge' ? plain.listTrash().accounts : plain.listAccounts()
    // Tên loại lấy trước: xóa hẳn loại thì sau đó không còn tên.
    const names = typeNames()
    const before = list()
    const result = change()
    const after = list()
    const moved = action === 'restore' ? missingFrom(after, before) : missingFrom(before, after)
    emit({ kind: 'account', action, ...accountsEntry(moved, names) })
    return result
  }

  const cookiesChanged = (browserId: number, action: ActivityAction, amount: number): void => {
    if (!context.getStore() || browserId <= 0 || amount <= 0) return
    const account = plain.listAccounts().find((a) => a.id === browserId)
    if (!account) return
    plain.touchAccounts([browserId])
    emit({ kind: 'cookie', action, ...accountsEntry([account], typeNames()), amount })
  }

  const recordProxies = (
    action: ActivityAction,
    proxies: readonly ProxyServer[],
    fields: ActivityField[] = [],
  ): void =>
    emit({
      kind: 'proxy',
      action,
      targetIds: proxies.map((p) => p.id),
      name: proxies.length === 1 ? proxies[0]!.name : '',
      fields,
    })

  return {
    runAs: (actor, fn) => context.run(actor, fn),
    repo: {
      ...plain,
      createAccount(input) {
        const account = plain.createAccount(input)
        if (context.getStore())
          emit({ kind: 'account', action: 'create', ...accountsEntry([account], typeNames()) })
        return account
      },
      updateAccount: (id, patch) => recordUpdate(() => plain.updateAccount(id, patch)),
      updateAccounts: (ids, patch) => recordUpdate(() => plain.updateAccounts(ids, patch)),
      setAccountMcp: (id, enabled) => recordUpdate(() => plain.setAccountMcp(id, enabled)),
      setAccountLifecycle: (id, patch) => recordUpdate(() => plain.setAccountLifecycle(id, patch)),
      removeAccount: (id) => recordMove('delete', () => plain.removeAccount(id)),
      removeAccounts: (ids) => recordMove('delete', () => plain.removeAccounts(ids)),
      removeAccountType: (id) => recordMove('delete', () => plain.removeAccountType(id)),
      restoreAccounts: (ids) => recordMove('restore', () => plain.restoreAccounts(ids)),
      restoreAccountType: (id) => recordMove('restore', () => plain.restoreAccountType(id)),
      purgeAccounts: (ids) => recordMove('purge', () => plain.purgeAccounts(ids)),
      purgeAccountType: (id) => recordMove('purge', () => plain.purgeAccountType(id)),
      emptyTrash: () => recordMove('purge', () => plain.emptyTrash()),
    },
    secretsChanged(accountId, patch) {
      const fields: ActivityField[] = []
      if (patch.password !== undefined) fields.push('password')
      if (patch.totpSecret !== undefined) fields.push('totp')
      if (fields.length === 0 || !context.getStore()) return
      const accounts = plain.listAccounts().filter((a) => a.id === accountId)
      emit({ kind: 'account', action: 'update', ...accountsEntry(accounts, typeNames()), fields })
    },
    cookiesChanged,
    cookies: (cookies) => ({
      ...cookies,
      async save(accountId: number, cookie: CookieRecord, original: CookieKey | null) {
        await cookies.save(accountId, cookie, original)
        cookiesChanged(accountId, original === null ? 'create' : 'update', 1)
      },
      async remove(accountId: number, keys: CookieKey[]) {
        const count = await cookies.remove(accountId, keys)
        cookiesChanged(accountId, 'delete', count)
        return count
      },
      async undoRemove(accountId: number) {
        const result = await cookies.undoRemove(accountId)
        cookiesChanged(accountId, 'restore', result.imported)
        return result
      },
      async importRecords(accountId: number, records: CookieRecord[]) {
        const result = await cookies.importRecords(accountId, records)
        cookiesChanged(accountId, 'create', result.imported)
        return result
      },
      async importFile(accountId: number) {
        const result = await cookies.importFile(accountId)
        if (result) cookiesChanged(accountId, 'create', result.imported)
        return result
      },
    }),
    proxies: (proxies) => ({
      ...proxies,
      create(input) {
        const created = proxies.create(input)
        recordProxies('create', [created])
        return created
      },
      async update(id, input) {
        const old = proxies.list().find((p) => p.id === id)
        const updated = await proxies.update(id, input)
        const fields: ActivityField[] = PROXY_FIELDS.filter((f) => old && old[f] !== updated[f])
        if (input.password !== undefined) fields.push('password')
        if (fields.length > 0) recordProxies('update', [updated], fields)
        return updated
      },
      async remove(ids) {
        const before = proxies.list()
        const count = await proxies.remove(ids)
        recordProxies('delete', missingFrom(before, proxies.list()))
        return count
      },
      commit(token, decisions) {
        const before = byId(proxies.list())
        const result = proxies.commit(token, decisions)
        const after = proxies.list()
        recordProxies(
          'create',
          after.filter((p) => !before.has(p.id)),
        )
        // Dòng trùng được chọn ghi đè: file nhập thay đăng nhập của proxy có sẵn.
        const overwritten = after.filter((p) => {
          const old = before.get(p.id)
          return old !== undefined && old.updatedAt !== p.updatedAt
        })
        recordProxies('update', overwritten, ['password'])
        return result
      },
    }),
  }
}
