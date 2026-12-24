import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import type { DownloadEntry } from '../../shared/types'
import { openDatabase } from '../db'
import { createRepository } from '../repository'
import type { ApprovalResult } from './approval'
import type { AuditRecord } from './audit'
import { callTool, DATA_TOOLS, MAX_PAGE_TEXT, TOOLS, type ToolDeps, visibleScope } from './tools'

function setup(answer: ApprovalResult = 'allowed') {
  const repo = createRepository(openDatabase(':memory:'))
  // Loại có sẵn (Muse bật sẵn cho AI từ migration 14) không tính trong các test này.
  for (const t of repo.listAccountTypes()) repo.setAccountTypeMcp(t.id, false)
  const fb = repo.createAccountType({
    name: 'Facebook',
    homeUrl: 'https://www.facebook.com/',
    color: null,
  })
  const muse = repo.createAccountType({ name: 'muse', homeUrl: 'https://muse.ai/', color: null })
  repo.setAccountTypeMcp(fb.id, true)
  const a1 = repo.createAccount({ typeId: fb.id, nickname: 'FB 1', username: 'a@x.vn' })
  const a2 = repo.createAccount({ typeId: fb.id, nickname: 'FB 2', username: null })
  const m1 = repo.createAccount({ typeId: muse.id, nickname: 'Muse 1', username: null })
  repo.setAccountMcp(a2.id, false)
  const open = new Set<number>([a1.id, a2.id, m1.id])
  const tabOpen = vi.fn((id: number) => void open.add(id))
  const readText = vi.fn(() =>
    Promise.resolve({ url: 'https://x/', title: 'T', text: 'a'.repeat(MAX_PAGE_TEXT + 5) }),
  )
  const approve = vi.fn(() => Promise.resolve(answer))
  const locked = { value: false }
  const page = {
    snapshot: vi.fn(() =>
      Promise.resolve({
        url: 'https://x/',
        title: 'T',
        total: 2,
        elements: [{ ref: 0, role: 'button', name: 'Generate', in_view: true }],
      }),
    ),
    click: vi.fn(() => Promise.resolve({ coveredBy: null as string | null })),
    type: vi.fn(() => Promise.resolve(3)),
    press: vi.fn(() => Promise.resolve()),
    scroll: vi.fn(() => Promise.resolve()),
    waitForText: vi.fn(() => Promise.resolve({ found: true, waitedMs: 1200 })),
    upload: vi.fn(() => Promise.resolve(['1_a.png'])),
    find: vi.fn(() =>
      Promise.resolve({
        url: 'https://x/',
        title: 'T',
        total: 1,
        elements: [{ ref: 0, role: 'video', name: '', in_view: true, src: 'https://cdn/v.mp4' }],
      }),
    ),
    waitForElement: vi.fn(() =>
      Promise.resolve({
        found: true,
        waitedMs: 500,
        elements: [{ ref: 0, role: 'video', name: '', in_view: true, src: 'https://cdn/v.mp4' }],
      }),
    ),
    waitForLoad: vi.fn(() =>
      Promise.resolve({ loaded: true, waitedMs: 700, url: 'https://muse.ai/', title: 'Muse' }),
    ),
  }
  const ensureRunning = vi.fn((id: number) => void open.add(id))
  const touch = vi.fn()
  const navigate = vi.fn()
  const screenshot = vi.fn((_id: number, size: 'full' | 'small') =>
    Promise.resolve(size === 'full' ? 'FULLJPEG' : 'SMALLJPEG'),
  )
  const downloadList: DownloadEntry[] = []
  const clock = { t: Date.parse('2026-12-21T10:00:00Z') }
  const deps: ToolDeps = {
    repo,
    tabs: {
      snapshot: () => ({
        activeId: m1.id,
        tabs: [...open].map((id) => ({
          id,
          blank: null,
          status: 'running' as const,
          url: 'https://x/',
          title: 't',
          loading: false,
          canGoBack: false,
          canGoForward: false,
          pages: [],
          activePageId: 0,
          slot: 1,
          zoom: 1,
        })),
      }),
      open: tabOpen,
      activate: vi.fn(),
      close: vi.fn((id: number) => void open.delete(id)),
      closeMany: vi.fn(),
      navigate,
      has: (id: number) => open.has(id),
      ensureRunning,
      touch,
    },
    readText,
    screenshot,
    metrics: () => null,
    approve,
    isLocked: () => locked.value,
    page,
    downloads: () => downloadList,
    now: () => clock.t,
    sleep: (ms) => {
      clock.t += ms
      return Promise.resolve()
    },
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
    page,
    downloadList,
    clock,
    ensureRunning,
    touch,
    navigate,
    screenshot,
  }
}

function download(id: number, accountId: number | null, patch: Partial<DownloadEntry> = {}) {
  return {
    id,
    accountId,
    accountLabel: '',
    fileName: `${accountId}_v${id}.mp4`,
    path: `C:\\Users\\u\\Downloads\\Tabby\\${accountId}_v${id}.mp4`,
    host: 'muse.ai',
    state: 'completed' as const,
    receivedBytes: 10,
    totalBytes: 10,
    startedAt: '2026-12-21T09:59:30.000Z',
    endedAt: '2026-12-21T09:59:40.000Z',
    dangerous: false,
    canResume: false,
    ...patch,
  } as DownloadEntry
}

const PAGE_TOOLS = [
  'get_page_elements',
  'click_element',
  'type_text',
  'press_key',
  'scroll_page',
  'wait_for_text',
  'upload_file',
  'find_element',
  'wait_for_element',
  'run_actions',
]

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
        nickname: 'FB 1',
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
    const acc = (await run('create_account', { type_id: t.id, nickname: 'Z1' })).json()
    expect(acc).toMatchObject({ type_id: t.id, nickname: 'Z1' })
    expect((await run('create_account', { type_id: muse.id, nickname: 'x' })).res.isError).toBe(
      true,
    )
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
    await run('update_account', { account_id: a1.id, nickname: 'Mới' })
    expect(audit.map((r) => [r.tool, r.result.split(':')[0], r.client])).toEqual([
      ['list_accounts', 'ok', 'test-agent'],
      ['close_tab', 'error', 'test-agent'],
      ['update_account', 'ok', 'test-agent'],
    ])
  })

  it('return screenshots as JPEG images, also of hidden tabs', async () => {
    const { run, a1, screenshot } = setup()
    const { res } = await run('get_tab_screenshot', { account_id: a1.id })
    expect(res.content).toEqual([{ type: 'image', data: 'FULLJPEG', mimeType: 'image/jpeg' }])
    expect(screenshot).toHaveBeenCalledWith(a1.id, 'full')
  })

  it('return a small screenshot after an action, and the action still succeeds when capture fails', async () => {
    const { run, repo, fb, a1, screenshot, clock } = setup()
    repo.setAccountTypePageControl(fb.id, true)
    const t0 = clock.t
    const { res } = await run('click_element', { account_id: a1.id, ref: 0 })
    expect(res.content).toEqual([
      { type: 'text', text: JSON.stringify({ clicked: 0 }, null, 2) },
      { type: 'image', data: 'SMALLJPEG', mimeType: 'image/jpeg' },
    ])
    expect(clock.t - t0).toBe(300)
    screenshot.mockRejectedValueOnce(new Error('could not capture the tab'))
    const failed = await run('press_key', { account_id: a1.id, key: 'Enter' })
    expect(failed.res.isError).toBeUndefined()
    expect(failed.json()).toEqual({
      pressed: 'Enter',
      screenshot_error: 'could not capture the tab',
    })
    const plain = await run('scroll_page', {
      account_id: a1.id,
      direction: 'down',
      screenshot: false,
    })
    expect(plain.res.content).toHaveLength(1)
  })

  it('open a tab in the background, wait for it to load and give the AI notes of its type', async () => {
    const { run, repo, fb, a1, ensureRunning, page, tabOpen } = setup()
    repo.setAccountTypeAiNotes(fb.id, 'Bấm Messenger để đọc tin.')
    const r = await run('open_account_tab', { account_id: a1.id, background: true })
    expect(ensureRunning).toHaveBeenCalledWith(a1.id)
    expect(tabOpen).not.toHaveBeenCalled()
    expect(page.waitForLoad).toHaveBeenCalledWith(a1.id, 30_000)
    expect(r.json()).toEqual({
      opened: a1.id,
      loaded: true,
      url: 'https://muse.ai/',
      title: 'Muse',
      ai_notes: 'Bấm Messenger để đọc tin.',
    })
    await run('open_account_tab', { account_id: a1.id, wait: false })
    expect(tabOpen).toHaveBeenCalledWith(a1.id)
    expect(page.waitForLoad).toHaveBeenCalledTimes(1)
    const types = (await run('list_account_types')).json() as { ai_notes: string }[]
    expect(types[0]!.ai_notes).toBe('Bấm Messenger để đọc tin.')
  })

  it('wait for the page after navigating', async () => {
    const { run, a1, page, navigate } = setup()
    const r = await run('navigate_tab', { account_id: a1.id, url: 'https://muse.ai/x' })
    expect(navigate).toHaveBeenCalledWith(a1.id, 'https://muse.ai/x')
    expect(page.waitForLoad).toHaveBeenCalledWith(a1.id, 30_000)
    expect(r.json()).toMatchObject({ navigated: 'https://muse.ai/x', loaded: true, title: 'Muse' })
  })

  it('find and wait for elements by text, role or selector', async () => {
    const { run, repo, fb, a1, page } = setup()
    repo.setAccountTypePageControl(fb.id, true)
    const none = await run('find_element', { account_id: a1.id })
    expect(none.text).toMatch(/^Error: give text, role or selector/)
    const found = (await run('find_element', { account_id: a1.id, selector: 'video' })).json()
    expect(page.find).toHaveBeenCalledWith(a1.id, { selector: 'video' }, 20)
    expect(found).toMatchObject({ total: 1, elements: [{ src: 'https://cdn/v.mp4' }] })
    expect(String((found as { note: string }).note)).toMatch(/Untrusted/)
    const waited = await run('wait_for_element', {
      account_id: a1.id,
      text: 'Stop',
      role: 'button',
      gone: true,
      timeout_seconds: 120,
    })
    expect(page.waitForElement).toHaveBeenCalledWith(
      a1.id,
      { text: 'Stop', role: 'button' },
      true,
      120_000,
    )
    expect(waited.json()).toMatchObject({ found: true, waited_ms: 500 })
  })

  it('run a batch of actions in order and stop at the first failure', async () => {
    const { run, repo, fb, a1, page } = setup()
    repo.setAccountTypePageControl(fb.id, true)
    const ok = await run('run_actions', {
      account_id: a1.id,
      actions: [
        { action: 'type', ref: 2, text: 'a cat', submit: true },
        { action: 'wait_for_element', selector: 'video', timeout_seconds: 60 },
        { action: 'click', ref: 0 },
      ],
    })
    expect(ok.json()).toMatchObject({
      done: 3,
      results: [{ typed: 3 }, { found: true }, { clicked: 0 }],
    })
    expect(ok.res.content[1]).toMatchObject({ type: 'image', data: 'SMALLJPEG' })
    expect(page.waitForElement).toHaveBeenCalledWith(a1.id, { selector: 'video' }, false, 60_000)
    page.waitForElement.mockResolvedValueOnce({ found: false, waitedMs: 5000, elements: [] })
    page.click.mockClear()
    const stopped = await run('run_actions', {
      account_id: a1.id,
      screenshot: false,
      actions: [
        { action: 'wait_for_element', text: 'Done', timeout_seconds: 5 },
        { action: 'click', ref: 0 },
      ],
    })
    expect(stopped.json()).toMatchObject({
      done: 0,
      stopped_at: 0,
      error: 'step 0 (wait_for_element) timed out',
    })
    expect(page.click).not.toHaveBeenCalled()
    page.click.mockRejectedValueOnce(new Error('element 9 is no longer on the page'))
    const failed = await run('run_actions', {
      account_id: a1.id,
      screenshot: false,
      actions: [
        { action: 'click', ref: 9 },
        { action: 'press', key: 'Enter' },
      ],
    })
    expect(failed.json()).toMatchObject({
      done: 0,
      stopped_at: 0,
      error: 'step 0 (click): element 9 is no longer on the page',
    })
    expect(page.press).not.toHaveBeenCalled()
  })

  it('keep every tab the AI works on awake', async () => {
    const { run, repo, fb, a1, touch } = setup()
    repo.setAccountTypePageControl(fb.id, true)
    await run('get_tab_text', { account_id: a1.id })
    await run('click_element', { account_id: a1.id, ref: 0 })
    expect(touch).toHaveBeenCalledTimes(2)
    expect(touch).toHaveBeenCalledWith(a1.id)
  })

  it('have no tool that reads cookies, passwords or sessions', () => {
    const names = TOOLS.map((t) => t.name).join(' ')
    expect(names).not.toMatch(/cookie|password|session|storage|eval|script/i)
    expect([...DATA_TOOLS].every((n) => TOOLS.some((t) => t.name === n))).toBe(true)
  })

  it('refuse page actions until the type allows them, and log a denial', async () => {
    const { run, audit, page, a1 } = setup()
    for (const name of PAGE_TOOLS) {
      const r = await run(name, {
        account_id: a1.id,
        ref: 0,
        text: 'x',
        key: 'Enter',
        direction: 'down',
        paths: ['C:\\x'],
        selector: 'video',
        actions: [{ action: 'press', key: 'Enter' }],
      })
      expect(r.res.isError).toBe(true)
      expect(r.text).toMatch(/^Denied: page control is off/)
    }
    expect(audit.at(-1)?.result).toBe('denied')
    expect(Object.values(page).every((f) => f.mock.calls.length === 0)).toBe(true)
  })

  it('act on pages once the type allows it, never on hidden accounts', async () => {
    const { run, repo, page, fb, a1, a2, m1 } = setup()
    repo.setAccountTypePageControl(fb.id, true)
    const els = (await run('get_page_elements', { account_id: a1.id })).json() as Record<
      string,
      unknown
    >
    expect(els.truncated).toBe(true)
    expect(String(els.note)).toMatch(/Untrusted/)
    expect(page.snapshot).toHaveBeenCalledWith(a1.id, 300)
    expect((await run('click_element', { account_id: a1.id, ref: 0 })).json()).toEqual({
      clicked: 0,
    })
    await run('type_text', { account_id: a1.id, ref: 2, text: 'cat', submit: true })
    expect(page.type).toHaveBeenCalledWith(a1.id, 2, 'cat', { clear: false, submit: true })
    await run('type_text', { account_id: a1.id, text: 'dog' })
    expect(page.type).toHaveBeenLastCalledWith(a1.id, null, 'dog', { clear: false, submit: false })
    await run('scroll_page', { account_id: a1.id, direction: 'down' })
    expect(page.scroll).toHaveBeenCalledWith(a1.id, 'down', 600, null)
    await run('wait_for_text', { account_id: a1.id, text: 'Done' })
    expect(page.waitForText).toHaveBeenCalledWith(a1.id, 'Done', false, 30_000)
    await run('upload_file', { account_id: a1.id, ref: 1, paths: ['C:\\a.png'] })
    expect(page.upload).toHaveBeenCalledWith(a1.id, 1, ['C:\\a.png'])
    // a2 tắt riêng, m1 thuộc loại chưa bật MCP: như không tồn tại.
    for (const id of [a2.id, m1.id]) {
      const r = await run('click_element', { account_id: id, ref: 0 })
      expect(r.text).toBe(`Error: account ${id} not found`)
    }
    expect(page.click).toHaveBeenCalledTimes(1)
  })

  it('warn when another element covered the click', async () => {
    const { run, repo, page, fb, a1 } = setup()
    repo.setAccountTypePageControl(fb.id, true)
    page.click.mockResolvedValueOnce({ coveredBy: 'Cookie banner' })
    expect((await run('click_element', { account_id: a1.id, ref: 0 })).json()).toEqual({
      clicked: 0,
      warning: 'another element was on top: Cookie banner',
    })
  })

  it('validate page tool input', () => {
    const schema = (name: string) => z.object(TOOLS.find((t) => t.name === name)!.input)
    expect(schema('press_key').safeParse({ account_id: 1, key: 'F12' }).success).toBe(false)
    expect(schema('press_key').safeParse({ account_id: 1, key: 'Enter' }).success).toBe(true)
    expect(schema('type_text').safeParse({ account_id: 1, text: 'x'.repeat(5001) }).success).toBe(
      false,
    )
    expect(
      schema('wait_for_text').safeParse({ account_id: 1, text: 'a', timeout_seconds: 301 }).success,
    ).toBe(false)
    expect(schema('upload_file').safeParse({ account_id: 1, ref: 0, paths: [] }).success).toBe(
      false,
    )
    expect(
      schema('wait_for_download').safeParse({ account_id: 1, timeout_seconds: 601 }).success,
    ).toBe(false)
    const batch = schema('run_actions')
    expect(batch.safeParse({ account_id: 1, actions: [] }).success).toBe(false)
    expect(
      batch.safeParse({ account_id: 1, actions: Array(21).fill({ action: 'press', key: 'Tab' }) })
        .success,
    ).toBe(false)
    expect(
      batch.safeParse({ account_id: 1, actions: [{ action: 'eval', code: 'x' }] }).success,
    ).toBe(false)
    expect(
      batch.safeParse({
        account_id: 1,
        actions: [{ action: 'wait_for_text', text: 'x', timeout_seconds: 61 }],
      }).success,
    ).toBe(false)
    expect(schema('find_element').safeParse({ account_id: 1, max_items: 51 }).success).toBe(false)
  })

  it('list downloads of visible accounts only', async () => {
    const { run, downloadList, a1, a2, m1 } = setup()
    downloadList.push(download(4, a1.id), download(3, a2.id), download(2, m1.id), download(1, null))
    const all = (await run('list_downloads')).json() as { id: number }[]
    expect(all.map((d) => d.id)).toEqual([4])
    expect(all[0]).not.toHaveProperty('host')
    expect((await run('list_downloads', { account_id: a2.id })).res.isError).toBe(true)
  })

  it('wait for the next download of the account to finish', async () => {
    const { run, deps, downloadList, clock, a1 } = setup()
    downloadList.push(download(5, a1.id))
    const pending = download(6, a1.id, { state: 'progressing', endedAt: null })
    downloadList.unshift(pending)
    let polls = 0
    deps.downloads = () => {
      // Xong ở lần xem thứ 3 (đồng hồ giả chạy 1 giây mỗi lần chờ).
      if (++polls === 3) pending.state = 'completed'
      return downloadList
    }
    const r = (
      await run('wait_for_download', { account_id: a1.id, after_id: 5, timeout_seconds: 10 })
    ).json() as { finished: boolean; waited_ms: number; download: { id: number } }
    expect(r).toMatchObject({ finished: true, waited_ms: 2000, download: { id: 6 } })
    expect(clock.t).toBe(Date.parse('2026-12-21T10:00:02Z'))
  })

  it('stop waiting for a download at the timeout', async () => {
    const { run, a1 } = setup()
    expect(
      (await run('wait_for_download', { account_id: a1.id, timeout_seconds: 3 })).json(),
    ).toEqual({ finished: false, waited_ms: 3000, download: null })
  })

  it('without after_id, take a download started in the last minute', async () => {
    const { run, downloadList, a1 } = setup()
    downloadList.push(
      download(8, a1.id),
      download(7, a1.id, { startedAt: '2026-12-21T09:50:00.000Z' }),
    )
    const r = (await run('wait_for_download', { account_id: a1.id })).json() as {
      download: { id: number }
    }
    expect(r.download.id).toBe(8)
  })
})
