// Ghép kho proxy, áp proxy, kiểm tra, nhập/xuất file cho IPC. CHỈ CLAUDE sửa file này.
import { NotFoundError, type ProxyExportResult } from '../shared/ipc-contract'
import { formatProxyLine } from '../shared/proxies'
import type {
  ProxyCheckResult,
  ProxyImportDecisions,
  ProxyImportPreview,
  ProxyImportResult,
  ProxyInput,
  ProxyServer,
} from '../shared/types'
import type { ProxiesController } from './ipc/types'
import type { ProxyManager } from './proxies'
import type { ProxyStore, ProxyWithSecret } from './proxy-store'

/** Kiểm tra tối đa bấy nhiêu proxy cùng lúc. */
export const CHECK_CONCURRENCY = 4

export interface ProxyServiceDeps {
  store: ProxyStore
  manager: Pick<ProxyManager, 'accountsChanged' | 'proxyChanged'>
  /** Trình duyệt "Trống" đang dùng các proxy vừa xóa về "không dùng proxy"; trả id (âm) của chúng. */
  dropFromBlanks(proxyIds: number[]): number[]
  /** Kết nối thử qua proxy tới dịch vụ trả IP (src/main/proxy-check.ts). */
  check(proxy: ProxyWithSecret): Promise<ProxyCheckResult>
  /** Hộp chọn file; trả nội dung hoặc null nếu hủy. Ném ValidationError nếu file quá lớn. */
  readImportFile(): Promise<string | null>
  /** Hộp lưu file rồi ghi; false nếu hủy. */
  writeExportFile(text: string): Promise<boolean>
  /**
   * Kiểm tra PIN (sai thì tính như mở khóa sai, có thời gian chờ). `null`: không dùng mã PIN, chỉ
   * đúng khi kho đang không dùng PIN (security.verifyPin).
   */
  verifyPin(pin: string | null): Promise<boolean>
  retryAfterMs(): number
  /** Người dùng hoặc AI bấm Kiểm tra mà proxy lỗi. */
  failed?(id: number): void
  /** Báo giao diện tải lại danh sách proxy. */
  publish(): void
}

export function createProxyService(deps: ProxyServiceDeps): ProxiesController {
  const { store, manager } = deps

  const checkOne = async (id: number): Promise<void> => {
    const proxy = store.withSecret(id)
    if (!proxy) return
    const result = await deps.check(proxy)
    store.recordCheck(id, result)
    if (!result.ok) deps.failed?.(id)
  }

  return {
    list: () => store.list(),
    create: (input) => {
      const created = store.create(input)
      deps.publish()
      return created
    },
    async update(id, input) {
      const updated = store.update(id, input)
      await manager.proxyChanged(id)
      deps.publish()
      return updated
    },
    revealPassword(id) {
      const proxy = store.withSecret(id)
      if (!proxy) throw new NotFoundError(`proxy ${id} not found`)
      return proxy.password === '' ? null : proxy.password
    },
    async remove(ids) {
      const known = ids.filter((id) => store.list().some((p) => p.id === id))
      const changed = [...store.remove(known), ...deps.dropFromBlanks(known)]
      await manager.accountsChanged(changed)
      deps.publish()
      return known.length
    },
    async check(ids) {
      const queue = [...new Set(ids)]
      const worker = async (): Promise<void> => {
        for (let id = queue.shift(); id !== undefined; id = queue.shift()) await checkOne(id)
      }
      await Promise.all(Array.from({ length: CHECK_CONCURRENCY }, worker))
      deps.publish()
      return store.list()
    },
    async test(input: ProxyInput, id: number | null): Promise<ProxyCheckResult> {
      let password = input.password ?? ''
      if (input.password === undefined && id !== null)
        password = store.withSecret(id)?.password ?? ''
      return deps.check({
        id: id ?? 0,
        name: input.name,
        protocol: input.protocol,
        host: input.host,
        port: input.port,
        username: input.username,
        password,
      })
    },
    previewText: (text): ProxyImportPreview => store.previewImport(text),
    async previewFile() {
      const text = await deps.readImportFile()
      return text === null ? null : store.previewImport(text)
    },
    commit(token, decisions: ProxyImportDecisions): ProxyImportResult {
      const overwritten: number[] = []
      const result = store.commitImport(token, decisions, (id) => overwritten.push(id))
      // Proxy bị ghi đè mật khẩu: tab đang dùng phải đăng nhập lại proxy.
      for (const id of overwritten) void manager.proxyChanged(id)
      deps.publish()
      return result
    },
    async exportFile(pin: string | null): Promise<ProxyExportResult> {
      if (!(await deps.verifyPin(pin)))
        return { status: 'wrongPin', retryAfterMs: deps.retryAfterMs() }
      const lines = store.exportAll().map(formatProxyLine)
      const text = [
        '# Tabby: danh sách proxy (có mật khẩu). Giữ file này cẩn thận.',
        '# Mỗi dòng: giao-thức://user:mật-khẩu@host:cổng<Tab>tên',
        ...lines,
        '',
      ].join('\n')
      const saved = await deps.writeExportFile(text)
      return saved ? { status: 'saved', count: lines.length } : { status: 'canceled' }
    },
    async accountsChanged(ids) {
      await manager.accountsChanged(ids)
      // Số tài khoản của từng proxy đã đổi.
      deps.publish()
    },
  }
}

export type { ProxyServer }
