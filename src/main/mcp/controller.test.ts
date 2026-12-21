import { createServer, type Server } from 'node:http'
import { describe, expect, it, vi } from 'vitest'
import { openDatabase } from '../db'
import { Vault } from '../vault'
import { DEFAULT_MCP_PORT, McpController, Settings } from './controller'

const FAST_KDF = { memory: 1024, passes: 1, parallelism: 1 }

async function unlockedVault(settings: Settings): Promise<Vault> {
  const vault = new Vault(settings, { kdf: FAST_KDF })
  await vault.setup('mat-khau-chinh')
  return vault
}

const fakeServer = (): Server => createServer()

const BRIDGE = { command: 'C:\\A\\Tabby.exe', args: ['--mcp-stdio'] }

async function setup(
  start = vi.fn<(port: number, getToken: () => string) => Promise<Server>>(() =>
    Promise.resolve(fakeServer()),
  ),
  /** Giá trị mcp.enabled lúc đầu; null = máy cài mới (chưa từng đặt). */
  enabled: '0' | '1' | null = '0',
) {
  const settings = new Settings(openDatabase(':memory:'))
  if (enabled !== null) settings.set('mcp.enabled', enabled)
  const vault = await unlockedVault(settings)
  const ctl = new McpController({ settings, start, bridge: BRIDGE, box: vault })
  ctl.init()
  await ctl.unlocked()
  return { settings, start, vault, ctl }
}

describe('McpController', () => {
  it('is on by default with a stable random token', async () => {
    const { ctl, start } = await setup(undefined, null)
    const s = ctl.status()
    expect(s).toMatchObject({ enabled: true, running: true, port: DEFAULT_MCP_PORT, error: null })
    expect(s.url).toBe(`http://127.0.0.1:${DEFAULT_MCP_PORT}/mcp`)
    expect(s.token).toMatch(/^[A-Za-z0-9_-]{43}$/)
    expect(ctl.status().token).toBe(s.token)
    expect(s.bridge).toEqual(BRIDGE)
    expect(start).toHaveBeenCalledWith(DEFAULT_MCP_PORT, expect.any(Function))
  })

  it('stays off once the user turned it off', async () => {
    const { ctl, settings, start, vault } = await setup(undefined, null)
    await ctl.setEnabled(false)
    start.mockClear()
    const again = new McpController({ settings, start, bridge: BRIDGE, box: vault })
    again.init()
    expect((await again.unlocked()).running).toBe(false)
    expect(start).not.toHaveBeenCalled()
  })

  it('starts when enabled, remembers it, and stops when disabled', async () => {
    const { ctl, settings, start, vault } = await setup()
    expect((await ctl.setEnabled(true)).running).toBe(true)
    expect(start).toHaveBeenCalledWith(DEFAULT_MCP_PORT, expect.any(Function))
    const again = new McpController({ settings, start, bridge: BRIDGE, box: vault })
    again.init()
    expect(again.status().running).toBe(false)
    expect((await again.unlocked()).running).toBe(true)
    expect((await ctl.setEnabled(false)).running).toBe(false)
  })

  it('restarts on a new port only while enabled', async () => {
    const { ctl, start } = await setup()
    expect((await ctl.setPort(5000)).running).toBe(false)
    expect(start).not.toHaveBeenCalled()
    await ctl.setEnabled(true)
    await ctl.setPort(5001)
    expect(start).toHaveBeenLastCalledWith(5001, expect.any(Function))
  })

  it('makes the old token invalid right away when regenerated', async () => {
    const { ctl, start } = await setup()
    await ctl.setEnabled(true)
    const getToken = start.mock.calls[0]![1]
    const old = getToken()
    const fresh = ctl.regenerateToken().token
    expect(fresh).not.toBe(old)
    expect(getToken()).toBe(fresh)
  })

  it('reports a busy port instead of throwing', async () => {
    const err = Object.assign(new Error('listen EADDRINUSE'), { code: 'EADDRINUSE' })
    const { ctl } = await setup(vi.fn(() => Promise.reject(err)))
    const s = await ctl.setEnabled(true)
    expect(s).toMatchObject({
      enabled: true,
      running: false,
      error: `port ${DEFAULT_MCP_PORT} is in use`,
    })
  })

  it('keeps the token encrypted at rest and a plain copy only while running', async () => {
    const settings = new Settings(openDatabase(':memory:'))
    // Dữ liệu GĐ 1: token chữ thường.
    settings.set('mcp.token', 'old-plain-token')
    const vault = await unlockedVault(settings)
    const start = vi.fn(() => Promise.resolve(fakeServer()))
    const ctl = new McpController({ settings, start, bridge: BRIDGE, box: vault })
    ctl.init()
    expect(ctl.token()).toBe('')
    await ctl.unlocked()
    // Giữ token cũ để agent không phải cấu hình lại.
    expect(ctl.token()).toBe('old-plain-token')
    const enc = settings.get('mcp.tokenEnc')!
    expect(enc).toMatch(/^v1\./)
    expect(enc).not.toContain('old-plain-token')
    expect(settings.get('mcp.token')).toBe('old-plain-token')

    await ctl.shutdown()
    expect(settings.get('mcp.token')).toBeNull()

    // Bị tắt ngang: bản chữ thường còn sót thì init() xóa.
    settings.set('mcp.token', 'old-plain-token')
    const next = new McpController({ settings, start, bridge: BRIDGE, box: vault })
    next.init()
    expect(settings.get('mcp.token')).toBeNull()
    await next.unlocked()
    expect(next.token()).toBe('old-plain-token')
  })

  it('does not start the server before the first unlock', async () => {
    const settings = new Settings(openDatabase(':memory:'))
    settings.set('mcp.enabled', '1')
    const vault = await unlockedVault(settings)
    const start = vi.fn(() => Promise.resolve(fakeServer()))
    const ctl = new McpController({ settings, start, bridge: BRIDGE, box: vault })
    ctl.init()
    expect(start).not.toHaveBeenCalled()
    await ctl.unlocked()
    expect(start).toHaveBeenCalledTimes(1)
    // Mở khóa lần nữa (sau khi khóa) không chạy lại server.
    await ctl.unlocked()
    expect(start).toHaveBeenCalledTimes(1)
  })
})
