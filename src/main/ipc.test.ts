import { describe, expect, it, vi } from 'vitest'
import { IPC, IPC_WHEN_LOCKED, LockedError } from '../shared/ipc-contract'
import { registerIpc } from './ipc'
import { ValidationError } from '../shared/validation'

type Handler = (event: unknown, ...args: unknown[]) => unknown

const onStartup = { startupMode: 'continue' as const, startupAccounts: [] }

function setup() {
  const handlers = new Map<string, Handler>()
  const repo = {
    suggestNickname: vi.fn(() => 'Cáo'),
    touchAccounts: vi.fn(),
    getAccount: vi.fn(() => null),
    getAccountByUid: vi.fn(() => null),
    getAccountType: vi.fn(() => null),
    fillNicknames: vi.fn(() => 0),
    listAccountTypes: vi.fn(() => []),
    createAccountType: vi.fn((input: { name: string }) => ({ id: 7, ...input }) as never),
    updateAccountType: vi.fn((id: number) => ({ id }) as never),
    setAccountTypeIcon: vi.fn((id: number, icon: string | null) => ({ id, icon }) as never),
    setAccountTypeIconBg: vi.fn((id: number, iconBg: string | null) => ({ id, iconBg }) as never),
    setAccountTypeAutoIcon: vi.fn(),
    removeAccountType: vi.fn(),
    listAccounts: vi.fn(() => []),
    searchAccounts: vi.fn(() => []),
    createAccount: vi.fn(),
    updateAccount: vi.fn(),
    removeAccount: vi.fn(),
    setAccountTypeMcp: vi.fn(),
    setAccountTypePageControl: vi.fn(),
    setAccountTypeAiNotes: vi.fn(),
    setAccountMcp: vi.fn(),
    setAccountLifecycle: vi.fn((id: number) => ({ id, alwaysOn: true }) as never),
    removeAccounts: vi.fn(() => 2),
    updateAccounts: vi.fn(
      () =>
        [
          { id: 3, alwaysOn: true },
          { id: 4, alwaysOn: false },
        ] as never[],
    ),
    listTrash: vi.fn(() => ({ types: [], accounts: [] })),
    restoreAccounts: vi.fn(() => 1),
    restoreAccountType: vi.fn(),
    purgeAccounts: vi.fn(() => ['uid-a', 'uid-b']),
    purgeAccountType: vi.fn(() => ['uid-c']),
    emptyTrash: vi.fn(() => []),
    reorderAccounts: vi.fn(),
    reorderAccountTypes: vi.fn(),
  }
  const partitions = { clear: vi.fn(() => Promise.resolve()) }
  const tabs = {
    snapshot: vi.fn(() => ({ tabs: [], activeId: null, pageOrder: [] })),
    show: vi.fn(),
    open: vi.fn(),
    ensureRunning: vi.fn(),
    close: vi.fn(),
    switchAccount: vi.fn(),
    openIn: vi.fn(),
    closeMany: vi.fn(),
    activate: vi.fn(),
    navigate: vi.fn(),
    openPage: vi.fn(() => 9),
    goBack: vi.fn(),
    goForward: vi.fn(),
    reload: vi.fn(),
    openNewTab: vi.fn(),
    renameBrowser: vi.fn(),
    showPage: vi.fn(),
    closeInStrip: vi.fn(() => true),
    runPageShortcut: vi.fn(() => true),
    zoom: vi.fn(),
    setArea: vi.fn(),
    has: vi.fn((id: number) => id === 11),
  }
  const metrics = { latest: vi.fn(() => null), exportCsv: vi.fn(() => Promise.resolve('C:/x.csv')) }
  const mcp = {
    status: vi.fn(() => ({ enabled: false })),
    setEnabled: vi.fn(() => Promise.resolve({ enabled: true })),
    setPort: vi.fn(() => Promise.resolve({ port: 5000 })),
    regenerateToken: vi.fn(() => ({ token: 'new' })),
    audit: vi.fn(() => []),
  }
  const updates = {
    state: vi.fn(() => ({ status: 'idle' })),
    download: vi.fn(() => Promise.resolve()),
    install: vi.fn(),
    whatsNew: vi.fn(() => null),
    dismissWhatsNew: vi.fn(),
    check: vi.fn(() => Promise.resolve({ status: 'idle' })),
    version: vi.fn(() => '1.2.3'),
    setLanguage: vi.fn(),
  }
  const unlocked = { value: true }
  const security = {
    status: vi.fn(() => ({ state: 'unlocked', retryAfterMs: 0, autoLockMinutes: 15 })),
    isUnlocked: vi.fn(() => unlocked.value),
    setup: vi.fn(() => Promise.resolve({ state: 'unlocked' })),
    unlock: vi.fn(() => Promise.resolve({ state: 'unlocked' })),
    lock: vi.fn(() => ({ state: 'locked' })),
    changePin: vi.fn(() => Promise.resolve(true)),
    setAutoLockMinutes: vi.fn(() => ({ autoLockMinutes: 5 })),
    unlockWithUsernames: vi.fn(() => Promise.resolve({ state: 'unlocked' })),
    lockSnapshot: vi.fn(() => null),
    setUsernameUnlock: vi.fn(() => ({ usernameUnlock: false })),
    revealPassword: vi.fn(() => 'p@ss'),
    setSecrets: vi.fn(() => ({ id: 1 })),
    copy: vi.fn(() => Promise.resolve()),
    totp: vi.fn(() => ({ code: '123456', secondsLeft: 10 })),
    disablePin: vi.fn(() => Promise.resolve({ ok: true, status: { state: 'unlocked' } })),
    enablePin: vi.fn(() => Promise.resolve({ state: 'unlocked' })),
    resetVault: vi.fn(() => Promise.resolve({ state: 'unlocked' })),
  }
  const lifecycle = {
    get: vi.fn(() => ({
      sleepAfterMinutes: 20,
      closeAfterMinutes: 60,
      ramCapPercent: 50,
      rotationMinutes: 5,
    })),
    set: vi.fn((s: unknown) => s as never),
    accountChanged: vi.fn(),
  }
  const columns = {
    get: vi.fn(() => ['id', 'nickname']),
    set: vi.fn((keys: string[]) => keys),
  }
  const cookies = {
    counts: vi.fn(() => Promise.resolve({ 3: 12 })),
    copy: vi.fn(() => Promise.resolve(12)),
    copyToFile: vi.fn(() => Promise.resolve(null)),
    list: vi.fn(() => Promise.resolve([])),
    save: vi.fn(() => Promise.resolve()),
    remove: vi.fn(() => Promise.resolve(1)),
    undoRemove: vi.fn(() => Promise.resolve({ imported: 1, failed: 0 })),
    importRecords: vi.fn(() => Promise.resolve({ imported: 1, failed: 0 })),
    importFile: vi.fn(() => Promise.resolve(null)),
    exportText: vi.fn(() => Promise.resolve(2)),
    exportFile: vi.fn(() => Promise.resolve(null)),
    pickFile: vi.fn(() => Promise.resolve(null)),
    saveRecords: vi.fn(() => Promise.resolve(1)),
  }
  const address = {
    suggest: vi.fn(() => Promise.resolve({ history: [], search: ['giá vàng'] })),
    clipboardText: vi.fn(() => Promise.resolve('giá vàng hôm nay')),
  }
  const typeIcons = {
    pickFile: vi.fn(() => Promise.resolve<string | null>('data:image/png;base64,AQID')),
    refresh: vi.fn(),
  }
  const downloads = {
    list: vi.fn(() => []),
    pause: vi.fn(),
    resume: vi.fn(),
    cancel: vi.fn(),
    open: vi.fn(() => Promise.resolve()),
    showInFolder: vi.fn(),
    remove: vi.fn(),
    clearFinished: vi.fn(() => 2),
  }
  const videos = {
    state: vi.fn(() => ({ kit: { status: 'ready' as const }, jobs: [] })),
    installKit: vi.fn(),
    cancelKit: vi.fn(),
    info: vi.fn(() => Promise.resolve({ ok: false as const, error: 'drm' as const })),
    pasteLink: vi.fn(() => Promise.resolve(null)),
    start: vi.fn(() => Promise.resolve([4])),
    thumbnail: vi.fn(() => null),
    playlistThumbnail: vi.fn(() => Promise.resolve(null)),
    cancel: vi.fn(),
    retry: vi.fn(),
    remove: vi.fn(),
    clear: vi.fn(() => 0),
    open: vi.fn(() => Promise.resolve()),
    showInFolder: vi.fn(),
    sites: vi.fn(() => Promise.resolve([])),
    cookies: {
      state: vi.fn(() => ({ site: 'y.vn', saved: null, accounts: [] })),
      saveText: vi.fn(() => ({ ok: false as const, reason: 'invalid' as const })),
      saveFile: vi.fn(() => Promise.resolve(null)),
      saveAccount: vi.fn(() => Promise.resolve({ ok: false as const, reason: 'invalid' as const })),
      setAi: vi.fn(() => ({ site: 'y.vn', saved: null, accounts: [] })),
      remove: vi.fn(() => ({ site: 'y.vn', saved: null, accounts: [] })),
    },
  }
  const proxies = {
    list: vi.fn(() => []),
    revealPassword: vi.fn(() => 'px'),
    create: vi.fn((input: unknown) => input as never),
    update: vi.fn((_id: number, input: unknown) => Promise.resolve(input as never)),
    remove: vi.fn((ids: number[]) => Promise.resolve(ids.length)),
    check: vi.fn(() => Promise.resolve([])),
    test: vi.fn(() => Promise.resolve({ ok: true, exitIp: '1.2.3.4', latencyMs: 5, error: null })),
    previewText: vi.fn(() => ({ token: '00000000-0000-4000-8000-000000000000', rows: [] })),
    previewFile: vi.fn(() => Promise.resolve(null)),
    commit: vi.fn(() => ({ added: 0, overwritten: 0, skipped: 0, invalid: 0 })),
    exportFile: vi.fn(() => Promise.resolve({ status: 'canceled' as const })),
    accountsChanged: vi.fn(() => Promise.resolve()),
  }
  const accountImport = {
    previewText: vi.fn(() => Promise.resolve({ sessionId: SESSION, rows: [] })),
    previewFile: vi.fn(() => Promise.resolve(null)),
    cookies: vi.fn(() => []),
    saveCookie: vi.fn(() => ({ cookies: [], rows: [] })),
    removeCookies: vi.fn(() => ({ cookies: [], rows: [] })),
    undoRemoveCookies: vi.fn(() => ({ cookies: [], rows: [] })),
    addCookies: vi.fn(() => ({ cookies: [], rows: [], imported: 0 })),
    addCookiesFile: vi.fn(() => Promise.resolve(null)),
    exportCookiesText: vi.fn(() => Promise.resolve(1)),
    exportCookiesFile: vi.fn(() => Promise.resolve(null)),
    importRow: vi.fn(() => Promise.resolve({ ok: true as const, accountId: 9, cookiesFailed: 0 })),
    copyErrors: vi.fn(() => Promise.resolve(1)),
    saveSample: vi.fn(() => Promise.resolve(true)),
    discard: vi.fn(),
  }
  const accountExport = {
    exportFile: vi.fn(() => Promise.resolve({ status: 'canceled' as const })),
  }
  const blanks = {
    open: vi.fn(() => -1),
    check: vi.fn(() =>
      Promise.resolve({ signIn: 'in' as const, existing: null, move: 'no' as const }),
    ),
    save: vi.fn(() => Promise.resolve({ accountId: 17, moved: false })),
    setProxy: vi.fn(() => Promise.resolve()),
  }
  const theme = {
    state: vi.fn(() => ({ choice: 'modern' as const, theme: 'modern' as const })),
    set: vi.fn(() => ({ choice: 'dark' as const, theme: 'dark' as const })),
  }
  const ai = {
    state: vi.fn(() => ({ tabs: [], shownId: null })),
    stop: vi.fn(),
    resume: vi.fn(),
    goTo: vi.fn(),
    setSize: vi.fn(),
    movePanel: vi.fn(),
    raisePanel: vi.fn(),
  }
  const muse = { list: vi.fn(() => []), request: vi.fn() }
  const qr = { copyQr: vi.fn(), saveQr: vi.fn() }
  const pageKeys = { find: vi.fn(), stopFind: vi.fn(), focusPage: vi.fn(), focusAddress: vi.fn() }
  const activity = {
    list: vi.fn(() => ({ items: [], unseen: 0 })),
    markSeen: vi.fn(),
    setRead: vi.fn(),
    remove: vi.fn(),
    secretsChanged: vi.fn(),
    asUser: vi.fn((fn: () => unknown) => fn()) as never,
  }
  const alerts = {
    page: vi.fn(() => ({ items: [], unseen: 0 })),
    dismiss: vi.fn(),
    toasts: vi.fn(() => true),
    setToasts: vi.fn(() => false),
  }
  const background = {
    behavior: vi.fn(() => ({ closeToTray: true, startWithWindows: false, ...onStartup })),
    set: vi.fn(() => ({ closeToTray: false, startWithWindows: false, ...onStartup })),
  }
  registerIpc({ handle: (ch: string, fn: Handler) => void handlers.set(ch, fn) } as never, {
    repo,
    isTrustedUrl: (url) => url === 'app://ok',
    tabs,
    metrics,
    mcp,
    updates,
    security: security as never,
    partitions,
    lifecycle,
    downloads,
    videos,
    typeIcons,
    columns: columns as never,
    cookies,
    address,
    proxies,
    accountImport,
    accountExport,
    blanks,
    ai,
    muse,
    theme,
    pageKeys,
    qr,
    activity,
    alerts,
    background,
  })
  const call = (ch: string, url: string | undefined, ...args: unknown[]) =>
    handlers.get(ch)!({ senderFrame: url ? { url } : null }, ...args)
  return {
    activity,
    videos,
    alerts,
    background,
    handlers,
    repo,
    tabs,
    pageKeys,
    metrics,
    mcp,
    updates,
    security,
    unlocked,
    partitions,
    lifecycle,
    downloads,
    typeIcons,
    columns,
    cookies,
    address,
    proxies,
    accountImport,
    accountExport,
    blanks,
    ai,
    muse,
    theme,
    call,
  }
}

const SESSION = '123e4567-e89b-12d3-a456-426614174000'

describe('account import channels', () => {
  it('passes checked input to the importer', async () => {
    const { call, accountImport } = setup()
    await call(IPC.accountImportPreviewText, 'app://ok', 'a,b')
    expect(accountImport.previewText).toHaveBeenCalledWith('a,b')
    await call(IPC.accountImportRow, 'app://ok', SESSION, 3)
    expect(accountImport.importRow).toHaveBeenCalledWith(SESSION, 3)
    await call(IPC.accountImportCookies, 'app://ok', SESSION, 3)
    expect(accountImport.cookies).toHaveBeenCalledWith(SESSION, 3)
    await call(IPC.accountImportCopyErrors, 'app://ok', SESSION, { 2: 'x' })
    expect(accountImport.copyErrors).toHaveBeenCalledWith(SESSION, { 2: 'x' })
    await call(IPC.accountImportDiscard, 'app://ok', SESSION)
    expect(accountImport.discard).toHaveBeenCalledWith(SESSION)
  })

  it('edits and exports the cookies of a row, checking every input', async () => {
    const { call, accountImport } = setup()
    const cookie = { name: 'sid', value: 'v', domain: 'muse.ai' }
    const full = expect.objectContaining({ name: 'sid', path: '/', session: true }) as unknown
    await call(IPC.accountImportCookieSave, 'app://ok', SESSION, 3, cookie, null)
    expect(accountImport.saveCookie).toHaveBeenCalledWith(SESSION, 3, full, null)
    await call(IPC.accountImportCookieSave, 'app://ok', SESSION, 3, cookie, 2)
    expect(accountImport.saveCookie).toHaveBeenLastCalledWith(SESSION, 3, full, 2)
    expect(() =>
      call(IPC.accountImportCookieSave, 'app://ok', SESSION, 3, { ...cookie, name: 'a b' }, 2),
    ).toThrow(/name/)
    await call(IPC.accountImportCookiesRemove, 'app://ok', SESSION, 3, [1, 2])
    expect(accountImport.removeCookies).toHaveBeenCalledWith(SESSION, 3, [1, 2])
    expect(() => call(IPC.accountImportCookiesRemove, 'app://ok', SESSION, 3, ['1'])).toThrow(/ids/)
    await call(IPC.accountImportCookiesUndoRemove, 'app://ok', SESSION, 3)
    expect(accountImport.undoRemoveCookies).toHaveBeenCalledWith(SESSION, 3)
    await call(IPC.accountImportCookiesImportText, 'app://ok', SESSION, 3, JSON.stringify(cookie))
    expect(accountImport.addCookies).toHaveBeenCalledWith(SESSION, 3, [full])
    expect(() =>
      call(IPC.accountImportCookiesImportText, 'app://ok', SESSION, 3, 'garbage'),
    ).toThrow(/text/)
    await call(IPC.accountImportCookiesImportFile, 'app://ok', SESSION, 3)
    expect(accountImport.addCookiesFile).toHaveBeenCalledWith(SESSION, 3)
    await call(IPC.accountImportCookiesExportText, 'app://ok', SESSION, 3, [1], 'json')
    expect(accountImport.exportCookiesText).toHaveBeenCalledWith(SESSION, 3, [1], 'json')
    await call(IPC.accountImportCookiesExportFile, 'app://ok', SESSION, 3, [1], 'netscape')
    expect(accountImport.exportCookiesFile).toHaveBeenCalledWith(SESSION, 3, [1], 'netscape')
    expect(() =>
      call(IPC.accountImportCookiesExportText, 'app://ok', SESSION, 3, [1], 'xml'),
    ).toThrow(/format/)
  })

  it('rejects bad input before it reaches the importer', () => {
    const { call, accountImport } = setup()
    expect(() => call(IPC.accountImportPreviewText, 'app://ok', 42)).toThrow(ValidationError)
    expect(() => call(IPC.accountImportRow, 'app://ok', 'nope', 1)).toThrow(ValidationError)
    expect(() => call(IPC.accountImportRow, 'app://ok', SESSION, 0)).toThrow(ValidationError)
    expect(() => call(IPC.accountImportRow, 'app://ok', SESSION, 5001)).toThrow(ValidationError)
    expect(() => call(IPC.accountImportCopyErrors, 'app://ok', SESSION, [])).toThrow(
      ValidationError,
    )
    expect(accountImport.importRow).not.toHaveBeenCalled()
  })
})

describe('account export channel', () => {
  it('passes the ids in order and the PIN', async () => {
    const { call, accountExport } = setup()
    await call(IPC.accountsExportFile, 'app://ok', [3, 1], '123456')
    expect(accountExport.exportFile).toHaveBeenCalledWith([3, 1], '123456')
    await call(IPC.accountsExportFile, 'app://ok', [2], null)
    expect(accountExport.exportFile).toHaveBeenLastCalledWith([2], null)
  })

  it('rejects bad ids and PINs before export', () => {
    const { call, accountExport } = setup()
    expect(() => call(IPC.accountsExportFile, 'app://ok', [], null)).toThrow(ValidationError)
    expect(() => call(IPC.accountsExportFile, 'app://ok', [1, 1], null)).toThrow(ValidationError)
    expect(() => call(IPC.accountsExportFile, 'app://ok', [1], 5)).toThrow(ValidationError)
    expect(() => call(IPC.accountsExportFile, 'app://bad', [1], null)).toThrow()
    expect(accountExport.exportFile).not.toHaveBeenCalled()
  })
})

describe('registerIpc', () => {
  it('registers every channel in the contract', () => {
    const { handlers } = setup()
    expect([...handlers.keys()].sort()).toEqual(Object.values(IPC).sort())
  })

  it('rejects calls from untrusted or missing senders', () => {
    const { call, repo } = setup()
    expect(() => call(IPC.accountTypesList, 'https://evil.example')).toThrow(/untrusted/)
    expect(() => call(IPC.accountTypesList, undefined)).toThrow(/untrusted/)
    expect(repo.listAccountTypes).not.toHaveBeenCalled()
  })

  it('guards every channel: own page only, and unlocked unless listed', () => {
    const { handlers, call, unlocked } = setup()
    for (const ch of handlers.keys())
      for (const url of [undefined, 'https://facebook.com'])
        expect(() => call(ch, url), ch).toThrow('untrusted sender')
    unlocked.value = false
    for (const ch of handlers.keys())
      if (!IPC_WHEN_LOCKED.has(ch)) expect(() => call(ch, 'app://ok'), ch).toThrow(LockedError)
  })

  // Thêm kênh vào đây nghĩa là ai cầm máy đang khóa cũng gọi được: cân nhắc kỹ rồi mới sửa danh sách này.
  it('opens only these channels while locked', () => {
    expect([...IPC_WHEN_LOCKED].sort()).toEqual([
      'app:setLanguage',
      'theme:get',
      'updates:download',
      'updates:install',
      'updates:state',
      'vault:lock',
      'vault:lockSnapshot',
      'vault:reset',
      'vault:setup',
      'vault:status',
      'vault:unlock',
      'vault:unlockUsernames',
      'whatsNew:dismiss',
      'whatsNew:get',
    ])
  })

  it('validates input before reaching the repository', () => {
    const { call, repo } = setup()
    expect(() =>
      call(IPC.accountTypesCreate, 'app://ok', { name: 'x', homeUrl: 'javascript:1' }),
    ).toThrow(/homeUrl/)
    expect(() => call(IPC.accountsRemove, 'app://ok', '1')).toThrow(/id/)
    expect(repo.createAccountType).not.toHaveBeenCalled()
    expect(repo.removeAccount).not.toHaveBeenCalled()
  })

  it('passes cleaned input through', () => {
    const { call, repo } = setup()
    call(IPC.accountTypesCreate, 'app://ok', { name: ' FB ', homeUrl: 'https://facebook.com' })
    expect(repo.createAccountType).toHaveBeenCalledWith({
      name: 'FB',
      homeUrl: 'https://facebook.com/',
      color: null,
      identityCookie: '',
    })
  })
})

describe('account type icons', () => {
  it('fetches the automatic icon after creating a type or changing its home page only', () => {
    const { call, typeIcons } = setup()
    call(IPC.accountTypesCreate, 'app://ok', { name: 'Zalo', homeUrl: 'https://chat.zalo.me' })
    expect(typeIcons.refresh).toHaveBeenLastCalledWith(7)
    call(IPC.accountTypesUpdate, 'app://ok', 3, { name: 'Zalo 2' })
    expect(typeIcons.refresh).toHaveBeenCalledTimes(1)
    call(IPC.accountTypesUpdate, 'app://ok', 3, { homeUrl: 'https://zalo.me' })
    expect(typeIcons.refresh).toHaveBeenLastCalledWith(3)
  })

  it('sets a Lucide icon or resets it, refusing anything else', () => {
    const { call, repo } = setup()
    call(IPC.accountTypesSetIcon, 'app://ok', 3, 'lucide:mail')
    expect(repo.setAccountTypeIcon).toHaveBeenLastCalledWith(3, 'lucide:mail')
    call(IPC.accountTypesSetIcon, 'app://ok', 3, null)
    expect(repo.setAccountTypeIcon).toHaveBeenLastCalledWith(3, null)
    expect(() =>
      call(IPC.accountTypesSetIcon, 'app://ok', 3, 'data:image/svg+xml;base64,PHN2Zz4='),
    ).toThrow(ValidationError)
    expect(() => call(IPC.accountTypesSetIcon, 'app://ok', 'x', null)).toThrow(/id/)
    expect(repo.setAccountTypeIcon).toHaveBeenCalledTimes(2)
  })

  it('sets an icon background color or clears it, refusing anything else', () => {
    const { call, repo } = setup()
    call(IPC.accountTypesSetIconBg, 'app://ok', 3, '#8250DF')
    expect(repo.setAccountTypeIconBg).toHaveBeenLastCalledWith(3, '#8250df')
    call(IPC.accountTypesSetIconBg, 'app://ok', 3, null)
    expect(repo.setAccountTypeIconBg).toHaveBeenLastCalledWith(3, null)
    for (const bad of ['red', '#fff', 'url(x)', 5]) {
      expect(() => call(IPC.accountTypesSetIconBg, 'app://ok', 3, bad)).toThrow(ValidationError)
    }
    expect(repo.setAccountTypeIconBg).toHaveBeenCalledTimes(2)
  })

  it('saves a picked image file as the icon, and does nothing when the user cancels', async () => {
    const { call, repo, typeIcons } = setup()
    expect(await call(IPC.accountTypesPickIcon, 'app://ok', 3)).toEqual({
      id: 3,
      icon: 'data:image/png;base64,AQID',
    })
    typeIcons.pickFile.mockResolvedValueOnce(null)
    expect(await call(IPC.accountTypesPickIcon, 'app://ok', 3)).toBeNull()
    expect(repo.setAccountTypeIcon).toHaveBeenCalledTimes(1)
  })
})

describe('tab channels', () => {
  it('validate ids, URLs and rects before reaching the tab manager', () => {
    const { call, tabs } = setup()
    expect(() => call(IPC.tabsOpen, 'app://ok', 'x')).toThrow(/id/)
    expect(() => call(IPC.tabsOpenBackground, 'app://ok', 'x')).toThrow(/id/)
    expect(() => call(IPC.tabsNavigate, 'app://ok', 1, 'javascript:alert(1)')).toThrow(/url/)
    expect(() => call(IPC.tabsSetArea, 'app://ok', { x: -5, y: 0, width: 1, height: 1 })).toThrow(
      /rect/,
    )
    expect(tabs.open).not.toHaveBeenCalled()
    expect(tabs.navigate).not.toHaveBeenCalled()
    call(IPC.tabsNavigate, 'app://ok', 1, 'muse.ai')
    expect(tabs.navigate).toHaveBeenCalledWith(1, 'https://muse.ai/')
    call(IPC.tabsSetArea, 'app://ok', null)
    expect(tabs.setArea).toHaveBeenCalledWith(null)
  })

  it('route page commands for an account with validated ids', () => {
    const { call, tabs } = setup()
    call(IPC.tabsOpenNewTab, 'app://ok', 1)
    expect(tabs.openNewTab).toHaveBeenCalledWith(1)
    call(IPC.tabsActivatePage, 'app://ok', 1, 7)
    expect(tabs.showPage).toHaveBeenCalledWith(1, 7)
    call(IPC.tabsClosePage, 'app://ok', 1, 7)
    expect(tabs.closeInStrip).toHaveBeenCalledWith(1, 7)
    expect(() => call(IPC.tabsClosePage, 'app://ok', 1, 'x')).toThrow(/id/)
    expect(() => call(IPC.tabsActivatePage, 'app://ok', 0, 7)).toThrow(/id/)
    call(IPC.tabsZoom, 'app://ok', 1, 'in')
    expect(tabs.zoom).toHaveBeenCalledWith(1, 'in')
    expect(() => call(IPC.tabsZoom, 'app://ok', 1, 'big')).toThrow(/action/)
  })

  it('turn address bar text that is not an address into a Google search', () => {
    const { call, tabs } = setup()
    call(IPC.tabsNavigate, 'app://ok', 1, 'giá iphone')
    expect(tabs.navigate).toHaveBeenCalledWith(
      1,
      `https://www.google.com/search?q=${encodeURIComponent('giá iphone')}`,
    )
    call(IPC.tabsNavigate, 'app://ok', 1, 'google.com')
    expect(tabs.navigate).toHaveBeenLastCalledWith(1, 'https://google.com/')
  })

  it('suggest address bar entries for an account with validated text', async () => {
    const { call, address } = setup()
    expect(await call(IPC.tabsSuggest, 'app://ok', 1, 'giá')).toEqual({
      history: [],
      search: ['giá vàng'],
    })
    expect(address.suggest).toHaveBeenCalledWith(1, 'giá')
    expect(() => call(IPC.tabsSuggest, 'app://ok', 1, 'x'.repeat(3000))).toThrow(/text/)
    expect(() => call(IPC.tabsSuggest, 'app://ok', 'a', 'x')).toThrow(/id/)
  })

  it('open address bar text in a new page (Alt+Enter), searching when it is not an address', () => {
    const { call, tabs } = setup()
    call(IPC.tabsOpenPageInput, 'app://ok', 1, 'google.com')
    expect(tabs.openPage).toHaveBeenCalledWith(1, 'https://google.com/')
    call(IPC.tabsOpenPageInput, 'app://ok', 1, 'giá vàng')
    expect(tabs.openPage).toHaveBeenLastCalledWith(
      1,
      `https://www.google.com/search?q=${encodeURIComponent('giá vàng')}`,
    )
    expect(() => call(IPC.tabsOpenPageInput, 'app://ok', 1, 'javascript:alert(1)')).toThrow(/url/)
  })

  it('paste and go reads the clipboard in main and navigates (the UI never sees it)', async () => {
    const { call, tabs } = setup()
    await call(IPC.tabsPasteAndGo, 'app://ok', 1)
    expect(tabs.navigate).toHaveBeenCalledWith(
      1,
      `https://www.google.com/search?q=${encodeURIComponent('giá vàng hôm nay')}`,
    )
  })

  it('open an account in the background without switching to it', () => {
    const { call, tabs } = setup()
    call(IPC.tabsOpenBackground, 'app://ok', 3)
    expect(tabs.ensureRunning).toHaveBeenCalledWith(3)
    expect(tabs.open).not.toHaveBeenCalled()
    expect(tabs.activate).not.toHaveBeenCalled()
  })

  it('reject untrusted senders', () => {
    const { call, tabs } = setup()
    expect(() => call(IPC.tabsOpen, 'https://www.facebook.com/', 1)).toThrow(/untrusted/)
    expect(() => call(IPC.tabsOpenBackground, 'https://www.facebook.com/', 1)).toThrow(/untrusted/)
    expect(tabs.open).not.toHaveBeenCalled()
  })

  it('close open tabs when an account or a whole type is deleted', () => {
    const { call, repo, tabs } = setup()
    call(IPC.accountsRemove, 'app://ok', 7)
    expect(repo.removeAccount).toHaveBeenCalledWith(7)
    expect(tabs.close).toHaveBeenCalledWith(7)
    repo.listAccounts.mockReturnValueOnce([{ id: 3 }, { id: 4 }] as never)
    call(IPC.accountTypesRemove, 'app://ok', 2)
    expect(repo.listAccounts).toHaveBeenCalledWith(2)
    expect(tabs.closeMany).toHaveBeenCalledWith([3, 4])
    // Trình duyệt "Trống" của loại bị xóa cũng đóng.
    repo.listAccounts.mockReturnValueOnce([])
    tabs.snapshot.mockReturnValueOnce({
      tabs: [
        { id: -1, blank: { typeId: 2, saved: {}, proxyId: null } },
        { id: -2, blank: { typeId: 5, saved: {}, proxyId: null } },
        { id: 8, blank: null },
      ],
      activeId: null,
    } as never)
    call(IPC.accountTypesRemove, 'app://ok', 2)
    expect(tabs.closeMany).toHaveBeenLastCalledWith([-1])
  })
})

describe('metrics channels', () => {
  it('open test tabs for existing accounts not yet open, in sidebar order, up to n', () => {
    const { call, repo, tabs } = setup()
    repo.listAccountTypes.mockReturnValue([{ id: 2 }, { id: 1 }] as never)
    repo.listAccounts.mockReturnValue([
      { id: 10, typeId: 1 },
      { id: 11, typeId: 2 },
      { id: 12, typeId: 2 },
      { id: 13, typeId: 1 },
    ] as never)
    expect(call(IPC.tabsOpenTest, 'app://ok', 2)).toBe(2)
    expect(tabs.open.mock.calls.map((c): unknown => c[0])).toEqual([12, 10])
  })

  it('validate the test tab count', () => {
    const { call, tabs } = setup()
    expect(() => call(IPC.tabsOpenTest, 'app://ok', 61)).toThrow(/count/)
    expect(() => call(IPC.tabsOpenTest, 'app://ok', '5')).toThrow(/count/)
    expect(tabs.open).not.toHaveBeenCalled()
  })

  it('pass through latest sample and CSV export', async () => {
    const { call, metrics } = setup()
    expect(call(IPC.metricsLatest, 'app://ok')).toBeNull()
    expect(await call(IPC.metricsExportCsv, 'app://ok')).toBe('C:/x.csv')
    expect(metrics.exportCsv).toHaveBeenCalled()
  })
})

describe('MCP channels', () => {
  it('validate switches, port and audit limit before acting', () => {
    const { call, repo, mcp } = setup()
    call(IPC.accountTypesSetMcp, 'app://ok', 3, true)
    expect(repo.setAccountTypeMcp).toHaveBeenCalledWith(3, true)
    call(IPC.accountTypesSetPageControl, 'app://ok', 3, false)
    expect(repo.setAccountTypePageControl).toHaveBeenCalledWith(3, false)
    expect(() => call(IPC.accountTypesSetPageControl, 'app://ok', 3, 1)).toThrow(/enabled/)
    call(IPC.accountTypesSetAiNotes, 'app://ok', 3, '  chờ video  ')
    expect(repo.setAccountTypeAiNotes).toHaveBeenCalledWith(3, 'chờ video')
    expect(() => call(IPC.accountTypesSetAiNotes, 'app://ok', 3, 'x'.repeat(4001))).toThrow(
      /aiNotes/,
    )
    expect(() => call(IPC.accountsSetMcp, 'app://ok', 3, 'yes')).toThrow(/enabled/)
    expect(() => call(IPC.mcpSetEnabled, 'app://ok', 1)).toThrow(/enabled/)
    expect(() => call(IPC.mcpSetPort, 'app://ok', 80)).toThrow(/port/)
    expect(() => call(IPC.mcpSetPort, 'app://ok', 70000)).toThrow(/port/)
    expect(() => call(IPC.mcpAudit, 'app://ok', 0)).toThrow(/limit/)
    expect(mcp.setPort).not.toHaveBeenCalled()
    call(IPC.mcpAudit, 'app://ok')
    expect(mcp.audit).toHaveBeenCalledWith(200)
    call(IPC.mcpSetPort, 'app://ok', 47821)
    expect(mcp.setPort).toHaveBeenCalledWith(47821)
  })

  it('reject MCP settings calls from web pages', () => {
    const { call, mcp } = setup()
    expect(() => call(IPC.mcpStatus, 'https://evil.example')).toThrow(/untrusted/)
    expect(() => call(IPC.mcpRegenerateToken, 'https://evil.example')).toThrow(/untrusted/)
    expect(mcp.regenerateToken).not.toHaveBeenCalled()
  })
})

describe('update channels', () => {
  it('pass through for the app page and refuse other senders', async () => {
    const { call, updates } = setup()
    expect(await call(IPC.updatesState, 'app://ok')).toEqual({ status: 'idle' })
    await call(IPC.updatesDownload, 'app://ok')
    await call(IPC.updatesInstall, 'app://ok')
    await call(IPC.whatsNewGet, 'app://ok')
    await call(IPC.whatsNewDismiss, 'app://ok')
    expect(updates.download).toHaveBeenCalledOnce()
    expect(updates.install).toHaveBeenCalledOnce()
    expect(updates.dismissWhatsNew).toHaveBeenCalledOnce()
    expect(() => call(IPC.updatesInstall, 'https://evil.example')).toThrow(/untrusted/)
    expect(updates.install).toHaveBeenCalledOnce()
  })

  it('checks for updates on demand and returns the new state, and reports the app version', async () => {
    const { call, updates } = setup()
    expect(await call(IPC.updatesCheck, 'app://ok')).toEqual({ status: 'idle' })
    expect(updates.check).toHaveBeenCalledOnce()
    expect(await call(IPC.appVersion, 'app://ok')).toBe('1.2.3')
    expect(() => call(IPC.updatesCheck, 'https://evil.example')).toThrow(/untrusted/)
    expect(updates.check).toHaveBeenCalledOnce()
  })

  it('accepts only vi or en as the UI language', () => {
    const { call, updates } = setup()
    call(IPC.appSetLanguage, 'app://ok', 'en')
    expect(updates.setLanguage).toHaveBeenCalledWith('en')
    expect(() => call(IPC.appSetLanguage, 'app://ok', 'fr')).toThrow()
    expect(() => call(IPC.appSetLanguage, 'https://evil.example', 'vi')).toThrow(/untrusted/)
    expect(updates.setLanguage).toHaveBeenCalledOnce()
  })

  it('changes the theme only to a known choice, and only while unlocked', () => {
    const { call, theme, unlocked } = setup()
    expect(call(IPC.themeSet, 'app://ok', 'dark')).toEqual({ choice: 'dark', theme: 'dark' })
    expect(theme.set).toHaveBeenCalledWith('dark')
    expect(() => call(IPC.themeSet, 'app://ok', 'purple')).toThrow(/must be one of/)
    unlocked.value = false
    expect(call(IPC.themeGet, 'app://ok')).toEqual({ choice: 'modern', theme: 'modern' })
    expect(() => call(IPC.themeSet, 'app://ok', 'light')).toThrow(/locked/)
    expect(theme.set).toHaveBeenCalledOnce()
  })

  it('refuse every data channel while locked, but allow unlocking and updates', async () => {
    const { call, repo, tabs, security, unlocked } = setup()
    unlocked.value = false
    expect(() => call(IPC.accountsList, 'app://ok')).toThrow(/locked/)
    expect(() => call(IPC.tabsOpen, 'app://ok', 11)).toThrow(/locked/)
    expect(() => call(IPC.mcpStatus, 'app://ok')).toThrow(/locked/)
    expect(() => call(IPC.accountsCopy, 'app://ok', 1, 'password')).toThrow(/locked/)
    expect(() => call(IPC.vaultChangePin, 'app://ok', '123456', '654321')).toThrow(/locked/)
    expect(repo.listAccounts).not.toHaveBeenCalled()
    expect(tabs.open).not.toHaveBeenCalled()
    await call(IPC.vaultUnlock, 'app://ok', '123456')
    expect(security.unlock).toHaveBeenCalledWith('123456')
    call(IPC.vaultStatus, 'app://ok')
    call(IPC.updatesState, 'app://ok')
    // Ảnh nền mờ của màn khóa đọc được khi đang khóa (Security tự trả null khi đã mở).
    call(IPC.vaultLockSnapshot, 'app://ok')
    expect(security.lockSnapshot).toHaveBeenCalledOnce()
    // Vẫn kiểm tra người gửi trước.
    expect(() => call(IPC.vaultUnlock, 'https://evil.example', 'x')).toThrow(/untrusted/)
    // Khóa tạm: mở bằng 3 tên được; đổi PIN và bật/tắt đường 3 tên thì không.
    await call(IPC.vaultUnlockUsernames, 'app://ok', ['a', 'b', 'c'])
    expect(security.unlockWithUsernames).toHaveBeenCalledWith(['a', 'b', 'c'])
    expect(() => call(IPC.vaultSetUsernameUnlock, 'app://ok', false)).toThrow(/locked/)
    expect(security.changePin).not.toHaveBeenCalled()
    // Tắt/bật PIN chỉ khi đang mở; bắt đầu lại kho (màn lỗi kho) được khi khóa.
    expect(() => call(IPC.vaultDisablePin, 'app://ok', '123456')).toThrow(/locked/)
    expect(() => call(IPC.vaultEnablePin, 'app://ok', '123456')).toThrow(/locked/)
    await call(IPC.vaultReset, 'app://ok')
    expect(security.resetVault).toHaveBeenCalledOnce()
  })

  it('validate the PIN for turning the PIN on/off and for proxy export', () => {
    const { call, security, proxies } = setup()
    expect(() => call(IPC.vaultEnablePin, 'app://ok', '12345')).toThrow(/6 digits/)
    expect(() => call(IPC.vaultDisablePin, 'app://ok', 123456)).toThrow()
    expect(() => call(IPC.vaultDisablePin, 'app://ok', 'x'.repeat(2000))).toThrow(/too long/)
    expect(security.enablePin).not.toHaveBeenCalled()
    expect(security.disablePin).not.toHaveBeenCalled()
    call(IPC.vaultEnablePin, 'app://ok', '000123')
    expect(security.enablePin).toHaveBeenCalledWith('000123')
    call(IPC.vaultDisablePin, 'app://ok', '000123')
    expect(security.disablePin).toHaveBeenCalledWith('000123')
    call(IPC.proxiesExportFile, 'app://ok', null)
    expect(proxies.exportFile).toHaveBeenCalledWith(null)
    expect(() => call(IPC.proxiesExportFile, 'app://ok', 5)).toThrow()
  })

  it('validate PIN, names and switches before reaching security', () => {
    const { call, security } = setup()
    for (const bad of ['12345', '1234567', 'abcdef', ' 123456', '12 456'])
      expect(() => call(IPC.vaultChangePin, 'app://ok', '123456', bad)).toThrow(/newPin/)
    expect(() => call(IPC.vaultChangePin, 'app://ok', 123456, '654321')).toThrow(/oldPin/)
    expect(() => call(IPC.vaultUnlock, 'app://ok', 123456)).toThrow()
    expect(() => call(IPC.vaultUnlockUsernames, 'app://ok', ['a', 'b'])).toThrow()
    expect(() => call(IPC.vaultUnlockUsernames, 'app://ok', ['a', 'b', 'c', 'd'])).toThrow()
    expect(() => call(IPC.vaultUnlockUsernames, 'app://ok', ['a', 'b', 1])).toThrow()
    expect(() => call(IPC.vaultUnlockUsernames, 'app://ok', 'a,b,c')).toThrow()
    expect(() => call(IPC.vaultChangePin, 'app://ok', 'x'.repeat(2000), '123456')).toThrow()
    expect(() => call(IPC.vaultSetUsernameUnlock, 'app://ok', 'no')).toThrow()
    expect(security.unlock).not.toHaveBeenCalled()
    expect(security.unlockWithUsernames).not.toHaveBeenCalled()
    expect(security.changePin).not.toHaveBeenCalled()
    expect(security.setUsernameUnlock).not.toHaveBeenCalled()

    call(IPC.vaultChangePin, 'app://ok', '123456', '000123')
    expect(security.changePin).toHaveBeenCalledWith('123456', '000123')
    call(IPC.vaultSetUsernameUnlock, 'app://ok', false)
    expect(security.setUsernameUnlock).toHaveBeenCalledWith(false)
  })

  it('validate vault and secret input before reaching security', () => {
    const { call, security } = setup()
    expect(() => call(IPC.vaultSetup, 'app://ok', 'mat-khau-dai')).toThrow(/6 digits/)
    expect(() => call(IPC.vaultSetup, 'app://ok', 123)).toThrow()
    expect(() => call(IPC.vaultUnlock, 'app://ok', 'x'.repeat(2000))).toThrow(/too long/)
    expect(() => call(IPC.vaultChangePin, 'app://ok', 'old', 'short')).toThrow(/newPin/)
    expect(() => call(IPC.vaultSetAutoLock, 'app://ok', -1)).toThrow()
    expect(() => call(IPC.vaultSetAutoLock, 'app://ok', 1.5)).toThrow()
    expect(() => call(IPC.accountsSetSecrets, 'app://ok', 1, { uid: 'x' })).toThrow(/unknown key/)
    expect(() => call(IPC.accountsSetSecrets, 'app://ok', 1, { totpSecret: 'abc' })).toThrow()
    expect(() => call(IPC.accountsCopy, 'app://ok', 1, 'cookie')).toThrow()
    expect(() => call(IPC.accountsTotp, 'app://ok', 0)).toThrow()
    expect(security.setup).not.toHaveBeenCalled()
    expect(security.setSecrets).not.toHaveBeenCalled()
    expect(security.copy).not.toHaveBeenCalled()

    call(IPC.vaultSetup, 'app://ok', '013579')
    expect(security.setup).toHaveBeenCalledWith('013579')
    call(IPC.accountsSetSecrets, 'app://ok', 3, {
      password: 'p@ss',
      totpSecret: 'jbsw y3dp ehpk 3pxp',
    })
    expect(security.setSecrets).toHaveBeenCalledWith(3, {
      password: 'p@ss',
      totpSecret: 'JBSWY3DPEHPK3PXP',
    })
    call(IPC.accountsCopy, 'app://ok', 3, 'totp')
    expect(security.copy).toHaveBeenCalledWith(3, 'totp')
    call(IPC.vaultSetAutoLock, 'app://ok', 0)
    expect(security.setAutoLockMinutes).toHaveBeenCalledWith(0)
  })

  it('reveals saved passwords only for a valid id, a trusted page and an open app', () => {
    const { call, security, proxies, unlocked } = setup()
    expect(call(IPC.accountsRevealPassword, 'app://ok', 3)).toBe('p@ss')
    expect(security.revealPassword).toHaveBeenCalledExactlyOnceWith(3)
    expect(call(IPC.proxiesRevealPassword, 'app://ok', 2)).toBe('px')
    for (const channel of [IPC.accountsRevealPassword, IPC.proxiesRevealPassword]) {
      expect(() => call(channel, 'app://ok', '3')).toThrow()
      expect(() => call(channel, 'https://evil.test/', 3)).toThrow(/untrusted/)
    }
    unlocked.value = false
    expect(() => call(IPC.accountsRevealPassword, 'app://ok', 3)).toThrow(LockedError)
    expect(() => call(IPC.proxiesRevealPassword, 'app://ok', 2)).toThrow(LockedError)
    expect(security.revealPassword).toHaveBeenCalledOnce()
    expect(proxies.revealPassword).toHaveBeenCalledOnce()
  })

  it('checks draft cookies before writing them to a file', async () => {
    const { call, cookies } = setup()
    const cookie = { name: 'a', value: '1', domain: '.x.com', path: '/' }
    expect(() => call(IPC.cookiesSaveRecordsFile, 'app://ok', [], 'json')).toThrow(/records/)
    expect(() => call(IPC.cookiesSaveRecordsFile, 'app://ok', [{ name: '' }], 'json')).toThrow()
    expect(() => call(IPC.cookiesSaveRecordsFile, 'app://ok', [cookie], 'exe')).toThrow()
    expect(cookies.saveRecords).not.toHaveBeenCalled()
    await call(IPC.cookiesSaveRecordsFile, 'app://ok', [cookie], 'json')
    expect(cookies.saveRecords).toHaveBeenCalledOnce()
    await call(IPC.cookiesPickFile, 'app://ok')
    expect(cookies.pickFile).toHaveBeenCalledOnce()
  })

  it('moves many accounts to the trash and closes their tabs', () => {
    const { call, repo, tabs } = setup()
    expect(call(IPC.accountsRemoveMany, 'app://ok', [3, 4])).toBe(2)
    expect(repo.removeAccounts).toHaveBeenCalledWith([3, 4])
    expect(tabs.closeMany).toHaveBeenCalledWith([3, 4])
    expect(() => call(IPC.accountsRemoveMany, 'app://ok', [])).toThrow(/ids/)
    expect(() => call(IPC.accountsRemoveMany, 'app://ok', [3, 3])).toThrow(/ids/)
    expect(() => call(IPC.accountsRemoveMany, 'app://ok', 'x')).toThrow(/ids/)
  })

  it('edits many accounts, tells lifecycle about each one and returns a count', () => {
    const { call, repo, lifecycle } = setup()
    expect(call(IPC.accountsUpdateMany, 'app://ok', [3, 4], { alwaysOn: true })).toBe(2)
    expect(repo.updateAccounts).toHaveBeenCalledWith([3, 4], { alwaysOn: true })
    expect(lifecycle.accountChanged).toHaveBeenCalledTimes(2)
    expect(() => call(IPC.accountsUpdateMany, 'app://ok', [3], {})).toThrow(/patch/)
    expect(() => call(IPC.accountsUpdateMany, 'app://ok', [], { alwaysOn: true })).toThrow(/ids/)
  })

  it('switches the account of an open browser, checking both ids', () => {
    const { call, tabs } = setup()
    call(IPC.tabsSwitchAccount, 'app://ok', 3, 4)
    expect(tabs.switchAccount).toHaveBeenCalledWith(3, 4)
    call(IPC.tabsOpenIn, 'app://ok', 4, -1)
    expect(tabs.openIn).toHaveBeenCalledWith(4, -1)
    expect(() => call(IPC.tabsOpenIn, 'app://ok', -1, 3)).toThrow()
    expect(() => call(IPC.tabsOpenIn, 'app://ok', 4, 0)).toThrow(/browserId/)
    expect(() => call(IPC.tabsSwitchAccount, 'app://ok', 3, '4')).toThrow(/toId/)
    expect(() => call(IPC.tabsSwitchAccount, 'app://ok', 0, 4)).toThrow(/fromId/)
    expect(() => call(IPC.tabsSwitchAccount, 'app://bad', 3, 4)).toThrow()
  })

  it('opens empty browsers, saves their pages, and takes their negative ids for tab actions', async () => {
    const { call, tabs, blanks, pageKeys } = setup()
    expect(call(IPC.tabsOpenBlank, 'app://ok', 2)).toBe(-1)
    expect(blanks.open).toHaveBeenCalledWith(2)
    const saved = { accountId: 17, moved: false }
    await expect(
      call(IPC.tabsSaveAccount, 'app://ok', -1, 5, { typeId: 2 }, { account: 3, move: true }),
    ).resolves.toEqual(saved)
    expect(blanks.save).toHaveBeenCalledWith(-1, 5, { typeId: 2 }, { account: 3, move: true })
    // Trang còn bị hộp thoại che: khung app gọi `focusPage` khi trang hiện lại.
    expect(pageKeys.focusPage).not.toHaveBeenCalled()
    call(IPC.tabsFocusPage, 'app://ok')
    expect(pageKeys.focusPage).toHaveBeenCalledTimes(1)
    expect(() => call(IPC.tabsFocusPage, 'app://bad')).toThrow()
    const target = { name: 'Thư', homeUrl: 'https://mail.test/' }
    await call(IPC.tabsCheckSave, 'app://ok', 4, 5, target)
    expect(blanks.check).toHaveBeenCalledWith(4, 5, target)
    for (const bad of [2, {}, { typeId: 0 }, { typeId: 2, name: 'x' }, { ...target, homeUrl: 'x' }])
      expect(() => call(IPC.tabsCheckSave, 'app://ok', 4, 5, bad)).toThrow()
    for (const bad of [null, { move: false }, { account: 'x' }, { force: true }])
      expect(() => call(IPC.tabsSaveAccount, 'app://ok', 4, 5, { typeId: 2 }, bad)).toThrow()
    expect(() => call(IPC.tabsCheckSave, 'app://bad', 4, 5, target)).toThrow()
    await call(IPC.tabsSetBlankProxy, 'app://ok', -1, 4)
    expect(blanks.setProxy).toHaveBeenLastCalledWith(-1, 4)
    await call(IPC.tabsSetBlankProxy, 'app://ok', -1, null)
    expect(blanks.setProxy).toHaveBeenLastCalledWith(-1, null)
    expect(() => call(IPC.tabsSetBlankProxy, 'app://ok', -1, -4)).toThrow(/proxyId/)
    expect(() => call(IPC.tabsSetBlankProxy, 'app://bad', -1, 4)).toThrow()
    call(IPC.tabsSwitchAccount, 'app://ok', -1, 4)
    expect(tabs.switchAccount).toHaveBeenCalledWith(-1, 4)
    call(IPC.tabsClose, 'app://ok', -1)
    expect(tabs.close).toHaveBeenCalledWith(-1)
    expect(() => call(IPC.tabsOpenBlank, 'app://ok', -2)).toThrow(/typeId/)
    expect(() => call(IPC.tabsSaveAccount, 'app://ok', 0, 5, { typeId: 2 }, {})).toThrow(
      /browserId/,
    )
    expect(() => call(IPC.tabsSaveAccount, 'app://ok', -1, 'x', { typeId: 2 }, {})).toThrow(
      /pageId/,
    )
    expect(() => call(IPC.tabsSwitchAccount, 'app://ok', 3, -1)).toThrow(/toId/)
    expect(() => call(IPC.tabsOpen, 'app://ok', -1)).toThrow(/id/)
    expect(() => call(IPC.tabsSaveAccount, 'app://bad', -1, 5, { typeId: 2 }, {})).toThrow()
  })

  it('counts and copies account cookies, checking the input', async () => {
    const { call, cookies } = setup()
    await expect(call(IPC.accountsCookieCounts, 'app://ok', 2)).resolves.toEqual({ 3: 12 })
    expect(cookies.counts).toHaveBeenCalledWith(2)
    await expect(call(IPC.accountsCopyCookies, 'app://ok', 3, 'header')).resolves.toBe(12)
    expect(cookies.copy).toHaveBeenCalledWith(3, 'header')
    expect(() => call(IPC.accountsCopyCookies, 'app://ok', 3, 'xml')).toThrow(/format/)
    await call(IPC.accountsSaveCookies, 'app://ok', 3, 'netscape')
    expect(cookies.copyToFile).toHaveBeenCalledWith(3, 'netscape')
    expect(() => call(IPC.accountsSaveCookies, 'app://ok', 3, 'xml')).toThrow(/format/)
    expect(() => call(IPC.accountsCookieCounts, 'app://ok', -1)).toThrow(/typeId/)
  })

  it('edits, imports and exports the cookies of an account, checking every input', async () => {
    const { call, cookies } = setup()
    await call(IPC.cookiesList, 'app://ok', 3)
    expect(cookies.list).toHaveBeenCalledWith(3)
    // Trình duyệt "Trống" (id âm) cũng mở được hộp Cookie.
    await call(IPC.cookiesList, 'app://ok', -1)
    expect(cookies.list).toHaveBeenLastCalledWith(-1)
    expect(() => call(IPC.cookiesList, 'app://ok', 0)).toThrow(/id/)
    const cookie = { name: 'sid', value: 'v', domain: 'muse.ai' }
    await call(IPC.cookiesSave, 'app://ok', 3, cookie, null)
    expect(cookies.save).toHaveBeenCalledWith(
      3,
      expect.objectContaining({ name: 'sid', hostOnly: true, path: '/', session: true }),
      null,
    )
    await call(IPC.cookiesSave, 'app://ok', 3, cookie, {
      name: 'old',
      domain: 'muse.ai',
      path: '/',
      secure: false,
    })
    expect(cookies.save).toHaveBeenLastCalledWith(3, expect.anything(), {
      name: 'old',
      domain: 'muse.ai',
      path: '/',
      secure: false,
    })
    expect(() => call(IPC.cookiesSave, 'app://ok', 3, { ...cookie, name: 'a b' }, null)).toThrow(
      /name/,
    )
    const key = { name: 'sid', domain: 'muse.ai', path: '/', secure: false }
    await call(IPC.cookiesRemove, 'app://ok', 3, [key])
    expect(cookies.remove).toHaveBeenCalledWith(3, [key])
    expect(() => call(IPC.cookiesRemove, 'app://ok', 3, [])).toThrow(/keys/)
    await call(IPC.cookiesUndoRemove, 'app://ok', 3)
    expect(cookies.undoRemove).toHaveBeenCalledWith(3)
    await call(IPC.cookiesImportText, 'app://ok', 3, JSON.stringify([cookie]))
    expect(cookies.importRecords).toHaveBeenCalledWith(3, [
      expect.objectContaining({ name: 'sid' }),
    ])
    expect(() => call(IPC.cookiesImportText, 'app://ok', 3, 'garbage')).toThrow(/text/)
    await call(IPC.cookiesImportFile, 'app://ok', 3)
    expect(cookies.importFile).toHaveBeenCalledWith(3)
    await call(IPC.cookiesExportText, 'app://ok', 3, [key], 'netscape')
    expect(cookies.exportText).toHaveBeenCalledWith(3, [key], 'netscape')
    expect(() => call(IPC.cookiesExportText, 'app://ok', 3, [key], 'xml')).toThrow(/format/)
    expect(() => call(IPC.cookiesExportText, 'app://ok', 3, null, 'json')).toThrow(/keys/)
    await call(IPC.cookiesExportFile, 'app://ok', 3, [key], 'json')
    expect(cookies.exportFile).toHaveBeenCalledWith(3, [key], 'json')
    expect(() => call(IPC.cookiesList, 'app://ok', 0)).toThrow(/id/)
  })

  it('reads and saves one shared set of table columns', () => {
    const { call, columns } = setup()
    expect(call(IPC.accountColumnsGet, 'app://ok')).toEqual(['id', 'nickname'])
    expect(columns.get).toHaveBeenCalledWith()
    expect(call(IPC.accountColumnsSet, 'app://ok', ['memory', 'bogus', 'type'])).toEqual([
      'memory',
      'type',
    ])
    expect(columns.set).toHaveBeenCalledWith(['memory', 'type'])
    expect(() => call(IPC.accountColumnsSet, 'app://ok', ['bogus'])).toThrow(/columns/)
  })

  it('purges accounts, wipes their site data and returns only a count', async () => {
    const { call, repo, partitions } = setup()
    await expect(call(IPC.accountsPurge, 'app://ok', [1, 2])).resolves.toBe(2)
    expect(repo.purgeAccounts).toHaveBeenCalledWith([1, 2])
    expect(partitions.clear).toHaveBeenCalledWith(['uid-a', 'uid-b'])
    await expect(call(IPC.accountTypesPurge, 'app://ok', 9)).resolves.toBe(1)
    expect(partitions.clear).toHaveBeenLastCalledWith(['uid-c'])
    await expect(call(IPC.trashEmpty, 'app://ok')).resolves.toBe(0)
  })

  it('validates reorder and restore input', () => {
    const { call, repo } = setup()
    call(IPC.accountsReorder, 'app://ok', 5, [2, 1])
    expect(repo.reorderAccounts).toHaveBeenCalledWith(5, [2, 1])
    call(IPC.accountTypesReorder, 'app://ok', [7, 6])
    expect(repo.reorderAccountTypes).toHaveBeenCalledWith([7, 6])
    expect(() => call(IPC.accountsReorder, 'app://ok', 'x', [1])).toThrow(/typeId/)
    expect(call(IPC.accountsRestore, 'app://ok', [4])).toBe(1)
    expect(() => call(IPC.accountTypesRestore, 'app://ok', -1)).toThrow(/id/)
  })

  it('blocks trash channels while locked', () => {
    const { call, repo, unlocked } = setup()
    unlocked.value = false
    expect(() => call(IPC.trashList, 'app://ok')).toThrow(/locked/)
    expect(() => call(IPC.accountsPurge, 'app://ok', [1])).toThrow(/locked/)
    expect(repo.purgeAccounts).not.toHaveBeenCalled()
  })
})

describe('tab lifecycle channels', () => {
  it('validate settings and per-account patches, and open newly pinned accounts', () => {
    const { call, lifecycle, repo } = setup()
    const ok = {
      sleepAfterMinutes: 20,
      closeAfterMinutes: 60,
      ramCapPercent: 50,
      rotationMinutes: 5,
    }
    expect(call(IPC.tabsLifecycleGet, 'app://ok')).toEqual(ok)
    call(IPC.tabsLifecycleSet, 'app://ok', ok)
    expect(lifecycle.set).toHaveBeenCalledWith(ok)
    expect(() => call(IPC.tabsLifecycleSet, 'app://ok', { ...ok, closeAfterMinutes: 10 })).toThrow(
      ValidationError,
    )
    expect(() => call(IPC.accountsSetLifecycle, 'app://ok', 1, { alwaysOn: 1 })).toThrow(
      ValidationError,
    )
    call(IPC.accountsSetLifecycle, 'app://ok', 3, { alwaysOn: true })
    expect(repo.setAccountLifecycle).toHaveBeenCalledWith(3, { alwaysOn: true })
    expect(lifecycle.accountChanged).toHaveBeenCalledWith({ id: 3, alwaysOn: true })
    expect(() => call(IPC.tabsLifecycleGet, 'https://evil/')).toThrow()
  })
})

describe('download channels', () => {
  it('validates ids and the confirm flag', async () => {
    const { call, downloads } = setup()
    expect(call(IPC.downloadsList, 'app://ok')).toEqual([])
    call(IPC.downloadsPause, 'app://ok', 3)
    call(IPC.downloadsResume, 'app://ok', 3)
    call(IPC.downloadsCancel, 'app://ok', 3)
    call(IPC.downloadsShowInFolder, 'app://ok', 3)
    call(IPC.downloadsRemove, 'app://ok', [3, 4])
    expect(downloads.remove).toHaveBeenCalledWith([3, 4])
    expect(call(IPC.downloadsClear, 'app://ok')).toBe(2)
    await call(IPC.downloadsOpen, 'app://ok', 3, true)
    expect(downloads.open).toHaveBeenCalledWith(3, true)
    expect(downloads.pause).toHaveBeenCalledWith(3)
    expect(() => call(IPC.downloadsOpen, 'app://ok', 3, 'yes')).toThrow(ValidationError)
    expect(() => call(IPC.downloadsRemove, 'app://ok', [-1])).toThrow(ValidationError)
  })

  it('is blocked while locked', () => {
    const { call, unlocked } = setup()
    unlocked.value = false
    expect(() => call(IPC.downloadsList, 'app://ok')).toThrow(LockedError)
  })
})

describe('video cookie channels', () => {
  const FB = 'https://www.facebook.com/watch?v=1'

  it('checks the link, the text and the account', () => {
    const { call, videos } = setup()
    call(IPC.videosCookiesSave, 'app://ok', FB, 'xs=1')
    expect(videos.cookies.saveText).toHaveBeenCalledWith(FB, 'xs=1')
    call(IPC.videosCookiesAi, 'app://ok', FB, 'yes')
    expect(videos.cookies.setAi).toHaveBeenCalledWith(FB, false)
    expect(() => call(IPC.videosCookiesSave, 'app://ok', FB, 1)).toThrow()
    expect(() => call(IPC.videosCookiesSave, 'app://ok', 'file:///c:/a', 'xs=1')).toThrow()
    expect(() => call(IPC.videosCookiesAccount, 'app://ok', FB, -1)).toThrow()
    expect(() => call(IPC.videosCookies, 'https://evil.example', FB)).toThrow()
    call(IPC.videosInfo, 'app://ok', FB, true)
    expect(videos.info).toHaveBeenLastCalledWith(FB, true)
  })
})

describe('proxy channels', () => {
  const OK = 'app://ok'
  it('validates proxy input and ids', async () => {
    const { call, proxies } = setup()
    const input = {
      name: '',
      protocol: 'socks5',
      host: 'H.example',
      port: 1080,
      username: '',
      notes: '',
    }
    expect(await call(IPC.proxiesCreate, OK, input)).toMatchObject({
      host: 'h.example',
      name: 'h.example:1080',
    })
    expect(() => call(IPC.proxiesCreate, OK, { ...input, port: 0 })).toThrow()
    expect(() => call(IPC.proxiesRemove, OK, ['x'])).toThrow()
    expect(() => call(IPC.proxiesImportText, OK, 5)).toThrow()
    expect(() => call(IPC.proxiesImportCommit, OK, 'bad', {})).toThrow()
    await call(IPC.proxiesTest, OK, input, null)
    expect(proxies.test).toHaveBeenCalledWith(expect.objectContaining({ host: 'h.example' }), null)
  })

  it('re-applies proxies after a bulk proxy change only', async () => {
    const { call, proxies } = setup()
    await call(IPC.accountsUpdateMany, OK, [3, 4], { notes: 'x' })
    expect(proxies.accountsChanged).not.toHaveBeenCalled()
    await call(IPC.accountsUpdateMany, OK, [3, 4], { proxyId: null })
    expect(proxies.accountsChanged).toHaveBeenCalledWith([3, 4])
  })
})

describe('AI indicator IPC', () => {
  it('stops and resumes AI in given browsers or everywhere, and checks input', () => {
    const { call, ai } = setup()
    call(IPC.aiStop, 'app://ok', [3, -1])
    expect(ai.stop).toHaveBeenCalledWith([3, -1])
    call(IPC.aiResume, 'app://ok', null)
    expect(ai.resume).toHaveBeenCalledWith(null)
    for (const bad of [[], [0], ['1'], 3, undefined])
      expect(() => call(IPC.aiStop, 'app://ok', bad)).toThrow(ValidationError)
    expect(() => call(IPC.aiStop, 'https://muse.ai/', null)).toThrow()
  })

  it('checks the size and drag distance sent by the overlay', () => {
    const { call, ai } = setup()
    call(IPC.aiOverlaySize, 'app://ok', 'pill', { width: 300.2, height: 40 })
    expect(ai.setSize).toHaveBeenCalledWith('pill', { width: 301, height: 40 })
    call(IPC.aiMovePanel, 'app://ok', -12, 7)
    expect(ai.movePanel).toHaveBeenCalledWith(-12, 7)
    expect(() => call(IPC.aiOverlaySize, 'app://ok', 'x', { width: 1, height: 1 })).toThrow()
    expect(() => call(IPC.aiOverlaySize, 'app://ok', 'pill', { width: 5000, height: 1 })).toThrow()
    expect(() => call(IPC.aiMovePanel, 'app://ok', NaN, 0)).toThrow(ValidationError)
  })
})

describe('Muse usage IPC', () => {
  it('lists and reads again, checking ids and the sender', () => {
    const { call, muse } = setup()
    expect(call(IPC.museList, 'app://ok')).toEqual([])
    call(IPC.museRead, 'app://ok', [3, 4])
    expect(muse.request).toHaveBeenCalledWith([3, 4], ['quota', 'chats'])
    for (const bad of [[], [0], ['1'], 3, undefined])
      expect(() => call(IPC.museRead, 'app://ok', bad)).toThrow(ValidationError)
    expect(() => call(IPC.museRead, 'https://muse.ai/', [3])).toThrow()
    expect(() => call(IPC.museList, 'https://muse.ai/')).toThrow()
  })
})

describe('page shortcuts and find in page', () => {
  it('run the shortcut, then put the cursor back in the page or in the app', () => {
    const { call, tabs, pageKeys } = setup()
    expect(call(IPC.tabsPageShortcut, 'app://ok', -1, 'nextPage')).toBe(true)
    expect(tabs.runPageShortcut).toHaveBeenCalledWith(-1, 'nextPage')
    expect(pageKeys.focusPage).toHaveBeenCalledTimes(1)
    call(IPC.tabsPageShortcut, 'app://ok', 3, 'newPage')
    expect(pageKeys.focusAddress).toHaveBeenCalledWith(3)
    tabs.runPageShortcut.mockReturnValueOnce(false)
    expect(call(IPC.tabsPageShortcut, 'app://ok', 3, 'closePage')).toBe(false)
    expect(pageKeys.focusPage).toHaveBeenCalledTimes(1)
    expect(() => call(IPC.tabsPageShortcut, 'app://ok', 3, 'quit')).toThrow(ValidationError)
  })

  it('check the text to find and focus the page only when asked', () => {
    const { call, pageKeys } = setup()
    call(IPC.findStart, 'app://ok', 3, 'an', false)
    expect(pageKeys.find).toHaveBeenCalledWith(3, 'an', false)
    for (const text of [null, 5, 'x'.repeat(501)])
      expect(() => call(IPC.findStart, 'app://ok', 3, text, true)).toThrow(ValidationError)
    call(IPC.findStop, 'app://ok', false)
    expect(pageKeys.stopFind).toHaveBeenCalledTimes(1)
    expect(pageKeys.focusPage).not.toHaveBeenCalled()
    call(IPC.findStop, 'app://ok', true)
    expect(pageKeys.focusPage).toHaveBeenCalledTimes(1)
  })

  it('checks notification input and runs every channel as the user', () => {
    const { activity, call } = setup()
    call(IPC.activityList, 'app://ok', { limit: 50, accountId: null })
    expect(activity.list).toHaveBeenCalledWith({ limit: 50, accountId: null })
    call(IPC.activitySetRead, 'app://ok', null, true)
    call(IPC.activitySetRead, 'app://ok', [1, 2], false)
    expect(activity.setRead.mock.calls).toEqual([
      [null, true],
      [[1, 2], false],
    ])
    call(IPC.activityRemove, 'app://ok', 3)
    expect(activity.remove).toHaveBeenCalledWith(3)
    for (const bad of [null, {}, { limit: 0, accountId: null }, { limit: 5, accountId: 'x' }])
      expect(() => call(IPC.activityList, 'app://ok', bad)).toThrow()
    expect(() => call(IPC.activitySetRead, 'app://ok', ['1'], true)).toThrow()
    expect(() => call(IPC.activitySetRead, 'app://ok', null, 'yes')).toThrow()
    expect(() => call(IPC.activityRemove, 'app://ok', 'x')).toThrow()
    expect(() =>
      call(IPC.activityList, 'https://evil.example', { limit: 5, accountId: null }),
    ).toThrow()
    expect(activity.asUser).toHaveBeenCalled()
  })

  it('alerts: checked kind and id, own app only', () => {
    const { alerts, call } = setup()
    call(IPC.alertsList, 'app://ok')
    expect(alerts.page).toHaveBeenCalled()
    call(IPC.alertsDismiss, 'app://ok', 'signedOut', 4)
    expect(alerts.dismiss).toHaveBeenCalledWith('signedOut', 4)
    expect(call(IPC.alertsToastSet, 'app://ok', false)).toBe(false)
    expect(() => call(IPC.alertsDismiss, 'app://ok', 'other', 4)).toThrow()
    expect(() => call(IPC.alertsDismiss, 'app://ok', 'signedOut', '4')).toThrow()
    expect(() => call(IPC.alertsToastSet, 'app://ok', 'yes')).toThrow()
    expect(() => call(IPC.alertsList, 'https://evil.example')).toThrow()
  })
  it('background: checked patch, own app only', () => {
    const { background, call } = setup()
    expect(call(IPC.appBehaviorGet, 'app://ok')).toEqual({
      closeToTray: true,
      startWithWindows: false,
      ...onStartup,
    })
    call(IPC.appBehaviorSet, 'app://ok', { closeToTray: false })
    expect(background.set).toHaveBeenCalledWith({ closeToTray: false })
    expect(() => call(IPC.appBehaviorSet, 'app://ok', { closeToTray: 1 })).toThrow()
    expect(() => call(IPC.appBehaviorSet, 'app://ok', { path: 'x' })).toThrow()
    const startup = { startupMode: 'accounts', startupAccounts: [3, 1, 3] }
    call(IPC.appBehaviorSet, 'app://ok', startup)
    expect(background.set).toHaveBeenLastCalledWith({ ...startup, startupAccounts: [3, 1] })
    for (const bad of [{ startupMode: 'x' }, { startupAccounts: [-1] }, { startupAccounts: '1' }])
      expect(() => call(IPC.appBehaviorSet, 'app://ok', bad)).toThrow()
    expect(() => call(IPC.appBehaviorSet, 'https://evil.example', {})).toThrow()
  })
})
