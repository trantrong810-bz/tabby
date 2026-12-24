import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { JSONRPCMessage } from '@modelcontextprotocol/sdk/types.js'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { openDatabase } from '../db'
import {
  BridgeConfigError,
  errorReply,
  isStdioBridge,
  MSG_BAD_TOKEN,
  MSG_MCP_OFF,
  MSG_LOCKED,
  MSG_NO_DATA,
  MSG_NOT_RUNNING,
  readBridgeConfig,
  runBridge,
  type BridgeConfig,
  type BridgeTransport,
} from './stdio-bridge'

const dirs: string[] = []
afterEach(() => {
  for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true })
})

function dbWith(settings: Record<string, string>): string {
  const dir = mkdtempSync(join(tmpdir(), 'bridge-'))
  dirs.push(dir)
  const path = join(dir, 'data.db')
  const db = openDatabase(path)
  for (const [k, v] of Object.entries(settings)) {
    db.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').run(k, v)
  }
  db.close()
  return path
}

describe('isStdioBridge', () => {
  it('detects the flag anywhere in argv', () => {
    expect(isStdioBridge(['Tabby.exe', '--mcp-stdio'])).toBe(true)
    expect(isStdioBridge(['electron', '.', '--user-data-dir=x', '--mcp-stdio'])).toBe(true)
    expect(isStdioBridge(['Tabby.exe'])).toBe(false)
    expect(isStdioBridge(['Tabby.exe', '--mcp-stdio=1'])).toBe(false)
  })
})

describe('readBridgeConfig', () => {
  it('reads port and token when MCP is on', () => {
    const path = dbWith({ 'mcp.enabled': '1', 'mcp.port': '5000', 'mcp.token': 'tok' })
    expect(readBridgeConfig(path)).toEqual({ url: 'http://127.0.0.1:5000/mcp', token: 'tok' })
  })
  it('falls back to the default port', () => {
    const path = dbWith({ 'mcp.enabled': '1', 'mcp.port': '80', 'mcp.token': 'tok' })
    expect(readBridgeConfig(path).url).toBe('http://127.0.0.1:47821/mcp')
  })
  it('explains a missing database', () => {
    expect(() => readBridgeConfig(join(tmpdir(), 'nope', 'data.db'))).toThrow(MSG_NO_DATA)
  })
  // Cùng quy tắc với McpController: chưa từng đặt mcp.enabled là bật, chỉ '0' mới là tắt.
  it.each<[string, Record<string, string>]>([
    ['never set', {}],
    ['on', { 'mcp.enabled': '1' }],
  ])('connects when MCP is %s and asks to open Tabby without a token', (_name, enabled) => {
    expect(readBridgeConfig(dbWith({ ...enabled, 'mcp.token': 'tok' })).token).toBe('tok')
    // GĐ 2: token chữ thường chỉ có khi app đang chạy và đã mở khóa.
    expect(() => readBridgeConfig(dbWith(enabled))).toThrow(MSG_LOCKED)
  })
  it('says MCP is off when the user turned it off, without leaking the token', () => {
    expect(() => readBridgeConfig(dbWith({ 'mcp.enabled': '0' }))).toThrow(MSG_MCP_OFF)
    const path = dbWith({ 'mcp.enabled': '0', 'mcp.token': 'secret-tok' })
    // So nguyên lỗi: đúng thông báo cố định thì không thể lẫn token.
    expect(() => readBridgeConfig(path)).toThrow(new BridgeConfigError(MSG_MCP_OFF))
  })
})

describe('errorReply', () => {
  it('answers requests only', () => {
    expect(errorReply({ jsonrpc: '2.0', id: 7, method: 'tools/list' }, 'x')).toEqual({
      jsonrpc: '2.0',
      id: 7,
      error: { code: -32000, message: 'x' },
    })
    expect(errorReply({ jsonrpc: '2.0', method: 'notifications/initialized' }, 'x')).toBeNull()
    expect(errorReply({ jsonrpc: '2.0', id: 1, result: {} }, 'x')).toBeNull()
  })
})

class FakeTransport implements BridgeTransport {
  onmessage?: (message: JSONRPCMessage) => void
  onclose?: () => void
  onerror?: (error: Error) => void
  sent: JSONRPCMessage[] = []
  closed = false
  constructor(private readonly fail?: Error) {}
  start(): Promise<void> {
    return Promise.resolve()
  }
  send(message: JSONRPCMessage): Promise<void> {
    if (this.fail) return Promise.reject(this.fail)
    this.sent.push(message)
    return Promise.resolve()
  }
  close(): Promise<void> {
    this.closed = true
    return Promise.resolve()
  }
}

const req = (id: number): JSONRPCMessage => ({ jsonrpc: '2.0', id, method: 'tools/list' })
const flush = () => new Promise((r) => setTimeout(r, 0))

function bridge(loadConfig: () => BridgeConfig, connect: (c: BridgeConfig) => FakeTransport) {
  const stdio = new FakeTransport()
  const log = vi.fn<(text: string) => void>()
  const done = runBridge({ stdio, loadConfig, connect, log })
  return { stdio, log, done }
}

describe('runBridge', () => {
  it('forwards both ways and reuses the upstream while the token is the same', async () => {
    const ups: FakeTransport[] = []
    const { stdio, done } = bridge(
      () => ({ url: 'http://127.0.0.1:1/mcp', token: 't' }),
      () => {
        const u = new FakeTransport()
        ups.push(u)
        return u
      },
    )
    stdio.onmessage!(req(1))
    stdio.onmessage!(req(2))
    await flush()
    expect(ups).toHaveLength(1)
    expect(ups[0]!.sent).toEqual([req(1), req(2)])
    ups[0]!.onmessage!({ jsonrpc: '2.0', id: 1, result: { tools: [] } })
    await flush()
    expect(stdio.sent).toEqual([{ jsonrpc: '2.0', id: 1, result: { tools: [] } }])
    stdio.onclose!()
    await done
    expect(ups[0]!.closed).toBe(true)
  })

  it('reconnects with the new token after it is regenerated', async () => {
    let token = 'a'
    const seen: string[] = []
    const { stdio } = bridge(
      () => ({ url: 'u', token }),
      (c) => {
        seen.push(c.token)
        return new FakeTransport()
      },
    )
    stdio.onmessage!(req(1))
    await flush()
    token = 'b'
    stdio.onmessage!(req(2))
    await flush()
    expect(seen).toEqual(['a', 'b'])
  })

  it('answers with a clear error when MCP is off', async () => {
    const connect = vi.fn()
    const { stdio, log } = bridge(() => {
      throw new BridgeConfigError(MSG_MCP_OFF)
    }, connect)
    stdio.onmessage!(req(3))
    stdio.onmessage!({ jsonrpc: '2.0', method: 'notifications/initialized' })
    await flush()
    expect(connect).not.toHaveBeenCalled()
    expect(stdio.sent).toEqual([
      { jsonrpc: '2.0', id: 3, error: { code: -32000, message: MSG_MCP_OFF } },
    ])
    expect(log).toHaveBeenCalledWith(expect.stringContaining(MSG_MCP_OFF))
  })

  it('maps connection failures and 401s to friendly errors that never contain the token', async () => {
    const { stdio, log } = bridge(
      () => ({ url: 'u', token: 'secret-tok' }),
      () => new FakeTransport(new Error('fetch failed: connect ECONNREFUSED 127.0.0.1:47821')),
    )
    stdio.onmessage!(req(1))
    await flush()
    expect(stdio.sent[0]).toMatchObject({ error: { message: MSG_NOT_RUNNING } })

    const b2 = bridge(
      () => ({ url: 'u', token: 'secret-tok' }),
      () => new FakeTransport(new Error('Error POSTing to endpoint (HTTP 401): unauthorized')),
    )
    b2.stdio.onmessage!(req(2))
    await flush()
    expect(b2.stdio.sent[0]).toMatchObject({ error: { message: MSG_BAD_TOKEN } })
    const output = JSON.stringify([stdio.sent, b2.stdio.sent, log.mock.calls, b2.log.mock.calls])
    expect(output).not.toContain('secret-tok')
  })
})
