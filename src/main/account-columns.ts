// Cột đang hiện của bảng quản lý tài khoản: một bộ chung cho cả bảng, lưu trong bảng settings.
// (Trước 0.28 mỗi loại một bộ, khóa `accountColumns.<id>`; bảng không còn chia theo loại nên bỏ qua.)
import { DEFAULT_ACCOUNT_COLUMNS, savedColumnKey } from '../shared/account-columns'
import type { AccountColumnKey } from '../shared/types'
import type { AccountColumnsController } from './ipc/types'

const KEY = 'accountColumns'

/** Chưa lưu, JSON hỏng hoặc không còn cột nào biết được thì trả cột mặc định. */
export function readAccountColumns(get: (key: string) => string | null): AccountColumnKey[] {
  const raw = get(KEY)
  if (raw !== null) {
    try {
      const value: unknown = JSON.parse(raw)
      if (Array.isArray(value)) {
        const out: AccountColumnKey[] = []
        for (const item of value) {
          const key = savedColumnKey(item)
          if (key !== null && !out.includes(key)) out.push(key)
        }
        if (out.length > 0) return out
      }
    } catch {
      // dùng mặc định
    }
  }
  return [...DEFAULT_ACCOUNT_COLUMNS]
}

/** `keys` đã qua validateAccountColumns. */
export function writeAccountColumns(
  set: (key: string, value: string) => void,
  keys: AccountColumnKey[],
): AccountColumnKey[] {
  set(KEY, JSON.stringify(keys))
  return [...keys]
}

const PROXY_ADDED_KEY = 'accountColumns.proxyAdded'
const MCP_ADDED_KEY = 'accountColumns.mcpAdded'

/** Chèn `key` sau `after` (không có thì thêm cuối) một lần, đánh dấu bằng `doneKey`. */
function addColumnOnce(
  get: (key: string) => string | null,
  set: (key: string, value: string) => void,
  doneKey: string,
  key: AccountColumnKey,
  after: AccountColumnKey,
): void {
  if (get(doneKey) !== null) return
  set(doneKey, '1')
  if (get(KEY) === null) return
  const keys = readAccountColumns(get)
  if (keys.includes(key)) return
  const at = keys.indexOf(after)
  keys.splice(at >= 0 ? at + 1 : keys.length, 0, key)
  writeAccountColumns(set, keys)
}

/**
 * Bản 0.34 thêm cột Proxy: bảng đã lưu cột riêng thì chèn cột Proxy sau "Tên đăng nhập" một lần
 * (người dùng ẩn đi sau đó thì không chèn lại).
 */
export function addProxyColumnOnce(
  get: (key: string) => string | null,
  set: (key: string, value: string) => void,
): void {
  addColumnOnce(get, set, PROXY_ADDED_KEY, 'proxy', 'username')
}

/**
 * Cột "Cho AI sử dụng (MCP)" (0.54): bảng đã lưu cột riêng thì chèn sau "Luôn chạy" một lần, như cột Proxy.
 */
export function addMcpColumnOnce(
  get: (key: string) => string | null,
  set: (key: string, value: string) => void,
): void {
  addColumnOnce(get, set, MCP_ADDED_KEY, 'mcp', 'alwaysOn')
}

/** Cột "Ngày thêm" (0.60): bảng đã lưu cột riêng thì chèn sau "RAM" một lần. */
export function addCreatedColumnOnce(
  get: (key: string) => string | null,
  set: (key: string, value: string) => void,
): void {
  addColumnOnce(get, set, 'accountColumns.createdAdded', 'createdAt', 'memory')
}

/** Ba cột theo dõi Muse (0.56): bảng đã lưu cột riêng thì chèn sau "Proxy" một lần. */
export function addMuseColumnsOnce(
  get: (key: string) => string | null,
  set: (key: string, value: string) => void,
): void {
  addColumnOnce(get, set, 'accountColumns.museQuotaAdded', 'museQuota', 'proxy')
  addColumnOnce(get, set, 'accountColumns.museVideosAdded', 'museVideos', 'museQuota')
  addColumnOnce(get, set, 'accountColumns.museTasksAdded', 'museTasks', 'museVideos')
}

/** Cột của bảng quản lý tài khoản; thêm các cột mới cho bảng đã lưu cột riêng. */
export function createAccountColumns(settings: {
  get(key: string): string | null
  set(key: string, value: string): void
}): AccountColumnsController {
  const get = (key: string): string | null => settings.get(key)
  const set = (key: string, value: string): void => settings.set(key, value)
  addProxyColumnOnce(get, set)
  addMcpColumnOnce(get, set)
  addCreatedColumnOnce(get, set)
  addMuseColumnsOnce(get, set)
  return {
    get: () => readAccountColumns(get),
    set: (keys) => writeAccountColumns(set, keys),
  }
}
