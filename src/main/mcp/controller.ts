// Bật/tắt, cổng, token của MCP server; lưu trong bảng settings. CHỈ CLAUDE sửa file này.
import { randomBytes } from 'node:crypto'
import type { Server } from 'node:http'
import type { DatabaseSync } from 'node:sqlite'
import type { McpStatus } from '../../shared/types'
import { MCP_HOST, MCP_PATH } from './server'

export const DEFAULT_MCP_PORT = 47821

const KEY_ENABLED = 'mcp.enabled'
const KEY_PORT = 'mcp.port'
/**
 * Bản chữ thường của token cho cầu nối stdio (đọc data.db, không có mã PIN). Chỉ tồn tại
 * khi app đang chạy và đã mở khóa ít nhất một lần; xóa khi thoát và khi mở app (nếu lần trước bị tắt ngang).
 */
const KEY_TOKEN = 'mcp.token'
/** Token đã mã hóa bằng kho (GĐ 2). */
const KEY_TOKEN_ENC = 'mcp.tokenEnc'
const TOKEN_AAD = 'mcp:token'

export function newToken(): string {
  return randomBytes(32).toString('base64url')
}

export class Settings {
  constructor(private readonly db: DatabaseSync) {}
  get(key: string): string | null {
    const row = this.db.prepare('SELECT value FROM settings WHERE key = ?').get(key)
    return row ? String(row.value) : null
  }
  set(key: string, value: string): void {
    this.db
      .prepare(
        'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      )
      .run(key, value)
  }
  delete(key: string): void {
    this.db.prepare('DELETE FROM settings WHERE key = ?').run(key)
  }
}

export interface McpControllerDeps {
  settings: Settings
  /** Chạy server ở cổng cho trước; token đọc qua getToken mỗi request. */
  start(port: number, getToken: () => string): Promise<Server>
  /** Lệnh chạy cầu nối stdio (`Tabby.exe --mcp-stdio`) cho Claude Desktop. */
  bridge: { command: string; args: string[] }
  /** Mã hóa token (Vault). Chỉ gọi khi đã mở khóa. */
  box: { encrypt(plain: string, aad: string): string; decrypt(blob: string, aad: string): string }
}

export class McpController {
  private server: Server | null = null
  private error: string | null = null
  /** Token đã giải mã; null khi chưa mở khóa lần nào. */
  private cached: string | null = null

  constructor(private readonly deps: McpControllerDeps) {}

  /** Bật sẵn khi chưa từng đặt (quyết định 2026-12-21); máy đã tự tắt ('0') thì giữ tắt. */
  private get enabled(): boolean {
    return this.deps.settings.get(KEY_ENABLED) !== '0'
  }
  private get port(): number {
    const n = Number(this.deps.settings.get(KEY_PORT))
    return Number.isInteger(n) && n >= 1024 && n <= 65535 ? n : DEFAULT_MCP_PORT
  }
  /** Token hiện tại, '' khi chưa mở khóa (server từ chối mọi request với token rỗng). */
  token(): string {
    return this.cached ?? ''
  }

  status(): McpStatus {
    return {
      enabled: this.enabled,
      running: this.server !== null,
      port: this.port,
      url: `http://${MCP_HOST}:${this.port}${MCP_PATH}`,
      token: this.token(),
      error: this.error,
      bridge: this.deps.bridge,
    }
  }

  /** Gọi khi app mở (đang khóa): xóa bản chữ thường còn sót nếu lần trước app bị tắt ngang. */
  init(): void {
    if (this.deps.settings.get(KEY_TOKEN_ENC) !== null) this.deps.settings.delete(KEY_TOKEN)
  }

  /**
   * Gọi sau mỗi lần mở khóa: giải mã token (lần đầu thì mã hóa token cũ của GĐ 1 hoặc tạo mới),
   * ghi bản cho cầu nối stdio, rồi chạy server nếu đã bật mà chưa chạy.
   */
  async unlocked(): Promise<McpStatus> {
    const { settings, box } = this.deps
    const enc = settings.get(KEY_TOKEN_ENC)
    let token: string
    if (enc !== null) {
      token = box.decrypt(enc, TOKEN_AAD)
    } else {
      token = settings.get(KEY_TOKEN) ?? newToken()
      settings.set(KEY_TOKEN_ENC, box.encrypt(token, TOKEN_AAD))
    }
    this.cached = token
    settings.set(KEY_TOKEN, token)
    if (this.enabled && !this.server) await this.restart()
    return this.status()
  }

  /** Khi thoát app: dừng server và xóa bản chữ thường. */
  async shutdown(): Promise<void> {
    // Xóa trước (đồng bộ): sau will-quit cơ sở dữ liệu đóng ngay, không chờ server dừng.
    this.deps.settings.delete(KEY_TOKEN)
    await this.stop()
  }

  async setEnabled(enabled: boolean): Promise<McpStatus> {
    this.deps.settings.set(KEY_ENABLED, enabled ? '1' : '0')
    if (enabled) await this.restart()
    else await this.stop()
    return this.status()
  }

  async setPort(port: number): Promise<McpStatus> {
    this.deps.settings.set(KEY_PORT, String(port))
    if (this.enabled) await this.restart()
    return this.status()
  }

  regenerateToken(): McpStatus {
    const token = newToken()
    this.deps.settings.set(KEY_TOKEN_ENC, this.deps.box.encrypt(token, TOKEN_AAD))
    this.deps.settings.set(KEY_TOKEN, token)
    this.cached = token
    return this.status()
  }

  async stop(): Promise<void> {
    const s = this.server
    this.server = null
    this.error = null
    if (s) {
      s.closeAllConnections()
      await new Promise<void>((resolve) => s.close(() => resolve()))
    }
  }

  private async restart(): Promise<void> {
    await this.stop()
    try {
      this.server = await this.deps.start(this.port, () => this.token())
    } catch (e) {
      const code = (e as NodeJS.ErrnoException).code
      this.error = code === 'EADDRINUSE' ? `port ${this.port} is in use` : (e as Error).message
    }
  }
}
