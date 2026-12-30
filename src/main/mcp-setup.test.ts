import { describe, expect, it, vi } from 'vitest'
import type { ToolDeps } from './mcp/tools'

const fake = vi.hoisted(
  (): {
    toolDeps: unknown
    start: null | ((port: number, token: () => string) => unknown)
    answer: number
  } => ({ toolDeps: null, start: null, answer: 1 }),
)
vi.mock('electron', () => ({
  app: { isPackaged: false, getVersion: () => '1.2.3' },
  dialog: { showMessageBox: () => Promise.resolve({ response: fake.answer }) },
}))
vi.mock('./mcp/controller', () => ({
  McpController: class {
    constructor(deps: { start: never }) {
      fake.start = deps.start
    }
  },
}))
vi.mock('./mcp/server', () => ({
  newMcpServer: () => ({}),
  startMcpHttp: (o: { buildServer(client: string): unknown }) => o.buildServer('c'),
}))
vi.mock('./mcp/stdio-main', () => ({ bridgeCommand: () => ({}) }))
vi.mock('./mcp/tools', () => ({
  registerTools: (_: unknown, deps: unknown) => {
    fake.toolDeps = deps
  },
}))
const { setupMcp } = await import('./mcp-setup')
const { openDatabase } = await import('./db')

function create() {
  const editor = {
    list: vi.fn(() => Promise.resolve(['a', 'b'])),
    remove: vi.fn(() => Promise.resolve(2)),
    importRecords: vi.fn(() => Promise.resolve({ imported: 1 })),
    forgetRemoved: vi.fn(),
  }
  const recorder = { cookiesChanged: vi.fn(), secretsChanged: vi.fn(), runAs: vi.fn() }
  const accountsChanged = vi.fn(() => Promise.resolve())
  const accountChanged = vi.fn()
  const state = { unlocked: true }
  setupMcp({
    win: { isDestroyed: () => false, isMinimized: () => false, focus: vi.fn() },
    db: openDatabase(':memory:'),
    repo: { updateAccounts: (ids: number[]) => ids.map((id) => ({ id })) },
    browsers: { uidOf: () => 'uid' },
    editor,
    recorder,
    security: { isUnlocked: () => state.unlocked, setSecrets: vi.fn() },
    proxies: { accountsChanged },
    lifecycle: { accountChanged },
    downloads: { list: () => [] },
    updateState: () => null,
  } as never)
  fake.start!(1, () => 't')
  return {
    deps: fake.toolDeps as ToolDeps,
    editor,
    recorder,
    accountsChanged,
    accountChanged,
    state,
  }
}

describe('setupMcp', () => {
  it('blocks every tool while the app is locked', () => {
    const { deps, state } = create()
    expect(deps.isLocked()).toBe(false)
    state.unlocked = false
    expect(deps.isLocked()).toBe(true)
  })

  it('asks the person before a step that cannot be undone', async () => {
    const { deps } = create()
    fake.answer = 1
    expect(await deps.approve('x')).toBe('allowed')
    fake.answer = 0
    expect(await deps.approve('x')).not.toBe('allowed')
  })

  it('clears cookies without leaving them to undo, and logs it', async () => {
    const { deps, editor, recorder } = create()
    expect(await deps.manage.clearCookies(3)).toBe(2)
    expect(editor.remove).toHaveBeenCalledWith('uid', ['a', 'b'])
    expect(editor.forgetRemoved).toHaveBeenCalled()
    expect(recorder.cookiesChanged).toHaveBeenCalledWith(3, 'delete', 2)
  })

  it('applies a proxy change to open tabs only when the proxy changed', () => {
    const { deps, accountsChanged, accountChanged } = create()
    deps.manage.updateAccounts([1, 2], { alwaysOn: true })
    expect(accountChanged).toHaveBeenCalledTimes(2)
    expect(accountsChanged).not.toHaveBeenCalled()
    deps.manage.updateAccounts([1, 2], { proxyId: null })
    expect(accountsChanged).toHaveBeenCalledWith([1, 2])
  })
})
