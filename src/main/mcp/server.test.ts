import { afterEach, describe, expect, it } from 'vitest'
import type { Server } from 'node:http'
import {
  checkRequest,
  instructionsFor,
  MCP_INSTRUCTIONS,
  newMcpServer,
  startMcpHttp,
  tokenMatches,
} from './server'

const TOKEN = 'tok-123'
const ok = (
  headers: Record<string, string>,
  extra: Partial<{ method: string; url: string }> = {},
) =>
  checkRequest(
    {
      method: 'POST',
      url: '/mcp',
      headers: { host: '127.0.0.1:47821', authorization: `Bearer ${TOKEN}`, ...headers },
      ...extra,
    },
    47821,
    TOKEN,
  )

describe('tokenMatches', () => {
  it('matches only the exact token and never an empty one', () => {
    expect(tokenMatches('abc', 'abc')).toBe(true)
    expect(tokenMatches('abd', 'abc')).toBe(false)
    expect(tokenMatches('', '')).toBe(false)
  })
})

describe('checkRequest', () => {
  it('accepts a local request with the right token', () => {
    expect(ok({})).toEqual({ ok: true })
    expect(ok({ host: 'localhost:47821' })).toEqual({ ok: true })
    expect(ok({ origin: 'http://127.0.0.1:47821' })).toEqual({ ok: true })
  })

  it('rejects a wrong or missing token', () => {
    expect(ok({ authorization: 'Bearer nope' })).toMatchObject({ ok: false, status: 401 })
    expect(ok({ authorization: '' })).toMatchObject({ ok: false, status: 401 })
    expect(ok({ authorization: TOKEN })).toMatchObject({ ok: false, status: 401 })
  })

  it('rejects foreign hosts (DNS rebinding) and foreign origins (web pages)', () => {
    expect(ok({ host: 'evil.example:47821' })).toMatchObject({ ok: false, status: 403 })
    expect(ok({ host: '127.0.0.1:1234' })).toMatchObject({ ok: false, status: 403 })
    expect(ok({ origin: 'https://www.facebook.com' })).toMatchObject({ ok: false, status: 403 })
    expect(ok({ origin: 'null' })).toMatchObject({ ok: false, status: 403 })
  })

  it('rejects other paths and methods', () => {
    expect(ok({}, { url: '/other' })).toMatchObject({ ok: false, status: 404 })
    expect(ok({}, { method: 'GET' })).toMatchObject({ ok: false, status: 405 })
  })
})

describe('startMcpHttp', () => {
  let server: Server | null = null
  afterEach(() => new Promise<void>((r) => (server ? server.close(() => r()) : r())))

  it('listens on 127.0.0.1 only and answers MCP initialize with a valid token', async () => {
    const port = 47000 + Math.floor(Math.random() * 1000)
    server = await startMcpHttp({
      port,
      getToken: () => TOKEN,
      buildServer: () => newMcpServer('0'),
    })
    expect(server.address()).toMatchObject({ address: '127.0.0.1', port })
    const init = {
      jsonrpc: '2.0',
      id: 1,
      method: 'initialize',
      params: {
        protocolVersion: '2025-06-18',
        capabilities: {},
        clientInfo: { name: 'x', version: '1' },
      },
    }
    const post = (auth: string) =>
      fetch(`http://127.0.0.1:${port}/mcp`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json, text/event-stream',
          Authorization: auth,
        },
        body: JSON.stringify(init),
      })
    expect((await post('Bearer wrong')).status).toBe(401)
    const res = await post(`Bearer ${TOKEN}`)
    expect(res.status).toBe(200)
    const result = (
      (await res.json()) as { result: { serverInfo: { name: string }; instructions: string } }
    ).result
    expect(result.serverInfo.name).toBe('tabby')
    expect(result.instructions).toBe(instructionsFor('0'))
    expect(MCP_INSTRUCTIONS).toMatch(/ai_notes/)
    expect(MCP_INSTRUCTIONS).toMatch(/never for status words/)
    expect(result.instructions).toMatch(/^Instructions for Tabby 0\. .*get_app_info/)
    // Claude Code trước 2.1.296 chỉ đọc 2.048 ký tự đầu, bản mới 4.096.
    expect(result.instructions.slice(0, 2048)).toContain('download_video')
    expect(result.instructions.length).toBeLessThanOrEqual(4096)
  })
})
