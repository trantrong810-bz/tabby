import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import type { ActivityItem } from '../../shared/activity'
import type { AlertItem } from '../../shared/alerts'
import type {
  AppBehaviorPatch,
  AppBehavior,
  BulkAccountPatch,
  CookieRecord,
  DownloadEntry,
  MuseUsage,
  PageSave,
  ProxyInput,
  ProxyServer,
  SaveAnswers,
  SaveCheck,
  SaveTarget,
  TabLifecycleSettings,
} from '../../shared/types'
import { resolveTheme, type ThemeChoice } from '../../shared/theme'
import { openDatabase } from '../db'
import { createRepository } from '../repository'
import { AiActivity, STOPPED_MESSAGE } from './activity'
import type { ApprovalResult } from './approval'
import type { AuditRecord } from './audit'
import { MAX_PAGE_TEXT } from './page-tools'
import { callTool, TOOLS, type ToolDeps, visibleScope } from './tools'

function proxyRow(id: number, input: Partial<ProxyInput> = {}): ProxyServer {
  return {
    id,
    name: input.name ?? `Proxy ${id}`,
    protocol: input.protocol ?? 'http',
    host: input.host ?? '10.0.0.1',
    port: input.port ?? 8080,
    username: input.username ?? 'proxyuser',
    hasPassword: input.password !== null,
    notes: '',
    status: 'unknown',
    exitIp: null,
    latencyMs: null,
    checkedAt: null,
    accountCount: 2,
  } as ProxyServer
}

function setup(answer: ApprovalResult = 'allowed') {
  const repo = createRepository(openDatabase(':memory:'), { nicknames: () => ['Fox', 'Bee'] })
  // Loại có sẵn (bật sẵn cho AI từ migration 18) không tính trong các test này.
  for (const t of repo.listAccountTypes()) repo.setAccountTypeMcp(t.id, false)
  const fb = repo.createAccountType({
    name: 'Facebook',
    homeUrl: 'https://www.facebook.com/',
    color: null,
  })
  const muse = repo.createAccountType({ name: 'muse', homeUrl: 'https://muse.ai/', color: null })
  repo.setAccountTypeMcp(muse.id, false)
  repo.setAccountTypePageControl(fb.id, false)
  const a1 = repo.createAccount({ typeId: fb.id, nickname: 'FB 1', username: 'a@x.vn' })
  const a2 = repo.createAccount({ typeId: fb.id, nickname: 'FB 2', username: null })
  const m1 = repo.createAccount({ typeId: muse.id, nickname: 'Muse 1', username: null })
  repo.setAccountMcp(a2.id, false)
  const open = new Set<number>([a1.id, a2.id, m1.id])
  const blankTypes = new Map<number, number | null>()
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
  const tabCalls = {
    openPage: vi.fn(() => 7),
    activatePage: vi.fn(),
    closePage: vi.fn(),
    reopenPage: vi.fn((): number | null => 8),
    goBack: vi.fn(),
    goForward: vi.fn(),
    reload: vi.fn(),
    zoom: vi.fn(),
    openIn: vi.fn((id: number) => void open.add(id)),
    switchAccount: vi.fn((from: number, to: number) => {
      open.delete(from)
      open.add(to)
    }),
    loadError: vi.fn((): { url: string; reason: string } | null => null),
  }
  const saveCheck: SaveCheck = { signIn: 'in', existing: null, move: 'no' }
  /** Trang 5 của trình duyệt; không ghi gì là trang của chính tài khoản. */
  const pageSaves = new Map<number, PageSave>()
  const proxyRows: ProxyServer[] = []
  const manage = {
    updateAccounts: vi.fn((ids: number[], patch: BulkAccountPatch) =>
      repo.updateAccounts(ids, patch),
    ),
    refreshTypeIcon: vi.fn(),
    setSecrets: vi.fn(),
    importCookies: vi.fn((_id: number, records: CookieRecord[]) =>
      Promise.resolve({ imported: records.length, failed: 0 }),
    ),
    clearCookies: vi.fn(() => Promise.resolve(3)),
    renameBrowser: vi.fn(),
    openNewTab: vi.fn(() => {
      blankTypes.set(-2, null)
      open.add(-2)
      return -2
    }),
    openBlank: vi.fn((typeId: number) => {
      blankTypes.set(-1, typeId)
      open.add(-1)
      return -1
    }),
    checkSave: vi.fn((): Promise<SaveCheck> => Promise.resolve({ ...saveCheck })),
    savePage: vi.fn((_browser: number, _page: number, target: SaveTarget, answers: SaveAnswers) =>
      Promise.resolve({
        accountId:
          typeof answers.account === 'number'
            ? answers.account
            : repo.createAccount({ typeId: 'typeId' in target ? target.typeId : 0 }).id,
        moved: saveCheck.move !== 'no',
      }),
    ),
    setBlankProxy: vi.fn(() => Promise.resolve()),
    proxies: {
      list: () => proxyRows,
      create: vi.fn((input: ProxyInput) => proxyRow(9, input)),
      update: vi.fn((id: number, input: ProxyInput) => Promise.resolve(proxyRow(id, input))),
      remove: vi.fn((ids: number[]) => Promise.resolve(ids.length)),
      check: vi.fn(() => Promise.resolve(proxyRows)),
    },
    clearSiteData: vi.fn(() => Promise.resolve()),
    downloads: {
      pause: vi.fn(),
      resume: vi.fn(),
      cancel: vi.fn(),
      remove: vi.fn(),
      showInFolder: vi.fn(),
      open: vi.fn(() => Promise.resolve()),
    },
    tabSettings: {
      get: () => ({
        sleepAfterMinutes: 20,
        closeAfterMinutes: 60,
        ramCapPercent: 70,
        rotationMinutes: 5,
      }),
      set: vi.fn((s: TabLifecycleSettings) => s),
    },
    theme: {
      state: () => ({ choice: 'system' as const, theme: 'dark' as const }),
      set: vi.fn((choice: ThemeChoice) => ({ choice, theme: resolveTheme(choice, false) })),
    },
    app: () => ({ version: '1.2.3', update: null }),
    background: {
      behavior: vi.fn((): AppBehavior => ({
        closeToTray: true,
        startWithWindows: false,
        startupMode: 'continue',
        startupAccounts: [] as number[],
      })),
      set: vi.fn((patch: AppBehaviorPatch): AppBehavior => ({
        closeToTray: true,
        startWithWindows: false,
        startupMode: 'continue',
        startupAccounts: [],
        ...patch,
      })),
    },
    muse: {
      list: vi.fn(() => [museUsage(m1.id)]),
      readNow: vi.fn((id: number) => Promise.resolve(museUsage(id))),
    },
  }
  const activity = new AiActivity({
    nameOf: (id) => (id < 0 || repo.listAccounts().some((a) => a.id === id) ? `#${id}` : null),
    pageOf: (id) => (open.has(id) ? 5 : null),
    onChanged: () => undefined,
  })
  const activityItems: ActivityItem[] = []
  const history = {
    list: vi.fn<ToolDeps['history']['list']>(() => ({ items: activityItems, unseen: 0 })),
    asAi: vi.fn((fn: () => unknown) => fn()) as ToolDeps['history']['asAi'],
  }
  const alertItems: AlertItem[] = []
  const deps: ToolDeps = {
    activity,
    alerts: () => alertItems,
    repo,
    tabs: {
      snapshot: () => ({
        activeId: m1.id,
        pageOrder: [5],
        browserNames: { 1: 'Shop' },
        tabs: [...open].map((id) => ({
          id,
          blank: blankTypes.has(id) ? { typeId: blankTypes.get(id)!, proxyId: null } : null,
          pageSaves: { 5: pageSaves.get(id) ?? { kind: 'account' as const, accountId: id } },
          status: 'running' as const,
          url: 'https://x/',
          title: 't',
          loading: false,
          canGoBack: false,
          canGoForward: false,
          pages: [{ id: 5, home: true, url: 'https://x/', title: 't', loading: false }],
          activePageId: 5,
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
      ...tabCalls,
    },
    history,
    manage,
    readText,
    screenshot,
    metrics: () => null,
    approve,
    isLocked: () => locked.value,
    page,
    downloads: () => downloadList,
    // video-tools.test.ts thử các tool này.
    videos: {} as ToolDeps['videos'],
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
    activity,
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
    tabCalls,
    manage,
    saveCheck,
    pageSaves,
    proxyRows,
    open,
    activityItems,
    alertItems,
    history,
  }
}

function museUsage(accountId: number): MuseUsage {
  return {
    accountId,
    quota: { weekUsed: 60, weekResetsOn: '2026-12-31', extraUsed: 2, extraLeft: 1.9e9 },
    readAt: '2026-12-21T09:58:00.000Z',
    error: null,
    videosToday: 3,
    videoSecondsToday: 65,
    videosWithoutLength: 0,
    requestsToday: 2,
    requestsWithVideo: 1,
    chatsReadAt: null,
    chatsError: 'unreadable',
    reading: false,
    chatsReading: false,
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

const noStartup = {
  on_startup: 'continue',
  startup_account_ids: [],
  startup_hidden_accounts: 0,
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

  it('list only visible accounts, without username, uid, cookies or internal flags', async () => {
    const { run, repo, a1 } = setup()
    repo.updateAccount(a1.id, { notes: 'Đăng nhập a@x.vn', tags: ['vip'] })
    const { json, text } = await run('list_accounts')
    expect(json()).toEqual([
      expect.objectContaining({
        id: a1.id,
        type_id: a1.typeId,
        name: `#${a1.id} (FB 1)`,
        nickname: 'FB 1',
        notes: 'Đăng nhập [hidden username]',
        tags: ['vip'],
        has_username: true,
      }),
    ])
    expect(text).not.toMatch(/a@x\.vn|uid|mcp/)
    const types = (await run('list_account_types')).json()
    expect(JSON.stringify(types)).not.toMatch(/uid|mcp|cookie/i)
  })

  it('hide usernames in page text, tab titles and errors, and never match them in search', async () => {
    const { run, deps, repo, fb, a1 } = setup()
    repo.setAccountTypePageControl(fb.id, true)
    deps.readText = () =>
      Promise.resolve({
        url: 'https://x/?u=a%40x.vn',
        title: 'Hộp thư (A@X.vn)',
        text: `${'b'.repeat(94)} a@x.vn đuôi`,
      })
    // Cắt ở giữa tên đăng nhập cũng không lộ một phần.
    const page = await run('get_tab_text', { account_id: a1.id, max_chars: 100 })
    expect(page.text).not.toMatch(/a@x|a%40x/i)
    deps.page.click = () => Promise.reject(new Error('no a@x.vn'))
    expect((await run('click_element', { account_id: a1.id, ref: 0 })).text).toBe(
      'Error: no [hidden username]',
    )
    expect((await run('search_accounts', { query: 'a@x' })).json()).toEqual([])
    expect((await run('search_accounts', { query: 'fb 1' })).json()).toHaveLength(1)
  })

  it('report a page that failed to load', async () => {
    const { run, a1, tabCalls } = setup()
    tabCalls.loadError.mockReturnValue({ url: 'https://x.vn/', reason: 'ERR_NAME_NOT_RESOLVED' })
    const expected = { load_error: 'ERR_NAME_NOT_RESOLVED' }
    for (const [name, args] of [
      ['open_account_tab', {}],
      ['navigate_tab', { url: 'https://x.vn/' }],
    ] as const)
      expect((await run(name, { account_id: a1.id, ...args })).json()).toMatchObject({
        loaded: false,
        url: 'https://x.vn/',
        ...expected,
      })
    expect((await run('get_tab_text', { account_id: a1.id })).json()).toMatchObject({
      source_url: 'https://x.vn/',
      ...expected,
    })
    const tabs = (await run('list_tabs')).json() as { tabs: unknown[] }
    expect(tabs.tabs[0]).toMatchObject(expected)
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

  it('delete to the trash without asking', async () => {
    const { run, repo, a1, changed, approve } = setup('denied')
    await run('delete_account', { account_id: a1.id })
    expect(repo.listTrash().accounts.map((a) => a.id)).toEqual([a1.id])
    expect(changed).toHaveBeenCalled()
    expect(approve).not.toHaveBeenCalled()
  })

  it('ask before deleting a type with hidden accounts, and log a denial', async () => {
    for (const answer of ['denied', 'timeout'] as const) {
      const no = setup(answer)
      const { res, text } = await no.run('delete_account_type', { type_id: no.fb.id })
      expect(res.isError).toBe(true)
      expect(text).toMatch(/^Denied/)
      expect(no.repo.listAccounts().map((a) => a.id)).toContain(no.a1.id)
      expect(no.audit.at(-1)).toMatchObject({ tool: 'delete_account_type', result: 'denied' })
      expect(no.changed).not.toHaveBeenCalled()
    }
    const yes = setup('denied')
    yes.repo.setAccountMcp(yes.a2.id, true)
    await yes.run('delete_account_type', { type_id: yes.fb.id })
    expect(yes.approve).not.toHaveBeenCalled()
    expect(yes.repo.listAccountTypes().map((t) => t.id)).not.toContain(yes.fb.id)
  })

  it('create an account type that is visible to MCP and accounts only in visible types', async () => {
    const { run, muse, changed } = setup()
    const t = (
      await run('create_account_type', { name: 'Zalo', home_url: 'https://chat.zalo.me/' })
    ).json() as { id: number }
    const acc = (await run('create_account', { type_id: t.id, nickname: 'Z1' })).json()
    expect(acc).toMatchObject({ type_id: t.id, nickname: 'Z1' })
    // Để trống tên gợi nhớ: hệ thống điền tên con vật, AI thấy tên đó.
    const named = (await run('create_account', { type_id: t.id })).json() as { id: number }
    expect(named).toMatchObject({ nickname: 'Fox' })
    expect(
      (await run('update_account', { account_id: named.id, nickname: '' })).json(),
    ).toMatchObject({ nickname: 'Bee' })
    expect((await run('create_account', { type_id: muse.id, nickname: 'x' })).res.isError).toBe(
      true,
    )
    expect(changed).toHaveBeenCalledTimes(4)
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
    const names = TOOLS.map((t) => t.name)
    // Cookie chỉ có nhập và xóa; mật khẩu và 2FA chỉ có đặt.
    expect(
      names.filter((n) => /cookie|password|secret|session|storage|eval|script/i.test(n)),
    ).toEqual(['set_account_secrets', 'import_cookies', 'clear_cookies'])
    expect(new Set(names).size).toBe(names.length)
  })

  it('tell the app to reload its data only when a tool that changes it succeeds', async () => {
    const { deps, a1 } = setup()
    const changed = vi.fn()
    const call = (name: string, args: Record<string, unknown>) =>
      callTool(
        TOOLS.find((t) => t.name === name)!,
        args,
        deps,
        () => undefined,
        null,
        changed,
      )
    await call('list_accounts', {})
    await call('update_account', { account_id: 9999, notes: 'x' })
    expect(changed).not.toHaveBeenCalled()
    await call('update_account', { account_id: a1.id, notes: 'x' })
    expect(changed).toHaveBeenCalledTimes(1)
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

describe('MCP management tools', () => {
  it('drive the pages of an open tab', async () => {
    const { run, a1, tabCalls, page } = setup()
    const opened = await run('open_page', { account_id: a1.id, url: 'https://x.vn/' })
    expect(opened.json()).toMatchObject({ page_id: 7, loaded: true })
    expect(tabCalls.openPage).toHaveBeenCalledWith(a1.id, 'https://x.vn/', false)
    page.waitForLoad.mockClear()
    await run('open_page', { account_id: a1.id, url: 'https://x.vn/', background: true })
    expect(page.waitForLoad).not.toHaveBeenCalled()
    await run('switch_page', { account_id: a1.id, page_id: 5 })
    expect(tabCalls.activatePage).toHaveBeenCalledWith(a1.id, 5)
    await run('close_page', { account_id: a1.id, page_id: 5 })
    expect(tabCalls.closePage).toHaveBeenCalledWith(a1.id, 5)
    expect((await run('reopen_closed_page', { account_id: a1.id })).json()).toMatchObject({
      page_id: 8,
      loaded: true,
    })
    tabCalls.reopenPage.mockReturnValueOnce(null)
    const none = await run('reopen_closed_page', { account_id: a1.id })
    expect(none.res.isError).toBe(true)
    await run('reload_tab', { account_id: a1.id })
    expect(tabCalls.reload).toHaveBeenLastCalledWith(a1.id, false)
    await run('reload_tab', { account_id: a1.id, ignore_cache: true })
    expect(tabCalls.reload).toHaveBeenLastCalledWith(a1.id, true)
    expect((await run('go_back', { account_id: a1.id })).text).toMatch(/no page to go back/)
    expect((await run('zoom_tab', { account_id: a1.id, action: 'in' })).json()).toEqual({ zoom: 1 })
    const bad = await run('open_page', { account_id: a1.id, url: 'file:///C:/x' })
    expect(bad.res.isError).toBe(true)
  })

  it('keep every new tool away from hidden accounts, types and their blank browsers', async () => {
    const { run, manage, tabCalls, a2, m1, muse, open } = setup()
    for (const id of [a2.id, m1.id, 999]) {
      for (const [name, args] of [
        ['open_page', { account_id: id, url: 'https://x/' }],
        ['reopen_closed_page', { account_id: id }],
        ['reload_tab', { account_id: id }],
        ['switch_browser_account', { account_id: id, to_account_id: id }],
        ['set_account_secrets', { account_id: id, password: 'x' }],
        ['import_cookies', { account_id: id, cookies: '[]' }],
        ['clear_cookies', { account_id: id }],
        ['set_proxy', { account_id: id, proxy_id: null }],
        ['update_accounts', { account_ids: [id], notes: 'x' }],
        ['delete_accounts', { account_ids: [id] }],
      ] as const) {
        const { res, text } = await run(name, args)
        expect(res.isError, name).toBe(true)
        expect(text, name).toMatch(/not found/)
      }
    }
    manage.openBlank(muse.id)
    expect(open.has(-1)).toBe(true)
    expect((await run('close_tab', { account_id: -1 })).text).toMatch(/not found/)
    expect((await run('update_account_type', { type_id: muse.id, name: 'x' })).res.isError).toBe(
      true,
    )
    expect(manage.updateAccounts).not.toHaveBeenCalled()
    expect(manage.setSecrets).not.toHaveBeenCalled()
    expect(manage.clearCookies).not.toHaveBeenCalled()
    expect(tabCalls.reload).not.toHaveBeenCalled()
  })

  it('open a blank browser, work in it and save it as an account', async () => {
    const { run, repo, fb, manage, changed, pageSaves } = setup()
    const opened = (await run('open_blank_browser', { type_id: fb.id })).json()
    expect(opened).toMatchObject({ account_id: -1, loaded: true })
    const tabs = (await run('list_tabs')).json() as { tabs: { account_id: number }[] }
    expect(tabs.tabs.find((t) => t.account_id === -1)).toMatchObject({
      browser: 'blank',
      type_id: fb.id,
    })
    expect((await run('get_tab_text', { account_id: -1 })).res.isError).toBeUndefined()
    pageSaves.set(-1, { kind: 'unsaved', typeIds: [fb.id], own: false })
    const saved = (await run('save_browser_account', { account_id: -1 })).json()
    expect(manage.savePage).toHaveBeenCalledWith(-1, 5, { typeId: fb.id }, {})
    expect(saved).toMatchObject({ type_id: fb.id, moved: false })
    expect(changed).toHaveBeenCalled()
    await run('set_proxy', { account_id: -1, proxy_id: null })
    expect(manage.setBlankProxy).toHaveBeenCalledWith(-1, null)
    expect(repo.listAccounts(fb.id)).toHaveLength(3)
  })

  it('names a browser, and shows the name in list_tabs', async () => {
    const { run, a1, a2, manage } = setup()
    await run('rename_browser', { account_id: a1.id, name: ' Bán  hàng ' })
    expect(manage.renameBrowser).toHaveBeenCalledWith(a1.id, 'Bán hàng')
    expect((await run('rename_browser', { account_id: a2.id, name: 'x' })).res.isError).toBe(true)
    expect(manage.renameBrowser).toHaveBeenCalledTimes(1)
    const { tabs } = (await run('list_tabs')).json() as { tabs: { browser_name?: string }[] }
    expect(tabs[0]!.browser_name).toBe('Shop')
  })

  it('adds a new tab of no type beside an open tab, only when AI may see every type', async () => {
    const { run, repo, fb, a1, manage, open } = setup()
    for (const type of repo.listAccountTypes()) repo.setAccountTypeMcp(type.id, true)
    expect((await run('open_blank_browser')).text).toMatch(/either type_id or in_browser_of/)
    open.delete(a1.id)
    expect((await run('open_blank_browser', { in_browser_of: a1.id })).res.isError).toBe(true)
    open.add(a1.id)
    const opened = (await run('open_blank_browser', { in_browser_of: a1.id })).json()
    expect(opened).toMatchObject({ account_id: -2, ai_notes: '' })
    expect(manage.openNewTab).toHaveBeenCalledWith(a1.id)
    expect((await run('get_tab_text', { account_id: -2 })).res.isError).toBeUndefined()
    // Tắt một loại: tab chưa có loại có thể đang ở trang của loại đó, nên AI thôi thấy.
    const other = repo.listAccountTypes().find((t) => t.id !== fb.id)!
    repo.setAccountTypeMcp(other.id, false)
    expect((await run('get_tab_text', { account_id: -2 })).res.isError).toBe(true)
    expect((await run('open_blank_browser', { in_browser_of: a1.id })).text).toMatch(/hidden/)
  })

  it('save_browser_account: any browser, saying why when it did not save', async () => {
    const { run, repo, fb, muse, a1, a2, manage, pageSaves, saveCheck, open } = setup()
    open.add(a1.id)
    const save = (args: Record<string, unknown> = {}) =>
      run('save_browser_account', { account_id: a1.id, ...args })
    expect((await save()).text).toMatch(/already belongs/)
    pageSaves.set(a1.id, { kind: 'none' })
    expect((await save()).text).toMatch(/cannot be saved/)
    expect((await save({ page_id: 6 })).text).toMatch(/not open/)
    pageSaves.set(a1.id, { kind: 'unsaved', typeIds: [], own: false })
    expect((await save()).text).toMatch(/pass type_id/)
    pageSaves.set(a1.id, { kind: 'unsaved', typeIds: [fb.id], own: true })
    saveCheck.signIn = 'out'
    expect((await save({ even_if_signed_out: true })).text).toMatch(/signed out/)
    saveCheck.signIn = 'maybeOut'
    expect((await save()).text).toMatch(/even_if_signed_out/)
    saveCheck.existing = { accountId: a1.id, open: false }
    expect((await save({ even_if_signed_out: true })).text).toMatch(
      new RegExp(`update_account_id: ${a1.id}`),
    )
    saveCheck.existing = { accountId: a2.id, open: false }
    const secret = await save({ even_if_signed_out: true })
    expect(secret.text).toMatch(/already saved in Tabby/)
    expect(secret.text).not.toMatch(new RegExp(`\\b${a2.id}\\b`))
    expect((await save({ update_account_id: a2.id })).text).toMatch(/not found/)
    saveCheck.move = 'warn'
    const answers = { even_if_signed_out: true, as_new: true }
    expect((await save(answers)).text).toMatch(/move: true/)
    expect(manage.savePage).not.toHaveBeenCalled()
    const before = repo.listAccounts(fb.id).length
    expect((await save({ ...answers, move: true })).json()).toMatchObject({ moved: true })
    expect(manage.savePage).toHaveBeenCalledWith(
      a1.id,
      5,
      { typeId: fb.id },
      { signIn: true, account: 'new', move: true },
    )
    expect(repo.listAccounts(fb.id)).toHaveLength(before + 1)
    expect((await save({ type_id: muse.id })).text).toMatch(/not found/)
  })

  it('list_activity: who changed what, only for what the AI may see', async () => {
    const { run, repo, fb, a1, a2, m1, activityItems, history } = setup()
    const item = (patch: Partial<ActivityItem>): ActivityItem => ({
      id: 1,
      at: '2026-12-24T10:00:00.000Z',
      actor: 'user',
      kind: 'account',
      action: 'update',
      targetIds: [a1.id],
      name: a1.nickname,
      typeName: fb.name,
      fields: ['password'],
      amount: null,
      read: true,
      ...patch,
    })
    repo.removeAccount(a1.id)
    activityItems.push(
      item({}),
      item({ targetIds: [m1.id], name: 'giấu' }),
      item({ targetIds: [a1.id, a2.id, 999], name: '', actor: 'ai', fields: ['notes'] }),
      item({ kind: 'cookie', action: 'delete', amount: 3, fields: [] }),
      item({ kind: 'proxy', action: 'create', targetIds: [5], name: 'HN-02', fields: [] }),
    )
    const { json, text } = await run('list_activity', { limit: 20 })
    expect(json()).toEqual([
      {
        at: '2026-12-24T10:00:00.000Z',
        by: 'user',
        what: 'account',
        action: 'update',
        ids: [a1.id],
        name: a1.nickname,
        changed: ['password'],
      },
      {
        at: '2026-12-24T10:00:00.000Z',
        by: 'ai',
        what: 'account',
        action: 'update',
        ids: [a1.id],
        name: a1.nickname,
        changed: ['notes'],
      },
      {
        at: '2026-12-24T10:00:00.000Z',
        by: 'user',
        what: 'cookie',
        action: 'delete',
        ids: [a1.id],
        name: a1.nickname,
        cookies: 3,
      },
      {
        at: '2026-12-24T10:00:00.000Z',
        by: 'user',
        what: 'proxy',
        action: 'create',
        ids: [5],
        name: 'HN-02',
      },
    ])
    expect(text).not.toContain('giấu')
    expect(history.list).toHaveBeenCalledWith({ limit: 5000, accountId: null })
    expect((await run('list_activity', { account_id: m1.id })).res.isError).toBe(true)
    expect((await run('list_activity', { account_id: a1.id })).res.isError).toBeUndefined()
    expect(history.list).toHaveBeenLastCalledWith({ limit: 5000, accountId: a1.id })
    const byAi = (await run('list_activity', { by: 'ai' })).json() as unknown[]
    expect(byAi).toHaveLength(1)
  })

  it('list_alerts: proxies and visible accounts only', async () => {
    const { run, fb, a1, m1, alertItems } = setup()
    const since = '2026-12-24T10:00:00.000Z'
    const base = { since, accounts: 1, expiresOn: null }
    alertItems.push(
      { ...base, kind: 'signedOut', targetId: a1.id, name: a1.nickname, typeName: fb.name },
      { ...base, kind: 'signedOut', targetId: m1.id, name: 'giấu', typeName: 'Muse' },
      { ...base, kind: 'proxyDown', targetId: 3, name: 'HN-02', typeName: null, accounts: 4 },
      {
        ...base,
        kind: 'proxyExpiry',
        targetId: 5,
        name: 'SG-01',
        typeName: null,
        expiresOn: '2026-12-26',
      },
    )
    const { json, text } = await run('list_alerts')
    expect(json()).toEqual([
      {
        problem: 'signed_out',
        account_id: a1.id,
        type: fb.name,
        name: a1.nickname,
        since,
      },
      { problem: 'proxy_down', proxy_id: 3, account_count: 4, name: 'HN-02', since },
      {
        problem: 'proxy_expiry',
        proxy_id: 5,
        account_count: 1,
        name: 'SG-01',
        since,
        expires_on: '2026-12-26',
      },
    ])
    expect(text).not.toContain('giấu')
  })

  it('runs every tool as AI, so its changes are recorded as AI', async () => {
    const { run, a1, history } = setup()
    await run('update_account', { account_id: a1.id, notes: 'x' })
    expect(history.asAi).toHaveBeenCalledTimes(1)
  })

  it('opens an account beside another one, only in a browser it may see', async () => {
    const { run, repo, a1, a2, tabCalls, deps } = setup()
    repo.setAccountMcp(a2.id, true)
    deps.tabs.close(a2.id)
    const beside = { account_id: a2.id, in_browser_of: a1.id }
    const r = await run('open_account_tab', { ...beside, background: true })
    expect(tabCalls.openIn).toHaveBeenCalledExactlyOnceWith(a2.id, a1.id, true)
    expect(r.json()).toMatchObject({ opened: a2.id, loaded: true })
    repo.setAccountMcp(a1.id, false)
    expect((await run('open_account_tab', beside)).res.isError).toBe(true)
    expect(tabCalls.openIn).toHaveBeenCalledTimes(1)
  })

  it('does not open beside an account where the user stopped AI', async () => {
    const { run, repo, a1, a2, tabCalls, activity } = setup()
    repo.setAccountMcp(a2.id, true)
    activity.stop([a1.id])
    const r = await run('open_account_tab', { account_id: a2.id, in_browser_of: a1.id })
    expect(r.res.isError).toBe(true)
    expect(tabCalls.openIn).not.toHaveBeenCalled()
  })

  it('switch the account of an open browser', async () => {
    const { run, repo, a1, a2, tabCalls } = setup()
    repo.setAccountMcp(a2.id, true)
    const r = await run('switch_browser_account', { account_id: a1.id, to_account_id: a2.id })
    expect(tabCalls.switchAccount).toHaveBeenCalledWith(a1.id, a2.id)
    expect(r.json()).toMatchObject({ account_id: a2.id, loaded: true })
  })

  it('change a type, all or nothing', async () => {
    const { run, repo, fb, manage } = setup()
    const bad = await run('update_account_type', { type_id: fb.id, name: 'Mới', icon_bg: 'red' })
    expect(bad.res.isError).toBe(true)
    expect(repo.listAccountTypes().find((t) => t.id === fb.id)?.name).toBe('Facebook')
    const r = await run('update_account_type', {
      type_id: fb.id,
      name: 'FB',
      home_url: 'https://m.facebook.com/',
      ai_notes: 'Ghi chú',
      icon: 'lucide:store',
    })
    expect(r.json()).toMatchObject({ name: 'FB', ai_notes: 'Ghi chú' })
    expect(manage.refreshTypeIcon).toHaveBeenCalledWith(fb.id)
    expect(repo.listAccountTypes().find((t) => t.id === fb.id)?.icon).toBe('lucide:store')
  })

  it('reorder visible types and keep hidden ones in place', async () => {
    const { run, repo, fb, muse } = setup()
    const last = repo.createAccountType({ name: 'Z', homeUrl: 'https://z.vn/', color: null })
    const before = repo.listAccountTypes().map((t) => t.id)
    expect((await run('reorder_account_types', { type_ids: [fb.id] })).res.isError).toBe(true)
    await run('reorder_account_types', { type_ids: [last.id, fb.id] })
    const after = repo.listAccountTypes().map((t) => t.id)
    expect(after.indexOf(muse.id)).toBe(before.indexOf(muse.id))
    expect(after.indexOf(last.id)).toBe(before.indexOf(fb.id))
    expect(after.indexOf(fb.id)).toBe(before.indexOf(last.id))
  })

  it('change many accounts at once', async () => {
    const { run, a1, muse, manage } = setup()
    const r = await run('update_accounts', {
      account_ids: [a1.id],
      add_tags: ['vip'],
      always_on: true,
      idle: { sleep_after_minutes: 5, close_after_minutes: 10 },
    })
    expect(r.json()).toEqual([
      expect.objectContaining({ tags: ['vip'], always_on: true, sleep_after_minutes: 5 }),
    ])
    expect(manage.updateAccounts).toHaveBeenCalledTimes(1)
    for (const patch of [{ type_id: muse.id }, { proxy_id: 99 }, {}])
      expect((await run('update_accounts', { account_ids: [a1.id], ...patch })).res.isError).toBe(
        true,
      )
  })

  it('write secrets and cookies without returning them', async () => {
    const { run, a1, manage } = setup()
    const secrets = await run('set_account_secrets', { account_id: a1.id, password: 'S3cret!pw' })
    expect(manage.setSecrets).toHaveBeenCalledWith(a1.id, { password: 'S3cret!pw' })
    expect(secrets.text).not.toContain('S3cret!pw')
    const cookies = JSON.stringify([{ name: 'sid', value: 'v4lue', domain: '.facebook.com' }])
    const r = await run('import_cookies', { account_id: a1.id, cookies })
    expect(r.json()).toEqual({ imported: 1, failed: 0 })
    expect((await run('clear_cookies', { account_id: a1.id })).json()).toEqual({
      deleted_cookies: 3,
    })
    const denied = setup('denied')
    await denied.run('clear_cookies', { account_id: denied.a1.id })
    expect(denied.manage.clearCookies).not.toHaveBeenCalled()
  })

  it('list, restore and delete forever only what is visible in the trash', async () => {
    const { run, repo, a1, a2, m1, manage, approve } = setup()
    for (const a of [a1, a2, m1]) repo.removeAccount(a.id)
    const trash = (await run('list_trash')).json() as { accounts: { id: number }[] }
    expect(trash.accounts.map((a) => a.id)).toEqual([a1.id])
    for (const id of [a2.id, m1.id])
      expect((await run('restore_from_trash', { account_ids: [id] })).res.isError).toBe(true)
    expect((await run('restore_from_trash', {})).res.isError).toBe(true)
    expect((await run('restore_from_trash', { account_ids: [a1.id] })).json()).toEqual({
      restored: 1,
    })
    expect((await run('delete_forever', { account_ids: [a1.id] })).res.isError).toBe(true)
    repo.removeAccount(a1.id)
    expect(approve).not.toHaveBeenCalled()
    await run('delete_forever', { account_ids: [a1.id] })
    expect(approve).toHaveBeenCalledTimes(1)
    expect(manage.clearSiteData).toHaveBeenCalledWith([a1.uid])

    const no = setup('denied')
    no.repo.removeAccount(no.a1.id)
    expect((await no.run('delete_forever', { account_ids: [no.a1.id] })).text).toMatch(/^Denied/)
    expect(no.repo.listTrash().accounts).toHaveLength(1)
  })

  it('manage proxies without showing or leaking their login', async () => {
    const { run, a1, proxyRows, manage, approve } = setup()
    proxyRows.push(proxyRow(3))
    const list = await run('list_proxies')
    expect(list.json()).toEqual([expect.objectContaining({ id: 3, has_login: true })])
    expect(list.text).not.toContain('proxyuser')
    await run('update_proxy', { proxy_id: 3, notes: 'x' })
    expect(manage.proxies.update.mock.calls[0]![1]).toMatchObject({ username: 'proxyuser' })
    expect(manage.proxies.update.mock.calls[0]![1]).not.toHaveProperty('password')
    expect(manage.proxies.update.mock.calls[0]![1]).not.toHaveProperty('expiresOn')
    // Đổi địa chỉ máy chủ thì bỏ đăng nhập cũ: không gửi mật khẩu đã lưu tới máy lạ.
    await run('update_proxy', { proxy_id: 3, host: 'evil.example' })
    expect(manage.proxies.update.mock.calls[1]![1]).toMatchObject({ username: '', password: null })
    await run('create_proxy', { protocol: 'socks5', host: 'p.vn', port: 1080, username: 'u' })
    expect(manage.proxies.create).toHaveBeenCalled()
    await run('update_proxy', { proxy_id: 3, expires_on: '2027-01-31' })
    expect(manage.proxies.update.mock.calls[2]![1]).toMatchObject({ expiresOn: '2027-01-31' })
    await run('update_proxy', { proxy_id: 3, expires_on: null })
    expect(manage.proxies.update.mock.calls[3]![1]).toMatchObject({ expiresOn: null })
    expect((await run('update_proxy', { proxy_id: 3, expires_on: '31/01/2027' })).res.isError).toBe(
      true,
    )
    expect((await run('check_proxies')).json()).toHaveLength(1)
    expect((await run('set_proxy', { account_id: a1.id, proxy_id: 4 })).text).toMatch(/not found/)
    expect((await run('delete_proxies', { proxy_ids: [3] })).json()).toEqual({ deleted: 1 })
    expect(approve).toHaveBeenCalledTimes(1)
  })

  it('control downloads of visible accounts and ask before opening a program', async () => {
    const { run, a1, m1, downloadList, manage, approve } = setup('denied')
    downloadList.push(download(1, a1.id), download(2, m1.id))
    downloadList.push(download(3, a1.id, { dangerous: true }))
    await run('control_download', { download_id: 1, action: 'open' })
    expect(manage.downloads.open).toHaveBeenCalledWith(1, false)
    expect(approve).not.toHaveBeenCalled()
    const hidden = await run('control_download', { download_id: 2, action: 'remove' })
    expect(hidden.text).toMatch(/not found/)
    const denied = await run('control_download', { download_id: 3, action: 'open' })
    expect(denied.text).toMatch(/^Denied/)
    expect(manage.downloads.open).toHaveBeenCalledTimes(1)
  })

  it('read and change tab settings and show the app version', async () => {
    const { run, manage } = setup()
    await run('update_tab_settings', { sleep_after_minutes: 30 })
    expect(manage.tabSettings.set).toHaveBeenCalledWith(
      expect.objectContaining({ sleepAfterMinutes: 30, closeAfterMinutes: 60 }),
    )
    expect((await run('update_tab_settings', { sleep_after_minutes: 90 })).res.isError).toBe(true)
    expect((await run('get_app_theme')).json()).toEqual({ choice: 'system', shown: 'dark' })
    expect((await run('set_app_theme', { theme: 'light' })).json()).toEqual({
      choice: 'light',
      shown: 'light',
    })
    expect(manage.theme.set).toHaveBeenCalledWith('light')
    expect((await run('get_app_info')).json()).toEqual({
      version: '1.2.3',
      instructions: expect.stringMatching(
        /^Instructions for Tabby 1\.2\.3\. .*download_video/s,
      ) as string,
      update: null,
      close_to_tray: true,
      start_with_windows: false,
      ...noStartup,
    })
  })

  it('background: changes only what was asked', async () => {
    const { run, manage } = setup()
    expect((await run('update_app_settings', { start_with_windows: true })).json()).toEqual({
      close_to_tray: true,
      start_with_windows: true,
      ...noStartup,
    })
    expect(manage.background.set).toHaveBeenCalledWith({ startWithWindows: true })
  })

  it('startup accounts: hidden ones stay in the list and only their number is told', async () => {
    const { run, manage, repo, a1, m1 } = setup()
    repo.setAccountMcp(m1.id, false)
    manage.background.behavior.mockReturnValue({
      closeToTray: true,
      startWithWindows: false,
      startupMode: 'accounts',
      startupAccounts: [m1.id, a1.id],
    })
    expect((await run('get_app_info')).json()).toMatchObject({
      on_startup: 'accounts',
      startup_account_ids: [a1.id],
      startup_hidden_accounts: 1,
    })
    await run('update_app_settings', { startup_account_ids: [] })
    expect(manage.background.set).toHaveBeenLastCalledWith({ startupAccounts: [m1.id] })
    const denied = await run('update_app_settings', { startup_account_ids: [m1.id] })
    expect(denied.res.isError).toBe(true)
  })
})

describe('AI indicator and "Dừng AI"', () => {
  const allow = (s: ReturnType<typeof setup>) => s.repo.setAccountTypePageControl(s.fb.id, true)

  it('shows what each command does, with the name of the element', async () => {
    const s = setup()
    allow(s)
    const at = { account_id: s.a1.id }
    const last = () => s.activity.list().find((t) => t.browserId === s.a1.id)
    await s.run('get_tab_text', at)
    expect(last()).toMatchObject({ kind: 'view', action: 'read', pageId: 5 })
    await s.run('get_page_elements', at)
    await s.run('type_text', { ...at, ref: 0, text: 'bí mật' })
    expect(last()).toMatchObject({ kind: 'control', action: 'type', target: 'Generate' })
    expect(JSON.stringify(last())).not.toContain('bí mật')
    await s.run('wait_for_element', { ...at, selector: 'main video' })
    expect(last()).toMatchObject({ kind: 'control', action: 'waitVideo' })
    await s.run('run_actions', { ...at, actions: [{ action: 'wait_for_text', text: 'Xong' }] })
    expect(last()).toMatchObject({ action: 'wait', target: 'Xong' })
  })

  it('shows nothing for commands that were refused or do not touch a tab', async () => {
    const s = setup()
    await s.run('click_element', { account_id: s.a1.id, ref: 0 })
    await s.run('get_tab_text', { account_id: s.a2.id })
    await s.run('list_tabs')
    await s.run('update_account', { account_id: s.a1.id, notes: 'x' })
    expect(s.activity.list()).toEqual([])
  })

  it('refuses every tool on a stopped tab, reading included, and logs it', async () => {
    const s = setup()
    allow(s)
    s.activity.stop([s.a1.id])
    for (const tool of TOOLS) {
      const args: Record<string, unknown> = {}
      if ('account_id' in tool.input) args.account_id = s.a1.id
      else if ('account_ids' in tool.input && tool.name !== 'delete_forever')
        args.account_ids = [s.a1.id]
      else if (tool.name === 'delete_account_type') args.type_id = s.fb.id
      else continue
      const r = await s.run(tool.name, args)
      expect([tool.name, r.text]).toEqual([tool.name, `Denied: ${STOPPED_MESSAGE}`])
      expect(s.audit.at(-1)).toMatchObject({ tool: tool.name, result: 'denied' })
    }
    expect(s.repo.listAccounts(s.fb.id)).toHaveLength(2)
    const tabs = (await s.run('list_tabs')).json() as { tabs: Record<string, unknown>[] }
    expect(tabs.tabs[0]).toMatchObject({ account_id: s.a1.id, stopped_by_user: true })
  })

  it('does not reveal accounts hidden from the AI, and has no tool to resume', async () => {
    const s = setup()
    s.activity.stop([s.a2.id])
    expect((await s.run('get_tab_text', { account_id: s.a2.id })).text).toMatch(/not found/)
    expect(TOOLS.filter((t) => /stop|resume/.test(t.name))).toEqual([])
  })

  it('stops a running batch between its steps', async () => {
    const s = setup()
    allow(s)
    s.page.click.mockImplementationOnce(() => {
      s.activity.stop([s.a1.id])
      return Promise.resolve({ coveredBy: null })
    })
    const r = await s.run('run_actions', {
      account_id: s.a1.id,
      actions: [
        { action: 'click', ref: 0 },
        { action: 'press', key: 'Enter' },
      ],
    })
    expect(r.text).toBe(`Denied: ${STOPPED_MESSAGE}`)
    await new Promise((resolve) => setTimeout(resolve, 5))
    expect(s.page.press).not.toHaveBeenCalled()
  })

  it('"stop everywhere" also refuses new blank browsers', async () => {
    const s = setup()
    s.activity.report(s.a1.id, { kind: 'view', action: 'read' })
    s.activity.stop(null)
    expect((await s.run('open_blank_browser', { type_id: s.fb.id })).text).toMatch(/^Denied/)
    expect(s.manage.openBlank).not.toHaveBeenCalled()
  })
})

describe('Muse usage tools', () => {
  const withMuse = () => {
    const s = setup()
    s.repo.setAccountTypeMcp(s.muse.id, true)
    return s
  }

  it('shows usage of visible Muse accounts, with unknown counts as null and no username', async () => {
    const s = withMuse()
    const [row] = (await s.run('get_muse_usage')).json() as Record<string, unknown>[]
    expect(row).toMatchObject({
      account_id: s.m1.id,
      week_left_percent: 40,
      week_resets_on: '2026-12-31',
      additional_left_percent: 98,
      signed_in: true,
      videos_today: null,
      video_seconds_today: null,
      video_requests_today: null,
      video_requests_with_video: null,
      chats_read_at: null,
      chats_read_error: 'unreadable',
    })
    expect(Object.keys(row!)).not.toContain('username')
  })

  it('hides Muse accounts switched off for the AI', async () => {
    const s = setup()
    expect((await s.run('get_muse_usage')).json()).toEqual([])
    const hidden = await s.run('refresh_muse_usage', { account_id: s.m1.id })
    expect(hidden.text).toMatch(/not found/)
    expect(s.manage.muse.readNow).not.toHaveBeenCalled()
  })

  it('refuses accounts of another site', async () => {
    const s = withMuse()
    for (const name of ['get_muse_usage', 'refresh_muse_usage'])
      expect((await s.run(name, { account_id: s.a1.id })).text).toMatch(/not a muse.ai account/)
  })

  it('reads again the parts asked for, all by default, and shows the counts of today', async () => {
    const s = withMuse()
    s.manage.muse.readNow.mockImplementation((id: number) =>
      Promise.resolve({
        ...museUsage(id),
        chatsReadAt: '2026-12-21T10:00:00.000Z',
        chatsError: null,
      }),
    )
    const r = (await s.run('refresh_muse_usage', { account_id: s.m1.id })).json()
    expect(r).toMatchObject({
      videos_today: 3,
      video_seconds_today: 65,
      video_requests_today: 2,
      video_requests_with_video: 1,
      chats_read_at: '2026-12-21T10:00:00.000Z',
    })
    await s.run('refresh_muse_usage', { account_id: s.m1.id, part: 'chats' })
    await s.run('refresh_muse_usage', { account_id: s.m1.id, part: 'quota' })
    expect(s.manage.muse.readNow.mock.calls).toEqual([
      [s.m1.id, ['quota', 'chats']],
      [s.m1.id, ['chats']],
      [s.m1.id, ['quota']],
    ])
  })
})
