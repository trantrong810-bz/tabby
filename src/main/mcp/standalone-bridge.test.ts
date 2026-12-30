// Chạy thật cầu nối đã biên dịch (native/tabby-mcp.cs) với một MCP server giả. Chỉ có trên Windows.
import { spawn, type ChildProcess } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { createServer, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { compileBridge } from '../../../scripts/build/bridge.mjs'
import { openDatabase } from '../db'
import * as bridge from './stdio-bridge'

const SOURCE = readFileSync(resolve('native/tabby-mcp.cs'), 'utf8')

describe('texts of the standalone bridge', () => {
  it.each([
    ['NoData', bridge.MSG_NO_DATA],
    ['McpOff', bridge.MSG_MCP_OFF],
    ['NotRunning', bridge.MSG_NOT_RUNNING],
    ['Locked', bridge.MSG_LOCKED],
    ['BadToken', bridge.MSG_BAD_TOKEN],
  ])('%s matches stdio-bridge.ts', (name, text) => {
    expect(SOURCE.replace(/\r\n/g, '\n')).toContain(
      `public const string ${name} =\n        ${JSON.stringify(text)};`,
    )
  })
})

type Message = {
  id?: number | string
  method?: string
  result?: Record<string, unknown>
  error?: { message: string }
}

const TOKEN = 'secret-tok'

// Mở file .exe thật nên máy CI bận có lúc quá 5 giây; `until` chờ mỗi câu trả lời tới 10 giây.
describe.runIf(process.platform === 'win32')('standalone bridge', { timeout: 30_000 }, () => {
  let built: string
  let buildDir: string
  let home: string
  let http: Server | null
  let child: ChildProcess | null
  let port: number
  let received: Message[]
  let output: string
  let messages: Message[]

  beforeAll(() => {
    buildDir = mkdtempSync(join(tmpdir(), 'bridge-exe-'))
    built = compileBridge(join(buildDir, 'tabby-mcp.exe'))
  }, 60_000)
  afterAll(() => rmSync(buildDir, { recursive: true, force: true }))

  /** Server giả giữ kiểu trả lời của app: JSON một lần, 202 cho notification, 401 khi sai mã. */
  function serve(onPort = 0): Promise<void> {
    http = createServer((req, res) => {
      let body = ''
      req.setEncoding('utf8')
      req.on('data', (c: string) => (body += c))
      req.on('end', () => {
        if (req.headers.authorization !== `Bearer ${TOKEN}`) return void res.writeHead(401).end()
        const m = JSON.parse(body) as Message
        received.push(m)
        if (m.method === 'die') return void req.socket.destroy()
        if (m.id === undefined) return void res.writeHead(202).end()
        const reply = () => {
          res.writeHead(200, { 'Content-Type': 'application/json' })
          res.end(JSON.stringify({ jsonrpc: '2.0', id: m.id, result: { echo: m.method } }))
        }
        if (m.method === 'slow') setTimeout(reply, 1500)
        else reply()
      })
    })
    return new Promise((done) => {
      http!.listen(onPort, '127.0.0.1', () => {
        port = (http!.address() as AddressInfo).port
        done()
      })
    })
  }
  function stop(): Promise<void> {
    const s = http
    http = null
    if (!s) return Promise.resolve()
    s.closeAllConnections()
    return new Promise((done) => s.close(() => done()))
  }
  function setting(key: string, value: string | null): void {
    const db = new DatabaseSync(join(home, 'data.db'))
    if (value === null) db.prepare('DELETE FROM settings WHERE key = ?').run(key)
    else db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(key, value)
    db.close()
  }
  function start(): void {
    child = spawn(join(home, 'mcp', 'tabby-mcp.exe'), [], { windowsHide: true })
    let rest = ''
    child.stdout!.setEncoding('utf8').on('data', (c: string) => {
      output += c
      const lines = (rest + c).split('\n')
      rest = lines.pop()!
      for (const line of lines) messages.push(JSON.parse(line) as Message)
    })
    child.stderr!.setEncoding('utf8').on('data', (c: string) => (output += c))
  }
  const send = (m: object): void => {
    child!.stdin!.write(`${JSON.stringify({ jsonrpc: '2.0', ...m })}\n`)
  }
  const until = async (match: (m: Message) => boolean, ms = 10_000): Promise<Message> => {
    const end = Date.now() + ms
    for (;;) {
      const found = messages.find(match)
      if (found) return found
      if (Date.now() > end) throw new Error(`no such message in: ${output}`)
      await new Promise((r) => setTimeout(r, 25))
    }
  }
  const answer = (id: number | string): Promise<Message> => until((m) => m.id === id)
  const listChanged = (m: Message): boolean => m.method === 'notifications/tools/list_changed'

  beforeEach(async () => {
    received = []
    messages = []
    output = ''
    child = null
    // Đường dẫn có dấu và khoảng trắng, như tên người dùng Windows tiếng Việt.
    home = mkdtempSync(join(tmpdir(), 'cầu nối '))
    mkdirSync(join(home, 'mcp'))
    copyFileSync(built, join(home, 'mcp', 'tabby-mcp.exe'))
    openDatabase(join(home, 'data.db')).close()
    await serve()
    setting('mcp.port', String(port))
    setting('mcp.token', TOKEN)
  })
  afterEach(async () => {
    // Không cầu nối nào được in mã truy cập, ở bất kỳ tình huống nào.
    expect(output).not.toContain(TOKEN)
    if (child && child.exitCode === null) {
      const gone = new Promise((r) => child!.once('exit', r))
      child.stdin!.end()
      await gone
    }
    await stop()
    rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 })
  })

  it('forwards requests with Unicode text and answers in parallel', async () => {
    start()
    send({ id: 1, method: 'initialize', params: { name: 'Tài khoản 🐱' } })
    expect((await answer(1)).result).toEqual({ echo: 'initialize' })
    expect(received[0]).toMatchObject({ params: { name: 'Tài khoản 🐱' } })
    send({ id: 2, method: 'slow' })
    send({ id: 'ba', method: 'fast' })
    await answer(2)
    expect(messages.map((m) => m.id)).toEqual([1, 'ba', 2])
  })

  it('survives Tabby closing: waits for it, then sends the request once', async () => {
    start()
    send({ id: 1, method: 'initialize' })
    await answer(1)
    send({ method: 'notifications/initialized' })
    send({ id: 2, method: 'tools/list' })
    await answer(2)
    await stop()
    setting('mcp.token', null)
    send({ id: 3, method: 'tools/call' })
    await new Promise((r) => setTimeout(r, 1500))
    expect(messages.some((m) => m.id === 3)).toBe(false)
    await serve(port)
    setting('mcp.token', TOKEN)
    expect((await answer(3)).result).toEqual({ echo: 'tools/call' })
    expect(received.filter((m) => m.id === 3)).toHaveLength(1)
    await until(listChanged)
  })

  it('connects while Tabby is closed and announces the tools once it opens', async () => {
    await stop()
    setting('mcp.token', null)
    start()
    send({ id: 1, method: 'initialize', params: { protocolVersion: '2025-11-25' } })
    expect((await answer(1)).result).toMatchObject({
      protocolVersion: '2025-11-25',
      capabilities: { tools: { listChanged: true } },
    })
    send({ method: 'notifications/initialized' })
    send({ id: 2, method: 'tools/list' })
    expect((await answer(2)).result).toEqual({ tools: [] })
    send({ id: 3, method: 'tools/call' })
    expect((await answer(3)).error?.message).toBe(bridge.MSG_LOCKED)
    expect(messages.some(listChanged)).toBe(false)
    await serve(port)
    setting('mcp.token', TOKEN)
    await until(listChanged)
    send({ id: 4, method: 'tools/list' })
    expect((await answer(4)).result).toEqual({ echo: 'tools/list' })
  })

  it('never repeats a request that Tabby had already received', async () => {
    start()
    send({ id: 1, method: 'initialize' })
    await answer(1)
    send({ id: 2, method: 'die' })
    expect((await answer(2)).error?.message).toMatch(/may or may not have been done/)
    expect(received.filter((m) => m.id === 2)).toHaveLength(1)
  })

  it('explains MCP being off and a rejected token', async () => {
    start()
    setting('mcp.enabled', '0')
    send({ id: 1, method: 'tools/call' })
    expect((await answer(1)).error?.message).toBe(bridge.MSG_MCP_OFF)
    setting('mcp.enabled', '1')
    setting('mcp.token', 'another')
    send({ id: 2, method: 'tools/call' })
    expect((await answer(2)).error?.message).toBe(bridge.MSG_BAD_TOKEN)
  })
})
