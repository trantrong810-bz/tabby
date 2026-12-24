// Cầu nối `Tabby.exe --mcp-stdio`: Claude Desktop (chỉ chạy MCP kiểu stdio) nói chuyện với
// MCP server HTTP của app đang chạy trên cùng máy. CHỈ CLAUDE sửa file này (chuyển token).
//
// - Không mở cửa sổ, không đụng hồ sơ trình duyệt thật của app.
// - Token đọc từ data.db trên máy (chỉ đọc), gửi trong header Authorization tới 127.0.0.1.
//   KHÔNG BAO GIỜ in token ra stdout, stderr hay log.
// - App chưa chạy, MCP đang tắt, sai token: trả lỗi JSON-RPC rõ ràng cho từng request.
import { existsSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import type { JSONRPCMessage } from '@modelcontextprotocol/sdk/types.js'
import { MCP_HOST, MCP_PATH } from './server'

export const STDIO_FLAG = '--mcp-stdio'
const DEFAULT_PORT = 47821

export function isStdioBridge(argv: readonly string[]): boolean {
  return argv.includes(STDIO_FLAG)
}

export interface BridgeConfig {
  url: string
  token: string
}

export class BridgeConfigError extends Error {
  override name = 'BridgeConfigError'
}

export const MSG_NO_DATA =
  'Tabby has no data on this machine yet: install and open Tabby, then turn on "MCP cho AI".'
export const MSG_MCP_OFF =
  'MCP is turned off in Tabby: open Tabby → "MCP cho AI" and tick "Bật MCP server".'
export const MSG_NOT_RUNNING =
  'Tabby is not running (or its MCP server is not listening): open Tabby and keep it running.'
export const MSG_LOCKED =
  'Tabby is not running or has not been unlocked yet: open Tabby and enter your PIN.'
export const MSG_BAD_TOKEN =
  'Tabby rejected the bridge (the token changed or the port is used by another program): open Tabby → "MCP cho AI" and check the server state.'

/** Đọc cổng và token từ bảng settings (chỉ đọc). Ném BridgeConfigError với thông báo cho người dùng. */
export function readBridgeConfig(dbPath: string): BridgeConfig {
  if (!existsSync(dbPath)) throw new BridgeConfigError(MSG_NO_DATA)
  let db: DatabaseSync
  try {
    db = new DatabaseSync(dbPath, { readOnly: true })
  } catch {
    throw new BridgeConfigError(MSG_NO_DATA)
  }
  try {
    const get = (key: string): string | null => {
      try {
        const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key)
        return row ? String(row.value) : null
      } catch {
        return null
      }
    }
    // Giống McpController.enabled: chưa từng đặt là bật sẵn, chỉ '0' mới là tắt.
    if (get('mcp.enabled') === '0') throw new BridgeConfigError(MSG_MCP_OFF)
    // Token chữ thường chỉ có khi app đang chạy và đã mở khóa (GĐ 2: token lưu mã hóa).
    const token = get('mcp.token')
    if (!token) throw new BridgeConfigError(MSG_LOCKED)
    const n = Number(get('mcp.port'))
    const port = Number.isInteger(n) && n >= 1024 && n <= 65535 ? n : DEFAULT_PORT
    return { url: `http://${MCP_HOST}:${port}${MCP_PATH}`, token }
  } finally {
    db.close()
  }
}

/** Lỗi JSON-RPC trả cho một request; notification/response thì không trả gì. */
export function errorReply(message: JSONRPCMessage, text: string): JSONRPCMessage | null {
  if (!('method' in message) || !('id' in message)) return null
  return { jsonrpc: '2.0', id: message.id, error: { code: -32000, message: text } }
}

/** Phần transport mà cầu nối dùng (StdioServerTransport / StreamableHTTPClientTransport của SDK). */
export interface BridgeTransport {
  onmessage?: (message: JSONRPCMessage) => void
  onclose?: () => void
  onerror?: (error: Error) => void
  start(): Promise<void>
  send(message: JSONRPCMessage): Promise<void>
  close(): Promise<void>
}

export interface BridgeDeps {
  stdio: BridgeTransport
  /** Đọc cấu hình mới nhất (app có thể mở sau cầu nối, hoặc người dùng tạo token mới). */
  loadConfig(): BridgeConfig
  connect(config: BridgeConfig): BridgeTransport
  /** Ghi ra stderr. Không bao giờ truyền token vào đây. */
  log(text: string): void
}

function friendly(error: unknown): string {
  const text = error instanceof Error ? error.message : String(error)
  if (/\b401\b|\b403\b|unauthori[sz]ed|forbidden/i.test(text)) return MSG_BAD_TOKEN
  return MSG_NOT_RUNNING
}

/** Chuyển tiếp hai chiều. Trả Promise xong khi stdin đóng. */
export async function runBridge(deps: BridgeDeps): Promise<void> {
  let upstream: BridgeTransport | null = null
  let upstreamToken: string | null = null

  const dropUpstream = (): void => {
    const u = upstream
    upstream = null
    upstreamToken = null
    if (u) void u.close().catch(() => undefined)
  }

  const ensureUpstream = async (): Promise<BridgeTransport> => {
    const config = deps.loadConfig()
    if (upstream && upstreamToken === config.token) return upstream
    dropUpstream()
    const u = deps.connect(config)
    u.onmessage = (m) => {
      void deps.stdio.send(m).catch(() => undefined)
    }
    u.onerror = (e) => deps.log(`[tabby bridge] upstream error: ${friendly(e)}`)
    u.onclose = () => {
      if (upstream === u) {
        upstream = null
        upstreamToken = null
      }
    }
    await u.start()
    upstream = u
    upstreamToken = config.token
    return u
  }

  const forward = async (message: JSONRPCMessage): Promise<void> => {
    let text: string
    try {
      const u = await ensureUpstream()
      await u.send(message)
      return
    } catch (error) {
      text = error instanceof BridgeConfigError ? error.message : friendly(error)
      dropUpstream()
    }
    deps.log(`[tabby bridge] ${text}`)
    const reply = errorReply(message, text)
    if (reply) await deps.stdio.send(reply).catch(() => undefined)
  }

  // Giữ thứ tự: request sau chỉ gửi khi request trước đã chuyển đi.
  let queue = Promise.resolve()
  await new Promise<void>((resolve) => {
    deps.stdio.onmessage = (message) => {
      queue = queue.then(() => forward(message))
    }
    deps.stdio.onclose = () => {
      void queue.then(() => {
        dropUpstream()
        resolve()
      })
    }
    deps.stdio.onerror = (e) => deps.log(`[tabby bridge] stdin error: ${e.message}`)
    void deps.stdio.start()
  })
}
