import { describe, expect, it, vi } from 'vitest'
import { openDatabase } from '../db'
import { createRepository } from '../repository'
import type { ApprovalResult } from './approval'
import type { AuditRecord } from './audit'
import { callTool, DATA_TOOLS, MAX_PAGE_TEXT, TOOLS, type ToolDeps, visibleScope } from './tools'

function setup(answer: ApprovalResult = 'allowed') {
  const repo = createRepository(openDatabase(':memory:'))
  const fb = repo.createAccountType({
    name: 'Facebook',
    homeUrl: 'https://www.facebook.com/',
    color: null,
  })
  const muse = repo.createAccountType({ name: 'muse', homeUrl: 'https://muse.ai/', color: null })
  repo.setAccountTypeMcp(fb.id, true)
  const a1 = repo.createAccount({ typeId: fb.id, label: 'FB 1', username: 'a@x.vn' })
  const a2 = repo.createAccount({ typeId: fb.id, label: 'FB 2', username: null })
  const m1 = repo.createAccount({ typeId: muse.id, label: 'Muse 1', username: null })
  repo.setAccountMcp(a2.id, false)
  const open = new Set<number>([a1.id, a2.id, m1.id])
  const tabOpen = vi.fn((id: number) => void open.add(id))
  const readText = vi.fn(() =>
    Promise.resolve({ url: 'https://x/', title: 'T', text: 'a'.repeat(MAX_PAGE_TEXT + 5) }),
  )
  const approve = vi.fn(() => Promise.resolve(answer))
  const locked = { value: false }
  const deps: ToolDeps = {
    repo,
    tabs: {
      snapshot: () => ({
        activeId: m1.id,
        tabs: [...open].map((id) => ({
          id,
          status: 'running' as const,
          url: 'https://x/',
          title: 't',
          loading: false,
          canGoBack: false,
          canGoForward: false,
          pages: [],
          activePageId: 0,
          zoom: 1,
        })),
      }),
      open: tabOpen,
      activate: vi.fn(),
      close: vi.fn((id: number) => void open.delete(id)),
      closeMany: vi.fn(),
      navigate: vi.fn(),
      has: (id: number) => open.has(id),
    },
    readText,
    screenshot: vi.fn(() => Promise.resolve('iVBOR')),
    metrics: () => null,
    approve,
    isLocked: () => locked.value,
  }
  const audit: AuditRecord[] = []
  const changed = vi.fn()
  const run = async (name: string, args: Record<string, unknown> = {}) => {
    const tool = TOOLS.find((t) => t.name === name)!
    const res = await callTool(tool, args, deps, (r) => audit.push(r), 'test-agent', changed)
    const first = res.content[0]!
    const text = first.type === 'text' ? first.text : ''
    return { res, text, json: () => JSON.parse(text) as unknown }
  }
  return {
    repo,
    deps,
    audit,
    changed,
    run,
    fb,
    muse,
    a1,
    a2,
    m1,
    tabOpen,
    readText,
    approve,
    locked,
  }
}

describe('visibleScope', () => {
  it('shows only enabled types and their accounts not switched off', () => {
    const { repo, a1, fb } = setup()
    const scope = visibleScope(repo)
    expect(scope.types.map((t) => t.id)).toEqual([fb.id])
    expect(scope.accounts.map((a) => a.id)).toEqual([a1.id])
  })
})

describe('MCP tools', () => {
  it('refuse every tool while the app is locked, and log it', async () => {
    const { run, locked, audit, tabOpen, a1 } = setup()
    locked.value = true
    const r = await run('open_account_tab', { account_id: a1.id })
    expect(r.res.isError).toBe(true)
    expect(r.text).toMatch(/locked/)
    expect(tabOpen).not.toHaveBeenCalled()
    expect(audit.at(-1)?.result).toMatch(/^error: Tabby is locked/)
    expect((await run('list_account_types')).res.isError).toBe(true)
    locked.value = false
    expect((await run('list_account_types')).res.isError).toBeUndefined()
  })

  it('never return notes, tags or secret flags', async () => {
    const { run, repo, a1 } = setup()
    repo.updateAccount(a1.id, { notes: 'ghi chú riêng', tags: ['vip'] })
    const text = (await run('list_accounts')).text
    expect(text).not.toMatch(/ghi chú|vip|notes|tags|hasPassword|hasTotp/)
  })

  it('list only visible accounts, without uid, cookies or internal flags', async () => {
    const { run, a1 } = setup()
    const { json } = await run('list_accounts')
    expect(json()).toEqual([
      {
        id: a1.id,
        type_id: a1.typeId,
        name: `#${a1.id} (FB 1) - a@x.vn`,
        label: 'FB 1',
        username: 'a@x.vn',
      },
    ])
    const types = (await run('list_account_types')).json()
    expect(JSON.stringify(types)).not.toMatch(/uid|mcp|cookie/i)
  })

  it('treat hidden accounts as not found for every account tool', async () => {
    const { run, a2, m1, tabOpen, readText, approve } = setup()
    for (const name of [
      'open_account_tab',
      'switch_tab',
      'close_tab',
      'get_tab_text',
      'delete_account',
    ]) {
      for (const id of [a2.id, m1.id, 999]) {
        const { res, text } = await run(name, { account_id: id })
        expect(res.isError).toBe(true)
        expect(text).toMatch(/not found/)
      }
    }
    expect(tabOpen).not.toHaveBeenCalled()
    expect(readText).not.toHaveBeenCalled()
    expect(approve).not.toHaveBeenCalled()
  })

  it('hide tabs and RAM of hidden accounts', async () => {
    const { run, a1 } = setup()
    const tabs = (await run('list_tabs')).json() as {
      active_account_id: unknown
      tabs: { account_id: number }[]
    }
    expect(tabs.tabs.map((t) => t.account_id)).toEqual([a1.id])
    expect(tabs.active_account_id).toBeNull()
    const found = (await run('search_accounts', { query: 'muse' })).json()
    expect(found).toEqual([])
  })

  it('mark page text as untrusted and cap its size', async () => {
    const { run, a1 } = setup()
    const page = (await run('get_tab_text', { account_id: a1.id })).json() as Record<
      string,
      unknown
    >
    expect(page.note).toMatch(/Untrusted/)
    expect(page.truncated).toBe(true)
    expect(String(page.page_text)).toHaveLength(MAX_PAGE_TEXT)
    const small = (
      await run('get_tab_text', { account_id: a1.id, max_chars: 100 })
    ).json() as Record<string, unknown>
    expect(String(small.page_text)).toHaveLength(100)
  })

  it('delete only after approval and log a denial', async () => {
    const ok = setup('allowed')
    await ok.run('delete_account', { account_id: ok.a1.id })
    expect(ok.repo.listAccounts().map((a) => a.id)).not.toContain(ok.a1.id)
    expect(ok.changed).toHaveBeenCalled()

    for (const answer of ['denied', 'timeout'] as const) {
      const no = setup(answer)
      const { res, text } = await no.run('delete_account', { account_id: no.a1.id })
      expect(res.isError).toBe(true)
      expect(text).toMatch(/^Denied/)
      expect(no.repo.listAccounts().map((a) => a.id)).toContain(no.a1.id)
      expect(no.audit.at(-1)).toMatchObject({ tool: 'delete_account', result: 'denied' })
      expect(no.changed).not.toHaveBeenCalled()
    }
  })

  it('create an account type that is visible to MCP and accounts only in visible types', async () => {
    const { run, muse, changed } = setup()
    const t = (
      await run('create_account_type', { name: 'Zalo', home_url: 'https://chat.zalo.me/' })
    ).json() as { id: number }
    const acc = (await run('create_account', { type_id: t.id, label: 'Z1' })).json()
    expect(acc).toMatchObject({ type_id: t.id, label: 'Z1' })
    expect((await run('create_account', { type_id: muse.id, label: 'x' })).res.isError).toBe(true)
    expect(changed).toHaveBeenCalledTimes(2)
  })

  it('reject bad input through the shared validators', async () => {
    const { run, a1 } = setup()
    expect(
      (await run('navigate_tab', { account_id: a1.id, url: 'file:///C:/x' })).res.isError,
    ).toBe(true)
    expect(
      (await run('create_account_type', { name: 'x', home_url: 'javascript:alert(1)' })).res
        .isError,
    ).toBe(true)
  })

  it('audit every call with the client name', async () => {
    const { run, audit, a1 } = setup()
    await run('list_accounts')
    await run('close_tab', { account_id: 999 })
    await run('update_account', { account_id: a1.id, label: 'Mới' })
    expect(audit.map((r) => [r.tool, r.result.split(':')[0], r.client])).toEqual([
      ['list_accounts', 'ok', 'test-agent'],
      ['close_tab', 'error', 'test-agent'],
      ['update_account', 'ok', 'test-agent'],
    ])
  })

  it('return screenshots as images', async () => {
    const { run, a1 } = setup()
    const { res } = await run('get_tab_screenshot', { account_id: a1.id })
    expect(res.content[0]).toEqual({ type: 'image', data: 'iVBOR', mimeType: 'image/png' })
  })

  it('have no tool that reads cookies, passwords or sessions', () => {
    const names = TOOLS.map((t) => t.name).join(' ')
    expect(names).not.toMatch(/cookie|password|session|storage|eval|script/i)
    expect([...DATA_TOOLS].every((n) => TOOLS.some((t) => t.name === n))).toBe(true)
  })
})
