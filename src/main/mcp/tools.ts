// Danh sách tool MCP, chạy tool và ghi nhật ký. Mỗi vùng một file `*-tools.ts`. CHỈ CLAUDE sửa file này.
// Không tool nào trả cookie, phiên, uid/partition, tên đăng nhập hay mật khẩu.
import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { ACCOUNT_TOOLS, CATALOG_TOOLS, TYPE_TOOLS } from './account-tools'
import { APP_TOOLS, METRICS_TOOLS } from './app-tools'
import type { AuditRecord } from './audit'
import { BROWSER_TOOLS } from './browser-tools'
import { DOWNLOAD_CONTROL_TOOLS, DOWNLOAD_TOOLS } from './download-tools'
import { HISTORY_TOOLS } from './history-tools'
import { MUSE_TOOLS } from './muse-tools'
import { PAGE_TOOLS } from './page-tools'
import { PROXY_TOOLS } from './proxy-tools'
import { DeniedError, hideUsernames, type ToolDef, type ToolDeps, touchedBrowsers } from './scope'
import { TAB_PAGE_TOOLS, TAB_TOOLS } from './tab-tools'
import { TRASH_TOOLS } from './trash-tools'

export { visibleScope, type ToolDeps } from './scope'

export const LOCKED_MESSAGE = 'Tabby is locked. Ask the user to unlock the app, then try again.'

/** Thứ tự này là thứ tự AI thấy. */
export const TOOLS: ToolDef[] = [
  ...CATALOG_TOOLS,
  ...TAB_TOOLS,
  ...PAGE_TOOLS,
  ...DOWNLOAD_TOOLS,
  ...METRICS_TOOLS,
  ...TAB_PAGE_TOOLS,
  ...BROWSER_TOOLS,
  ...TYPE_TOOLS,
  ...ACCOUNT_TOOLS,
  ...TRASH_TOOLS,
  ...PROXY_TOOLS,
  ...DOWNLOAD_CONTROL_TOOLS,
  ...APP_TOOLS,
  ...MUSE_TOOLS,
  ...HISTORY_TOOLS,
]

type CallResult = {
  content: ({ type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string })[]
  isError?: boolean
}

/** Tool đổi dữ liệu loại/tài khoản: chạy xong thì báo giao diện tải lại. */
export const DATA_TOOLS = new Set([
  'create_account_type',
  'create_account',
  'update_account',
  'delete_account',
  'delete_account_type',
  'save_browser_account',
  'update_account_type',
  'reorder_account_types',
  'update_accounts',
  'delete_accounts',
  'set_account_secrets',
  'import_cookies',
  'clear_cookies',
  'restore_from_trash',
  'delete_forever',
  'delete_proxies',
  'set_proxy',
])

/** Chạy một tool, ghi nhật ký (ok / denied / error) và trả kết quả dạng MCP. */
export async function callTool(
  tool: ToolDef,
  args: Record<string, unknown>,
  deps: ToolDeps,
  audit: (r: AuditRecord) => void,
  client: string | null,
  onDataChanged: () => void = () => undefined,
): Promise<CallResult> {
  try {
    if (deps.isLocked()) throw new Error(LOCKED_MESSAGE)
    const value = await deps.activity.guard(touchedBrowsers(tool.name, args, deps), () =>
      deps.history.asAi(() => tool.run(args, deps)),
    )
    audit({ client, tool: tool.name, args, result: 'ok' })
    if (DATA_TOOLS.has(tool.name)) onDataChanged()
    // Tính sau khi chạy, để có cả tài khoản vừa tạo. Ảnh không đi qua bước che.
    const hide = hideUsernames(deps)
    if (value && typeof value === 'object' && 'image' in value && typeof value.image === 'string') {
      const { image, ...rest } = value as Record<string, unknown> & { image: string }
      const picture = { type: 'image' as const, data: image, mimeType: 'image/jpeg' }
      if (Object.keys(rest).length === 0) return { content: [picture] }
      return { content: [{ type: 'text', text: JSON.stringify(hide(rest), null, 2) }, picture] }
    }
    return { content: [{ type: 'text', text: JSON.stringify(hide(value), null, 2) }] }
  } catch (e) {
    const err = e as Error
    const denied = err instanceof DeniedError
    audit({ client, tool: tool.name, args, result: denied ? 'denied' : `error: ${err.message}` })
    const message = String(hideUsernames(deps)(err.message))
    return {
      content: [{ type: 'text', text: denied ? `Denied: ${message}` : `Error: ${message}` }],
      isError: true,
    }
  }
}

export function registerTools(
  server: McpServer,
  deps: ToolDeps,
  audit: (r: AuditRecord) => void,
  client: string | null,
  onDataChanged: () => void = () => undefined,
): void {
  for (const tool of TOOLS) {
    server.registerTool(
      tool.name,
      { description: tool.description, inputSchema: tool.input },
      (args: Record<string, unknown>) => callTool(tool, args, deps, audit, client, onDataChanged),
    )
  }
}
