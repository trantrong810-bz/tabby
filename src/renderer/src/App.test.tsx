import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { createMockApi, vaultStatus } from './test-api'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { makeProxy, makeTab } from './test-accounts'
import { initI18n } from './i18n'
import type { ActivityItem } from '../../shared/activity'
import type { AppShortcut } from '../../shared/ipc-contract'
import type {
  Account,
  AccountType,
  PageSave,
  TabState,
  TabsSnapshot,
  VaultStatus,
} from '../../shared/types'

function makeType(overrides: Partial<AccountType> = {}): AccountType {
  return {
    id: 1,
    name: 'Facebook',
    homeUrl: 'https://facebook.com',
    color: '#1877f2',
    icon: null,
    autoIcon: null,
    iconBg: null,
    sortOrder: 0,
    mcpEnabled: false,
    mcpPageControl: false,
    aiNotes: '',
    identityCookie: '',
    updatedAt: '2026-12-18T00:00:00.000Z',
    ...overrides,
  }
}

function makeAccount(overrides: Partial<Account> = {}): Account {
  return {
    id: 10,
    typeId: 1,
    uid: 'acc-10',
    nickname: 'acc1',
    username: 'user1',
    notes: '',
    tags: [],
    hasPassword: false,
    hasTotp: false,
    alwaysOn: false,
    sleepAfterMinutes: null,
    closeAfterMinutes: null,
    proxyId: null,
    createdAt: null,
    sortOrder: 0,
    mcpEnabled: false,
    updatedAt: '2026-12-18T00:00:00.000Z',
    ...overrides,
  }
}

/** Main gửi phím tắt cho mọi nơi đang nghe `onShortcut`. */
function shortcutBus() {
  const listeners = new Set<(name: AppShortcut) => void>()
  return {
    shortcut: (name: AppShortcut): void => listeners.forEach((listener) => listener(name)),
    onShortcut: vi.fn((listener: (name: AppShortcut) => void) => {
      listeners.add(listener)
      return () => void listeners.delete(listener)
    }),
  }
}

describe('App', () => {
  beforeEach(() => {
    window.api = createMockApi({
      listAccountTypes: vi.fn(),
      listAccounts: vi.fn(),
      searchAccounts: vi.fn(),
    })
  })

  it('renders the shell in vietnamese by default', async () => {
    vi.mocked(window.api.listAccountTypes).mockResolvedValue([])
    vi.mocked(window.api.listAccounts).mockResolvedValue([])
    const i18n = await initI18n()
    render(
      <I18nextProvider i18n={i18n}>
        <App />
      </I18nextProvider>,
    )
    expect(await screen.findByRole('heading', { name: 'Tabby', level: 1 })).toBeTruthy()
    expect(await screen.findByText(/^Chưa có loại tài khoản nào/)).toBeTruthy()
    expect(screen.getByText('Chưa mở tài khoản nào')).toBeTruthy()
  })

  it('shows the welcome screen on every launch while no account is open', async () => {
    vi.mocked(window.api.listAccountTypes).mockResolvedValue([])
    vi.mocked(window.api.listAccounts).mockResolvedValue([])
    const i18n = await initI18n()
    const first = render(
      <I18nextProvider i18n={i18n}>
        <App />
      </I18nextProvider>,
    )
    expect(
      await screen.findByRole('heading', { name: 'Chào mừng đến với Tabby', level: 1 }),
    ).toBeTruthy()
    expect(
      screen.getByText(
        'Mở không giới hạn số tài khoản cùng lúc, dễ dàng chuyển đổi mà không phải đăng nhập lại.',
      ),
    ).toBeTruthy()
    expect(screen.getByText('Chưa mở tài khoản nào')).toBeTruthy()
    first.unmount()

    render(
      <I18nextProvider i18n={i18n}>
        <App />
      </I18nextProvider>,
    )
    expect(await screen.findByText('Chào mừng đến với Tabby')).toBeTruthy()
  })

  it('switches to english', async () => {
    vi.mocked(window.api.listAccountTypes).mockResolvedValue([])
    vi.mocked(window.api.listAccounts).mockResolvedValue([])
    const i18n = await initI18n()
    const user = userEvent.setup()
    render(
      <I18nextProvider i18n={i18n}>
        <App />
      </I18nextProvider>,
    )
    await user.click(await screen.findByRole('button', { name: 'Cài đặt' }))
    await user.selectOptions(screen.getByLabelText('Ngôn ngữ'), 'en')
    expect(await screen.findByRole('heading', { name: 'Browsers' })).toBeTruthy()
  })

  it('only selects an account on click, and opens it on double click', async () => {
    const type = makeType({ id: 1, name: 'Facebook' })
    const account = makeAccount({ id: 10, typeId: 1, nickname: 'acc1', username: 'u1' })
    vi.mocked(window.api.listAccountTypes).mockResolvedValue([type])
    vi.mocked(window.api.listAccounts).mockResolvedValue([account])
    vi.mocked(window.api.listTabs).mockResolvedValue({
      tabs: [makeTab(10)],
      activeId: null,
      pageOrder: [],
    })
    const i18n = await initI18n()
    const user = userEvent.setup()
    render(
      <I18nextProvider i18n={i18n}>
        <App />
      </I18nextProvider>,
    )
    const row = await screen.findByText('#10 (acc1) - u1')
    await user.click(row)
    expect(window.api.openTab).not.toHaveBeenCalled()
    await user.dblClick(row)
    expect(window.api.openTab).toHaveBeenCalledWith(10)
  })

  it('opening an account from the sidebar while the account manager is open goes to it', async () => {
    const type = makeType({ id: 1, name: 'Facebook' })
    const account = makeAccount({ id: 10, typeId: 1, nickname: 'acc1', username: 'u1' })
    vi.mocked(window.api.listAccountTypes).mockResolvedValue([type])
    vi.mocked(window.api.listAccounts).mockResolvedValue([account])
    vi.mocked(window.api.listTabs).mockResolvedValue({
      tabs: [makeTab(10)],
      activeId: null,
      pageOrder: [],
    })
    const i18n = await initI18n()
    const user = userEvent.setup()
    render(
      <I18nextProvider i18n={i18n}>
        <App />
      </I18nextProvider>,
    )
    const row = await screen.findByText('#10 (acc1) - u1')
    await user.click(screen.getByRole('button', { name: 'Quản lý tài khoản' }))
    expect(screen.getByRole('region', { name: 'Quản lý tài khoản' })).toBeTruthy()
    await user.dblClick(row)
    expect(window.api.openTab).toHaveBeenCalledWith(10)
    expect(screen.queryByRole('region', { name: 'Quản lý tài khoản' })).toBeNull()
  })

  it('counts alerts on the bell and goes to the proxy or the signed out account', async () => {
    vi.mocked(window.api.listAccountTypes).mockResolvedValue([
      makeType({ id: 1, name: 'Facebook' }),
    ])
    vi.mocked(window.api.listAccounts).mockResolvedValue([
      makeAccount({ id: 10, nickname: 'acc1' }),
    ])
    const base = { since: new Date().toISOString(), accounts: 0, expiresOn: null }
    vi.mocked(window.api.getAlerts).mockResolvedValue({
      items: [
        { ...base, kind: 'proxyDown', targetId: 7, name: 'HN-02', typeName: null },
        { ...base, kind: 'signedOut', targetId: 10, name: 'acc1', typeName: 'Facebook' },
      ],
      unseen: 2,
    })
    const i18n = await initI18n()
    const user = userEvent.setup()
    render(
      <I18nextProvider i18n={i18n}>
        <App />
      </I18nextProvider>,
    )
    const bell = await screen.findByRole('button', { name: /^Thông báo.*2/ })
    await user.click(bell)
    await user.click(screen.getByRole('button', { name: /HN-02\s*bị lỗi/ }))
    expect(screen.getByRole('region', { name: 'Quản lý proxy' })).toBeTruthy()
    await user.click(bell)
    await user.click(screen.getByRole('button', { name: /đã bị đăng xuất/ }))
    expect(window.api.openTab).toHaveBeenCalledWith(10)
    expect(screen.queryByRole('region', { name: 'Quản lý proxy' })).toBeNull()
  })

  it('opens the bell, clears the red number, and goes to the accounts of a notification', async () => {
    const type = makeType({ id: 1, name: 'Facebook' })
    vi.mocked(window.api.listAccountTypes).mockResolvedValue([type])
    vi.mocked(window.api.listAccounts).mockResolvedValue([
      makeAccount({ id: 10, nickname: 'acc1' }),
      makeAccount({ id: 11, nickname: 'acc2' }),
      makeAccount({ id: 12, nickname: 'khac' }),
    ])
    const item: ActivityItem = {
      id: 5,
      at: new Date().toISOString(),
      actor: 'ai',
      kind: 'account',
      action: 'update',
      targetIds: [10, 11],
      name: '',
      typeName: 'Facebook',
      fields: ['notes'],
      amount: null,
      read: false,
    }
    vi.mocked(window.api.getActivity).mockResolvedValue({ items: [item], unseen: 1 })
    const i18n = await initI18n()
    const user = userEvent.setup()
    render(
      <I18nextProvider i18n={i18n}>
        <App />
      </I18nextProvider>,
    )
    const bell = await screen.findByRole('button', { name: /^Thông báo.*1/ })
    await user.click(bell)
    const panel = screen.getByRole('dialog', { name: 'Thông báo' })
    expect(window.api.markActivitySeen).toHaveBeenCalled()
    await user.click(
      within(panel).getByRole('button', { name: /AI\s*đã sửa ghi chú của\s*2 tài khoản/ }),
    )
    expect(window.api.setActivityRead).toHaveBeenCalledWith([5], true)
    expect(screen.queryByRole('dialog', { name: 'Thông báo' })).toBeNull()
    const manager = screen.getByRole('region', { name: 'Quản lý tài khoản' })
    expect(within(manager).getByText('acc2')).toBeTruthy()
    expect(within(manager).queryByText('khac')).toBeNull()

    await user.click(bell)
    await user.click(document.body)
    expect(screen.queryByRole('dialog', { name: 'Thông báo' })).toBeNull()
  })

  it('says how many accounts run in the background when no tab is being viewed', async () => {
    const type = makeType({ id: 1, name: 'Facebook' })
    const account = makeAccount({ id: 10, typeId: 1, nickname: 'acc1', username: 'u1' })
    vi.mocked(window.api.listAccountTypes).mockResolvedValue([type])
    vi.mocked(window.api.listAccounts).mockResolvedValue([account])
    vi.mocked(window.api.listTabs).mockResolvedValue({
      tabs: [
        {
          id: 10,
          url: 'https://www.facebook.com/',
          title: 'Facebook',
          status: 'running' as const,
          loading: false,
          canGoBack: false,
          canGoForward: false,
          pages: [],
          activePageId: 0,
          slot: 1,
          blank: null,
          pageSaves: {},
          zoom: 1,
        },
      ],
      activeId: null,
      pageOrder: [],
    })
    const i18n = await initI18n()
    render(
      <I18nextProvider i18n={i18n}>
        <App />
      </I18nextProvider>,
    )
    expect(await screen.findByText('Có 1 tài khoản đang chạy nền')).toBeTruthy()
    expect(screen.getByText('Chào mừng đến với Tabby')).toBeTruthy()
    expect(screen.queryByTestId('tab-area')).toBeNull()
  })

  it('shows the address bar and page area for open tabs, and closes a tab from the sidebar', async () => {
    const type = makeType({ id: 1, name: 'Facebook' })
    const account = makeAccount({ id: 10, typeId: 1, nickname: 'acc1', username: 'u1' })
    vi.mocked(window.api.listAccountTypes).mockResolvedValue([type])
    vi.mocked(window.api.listAccounts).mockResolvedValue([account])
    vi.mocked(window.api.listTabs).mockResolvedValue({
      tabs: [
        {
          id: 10,
          url: 'https://www.facebook.com/',
          title: 'Facebook',
          status: 'running' as const,
          loading: false,
          canGoBack: true,
          canGoForward: false,
          pages: [],
          activePageId: 0,
          slot: 1,
          blank: null,
          pageSaves: {},
          zoom: 1,
        },
      ],
      activeId: 10,
      pageOrder: [],
    })
    const i18n = await initI18n()
    const user = userEvent.setup()
    render(
      <I18nextProvider i18n={i18n}>
        <App />
      </I18nextProvider>,
    )
    const main = await screen.findByRole('main')
    await waitFor(() => expect(screen.getByRole('img', { name: 'đang mở' })).toBeTruthy())
    expect(screen.queryByRole('tablist', { name: 'Tab đang mở' })).toBeNull()
    expect(screen.queryByText('Chào mừng đến với Tabby')).toBeNull()
    expect(within(main).getByTestId('tab-area')).toBeTruthy()

    await user.click(within(main).getByRole('button', { name: 'Lùi' }))
    expect(window.api.goBack).toHaveBeenCalledWith(10)
    await user.click(within(main).getByRole('button', { name: 'Tải lại' }))
    expect(window.api.reload).toHaveBeenCalledWith(10)
    const input = within(main).getByLabelText('Địa chỉ trang')
    await user.clear(input)
    await user.type(input, 'muse.ai{Enter}')
    expect(window.api.navigateTab).toHaveBeenCalledWith(10, 'muse.ai')
    const row = screen.getByRole('img', { name: 'đang mở' }).closest('li')!
    await user.pointer({ keys: '[MouseRight]', target: within(row).getByRole('button') })
    await user.click(within(row).getByRole('menuitem', { name: 'Đóng' }))
    expect(window.api.closeTab).toHaveBeenCalledWith(10)
  })

  it('opens the cookie box of the account being viewed from the address bar', async () => {
    const type = makeType({ id: 1, name: 'Facebook' })
    const account = makeAccount({ id: 10, typeId: 1, nickname: 'acc1', username: 'u1' })
    vi.mocked(window.api.listAccountTypes).mockResolvedValue([type])
    vi.mocked(window.api.listAccounts).mockResolvedValue([account])
    vi.mocked(window.api.listTabs).mockResolvedValue({
      tabs: [
        {
          id: 10,
          url: 'https://www.facebook.com/',
          title: 'Facebook',
          status: 'running' as const,
          loading: false,
          canGoBack: false,
          canGoForward: false,
          pages: [],
          activePageId: 0,
          slot: 1,
          blank: null,
          pageSaves: {},
          zoom: 1,
        },
      ],
      activeId: 10,
      pageOrder: [],
    })
    const i18n = await initI18n()
    const user = userEvent.setup()
    render(
      <I18nextProvider i18n={i18n}>
        <App />
      </I18nextProvider>,
    )
    const main = await screen.findByRole('main')
    await user.click(await within(main).findByRole('button', { name: 'Cookie của tab này' }))
    expect(await screen.findByRole('dialog', { name: 'Cookie: #10 (acc1) - u1' })).toBeTruthy()
    expect(window.api.listCookies).toHaveBeenCalledWith(10)
    expect(window.api.setTabArea).toHaveBeenLastCalledWith(null)
  })

  it('hides the page while a dialog is open', async () => {
    vi.mocked(window.api.listAccountTypes).mockResolvedValue([])
    vi.mocked(window.api.listAccounts).mockResolvedValue([])
    vi.mocked(window.api.listTabs).mockResolvedValue({
      tabs: [
        {
          id: 10,
          url: 'https://x/',
          title: 'x',
          status: 'running' as const,
          loading: false,
          canGoBack: false,
          canGoForward: false,
          pages: [],
          activePageId: 0,
          slot: 1,
          blank: null,
          pageSaves: {},
          zoom: 1,
        },
      ],
      activeId: 10,
      pageOrder: [],
    })
    const i18n = await initI18n()
    const user = userEvent.setup()
    render(
      <I18nextProvider i18n={i18n}>
        <App />
      </I18nextProvider>,
    )
    await screen.findByTestId('tab-area')
    await user.click(screen.getByRole('button', { name: 'Thùng rác' }))
    expect(window.api.setTabArea).toHaveBeenLastCalledWith(null)
  })

  it('switches between tabs and the RAM screen', async () => {
    vi.mocked(window.api.listAccountTypes).mockResolvedValue([])
    vi.mocked(window.api.listAccounts).mockResolvedValue([])
    vi.mocked(window.api.listTabs).mockResolvedValue({
      tabs: [
        {
          id: 10,
          url: 'https://x/',
          title: 'x',
          status: 'running' as const,
          loading: false,
          canGoBack: false,
          canGoForward: false,
          pages: [],
          activePageId: 0,
          slot: 1,
          blank: null,
          pageSaves: {},
          zoom: 1,
        },
      ],
      activeId: 10,
      pageOrder: [],
    })
    vi.mocked(window.api.openTestTabs).mockResolvedValue(2)
    const i18n = await initI18n()
    const user = userEvent.setup()
    render(
      <I18nextProvider i18n={i18n}>
        <App />
      </I18nextProvider>,
    )
    await screen.findByTestId('tab-area')
    await user.click(screen.getByRole('button', { name: 'Cài đặt' }))
    await user.click(screen.getByRole('button', { name: 'Đo RAM' }))
    const main = await screen.findByRole('dialog', { name: 'Cài đặt' })
    expect(within(main).getByRole('heading', { name: 'Đo RAM' })).toBeTruthy()
    // Trang web ẩn khi hộp Cài đặt mở để không che hộp.
    expect(window.api.setTabArea).toHaveBeenLastCalledWith(null)

    await user.click(within(main).getByRole('button', { name: 'Mở 10 tab thử' }))
    expect(window.api.openTestTabs).toHaveBeenCalledWith(10)
    await user.click(within(main).getByRole('button', { name: 'Xuất CSV' }))
    expect(window.api.exportMetricsCsv).toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: 'Đóng cài đặt' }))
    expect(screen.queryByRole('dialog', { name: 'Cài đặt' })).toBeNull()
    expect(window.api.setTabArea).toHaveBeenLastCalledWith(expect.objectContaining({ x: 0 }))
  })

  it('opens the MCP screen and goes back to tabs', async () => {
    vi.mocked(window.api.listAccountTypes).mockResolvedValue([])
    vi.mocked(window.api.listAccounts).mockResolvedValue([])
    vi.mocked(window.api.listTabs).mockResolvedValue({
      tabs: [
        {
          id: 10,
          url: 'https://x/',
          title: 'x',
          status: 'running' as const,
          loading: false,
          canGoBack: false,
          canGoForward: false,
          pages: [],
          activePageId: 0,
          slot: 1,
          blank: null,
          pageSaves: {},
          zoom: 1,
        },
      ],
      activeId: 10,
      pageOrder: [],
    })
    const i18n = await initI18n()
    const user = userEvent.setup()
    render(
      <I18nextProvider i18n={i18n}>
        <App />
      </I18nextProvider>,
    )
    await screen.findByTestId('tab-area')
    await user.click(screen.getByRole('button', { name: 'Cài đặt' }))
    await user.click(screen.getByRole('button', { name: 'MCP cho AI' }))
    const main = await screen.findByRole('dialog', { name: 'Cài đặt' })
    expect(main.querySelector('.mcp-screen')).toBeTruthy()
    // Trang web ẩn khi hộp Cài đặt mở để không che hộp.
    expect(window.api.setTabArea).toHaveBeenLastCalledWith(null)
    await user.click(screen.getByRole('button', { name: 'Đóng cài đặt' }))
    expect(screen.queryByRole('dialog', { name: 'Cài đặt' })).toBeNull()
    expect(window.api.setTabArea).toHaveBeenLastCalledWith(expect.objectContaining({ x: 0 }))
  })

  it('keeps the app on screen while temporarily locked (the PIN dialog is in the lock overlay)', async () => {
    window.api = createMockApi({
      getVaultStatus: vi.fn().mockResolvedValue(vaultStatus({ state: 'pin' })),
    })
    const i18n = await initI18n()
    render(
      <I18nextProvider i18n={i18n}>
        <App />
      </I18nextProvider>,
    )
    expect(await screen.findByRole('button', { name: 'Cài đặt' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Nhập mã PIN' })).toBeNull()
    expect(window.api.getLockSnapshot).not.toHaveBeenCalled()
  })

  it('shows only the lock screen while locked and loads no data', async () => {
    let push: (s: VaultStatus) => void = () => undefined
    window.api = createMockApi({
      getVaultStatus: vi.fn().mockResolvedValue(vaultStatus({ state: 'locked' })),
      onVaultStatus: vi.fn((listener: (s: VaultStatus) => void) => {
        push = listener
        return () => undefined
      }),
      unlockVault: vi.fn().mockResolvedValue(vaultStatus({ state: 'unlocked' })),
    })
    const i18n = await initI18n()
    const user = userEvent.setup()
    render(
      <I18nextProvider i18n={i18n}>
        <App />
      </I18nextProvider>,
    )
    expect(await screen.findByRole('heading', { name: 'Nhập mã PIN' })).toBeTruthy()
    expect(window.api.listAccounts).not.toHaveBeenCalled()
    expect(window.api.listTabs).not.toHaveBeenCalled()
    await user.click(screen.getAllByLabelText(/^Mã PIN \d\/6$/)[0]!)
    await user.keyboard('246813')
    expect(window.api.unlockVault).toHaveBeenCalledWith('246813')
    expect(await screen.findByRole('button', { name: 'Cài đặt' })).toBeTruthy()
    expect(window.api.listAccounts).toHaveBeenCalled()
    // Tự khóa (main báo): app vẫn hiện, hộp PIN nằm ở lớp khóa của main.
    act(() => push(vaultStatus({ state: 'pin' })))
    expect(screen.getByRole('button', { name: 'Cài đặt' })).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Nhập mã PIN' })).toBeNull()
  })

  it('closes the settings dialog with Esc but not with a click on the backdrop', async () => {
    window.api = createMockApi()
    const i18n = await initI18n()
    const user = userEvent.setup()
    render(
      <I18nextProvider i18n={i18n}>
        <App />
      </I18nextProvider>,
    )
    await user.click(await screen.findByRole('button', { name: 'Cài đặt' }))
    const dialog = screen.getByRole('dialog', { name: 'Cài đặt' })
    fireEvent(dialog, new Event('cancel', { cancelable: true }))
    expect(screen.queryByRole('dialog', { name: 'Cài đặt' })).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Cài đặt' }))
    fireEvent.click(screen.getByRole('dialog', { name: 'Cài đặt' }))
    expect(screen.getByRole('dialog', { name: 'Cài đặt' })).toBeTruthy()
  })

  it('locks from the sidebar and opens the security screen', async () => {
    window.api = createMockApi()
    const i18n = await initI18n()
    const user = userEvent.setup()
    render(
      <I18nextProvider i18n={i18n}>
        <App />
      </I18nextProvider>,
    )
    await user.click(await screen.findByRole('button', { name: 'Cài đặt' }))
    await user.click(screen.getByRole('button', { name: 'Bảo mật' }))
    expect(await screen.findByRole('heading', { name: 'Bảo mật' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Đóng cài đặt' }))
    expect(screen.queryByRole('dialog', { name: 'Cài đặt' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Khóa app' }))
    expect(window.api.lockVault).toHaveBeenCalled()
  })

  it('opens quick search with Ctrl+K, the sidebar button, or a shortcut from the page', async () => {
    const { shortcut, onShortcut } = shortcutBus()
    window.api = createMockApi({ onShortcut })
    const i18n = await initI18n()
    const user = userEvent.setup()
    render(
      <I18nextProvider i18n={i18n}>
        <App />
      </I18nextProvider>,
    )
    await screen.findByRole('button', { name: 'Cài đặt' })
    await user.keyboard('{Control>}k{/Control}')
    expect(screen.getByRole('dialog', { name: 'Tìm nhanh' })).toBeTruthy()
    await user.click(screen.getByRole('option', { name: 'Bảo mật' }))
    expect(screen.queryByRole('dialog', { name: 'Tìm nhanh' })).toBeNull()
    expect(await screen.findByRole('heading', { name: 'Bảo mật' })).toBeTruthy()

    act(() => shortcut('palette'))
    expect(screen.getByRole('dialog', { name: 'Tìm nhanh' })).toBeTruthy()
  })

  describe('Chrome shortcuts', () => {
    async function setup() {
      const { shortcut, onShortcut } = shortcutBus()
      const home = makeTab(1).pages[0]!
      const other = { id: 5, home: false, url: 'https://a.vn/', title: 'A', loading: false }
      const pages = [home, other]
      let pushTabs: (s: TabsSnapshot) => void = () => undefined
      const snapshot = (activePageId: number): TabsSnapshot => ({
        tabs: [makeTab(1, { pages, activePageId })],
        activeId: 1,
        pageOrder: [],
      })
      window.api = createMockApi({
        onShortcut,
        listAccountTypes: vi.fn().mockResolvedValue([makeType()]),
        listAccounts: vi.fn().mockResolvedValue([makeAccount({ id: 1 })]),
        listTabs: vi.fn().mockResolvedValue(snapshot(5)),
        onTabsChanged: vi.fn((listener: (s: TabsSnapshot) => void) => {
          pushTabs = listener
          return () => undefined
        }),
      })
      const i18n = await initI18n()
      render(
        <I18nextProvider i18n={i18n}>
          <App />
        </I18nextProvider>,
      )
      const address = await screen.findByLabelText('Địa chỉ trang')
      // Ô địa chỉ hiện ra trước khi effect gắn lại onShortcut theo tab đang xem: chờ effect chạy xong.
      await act(() => Promise.resolve())
      return {
        shortcut,
        address,
        user: userEvent.setup(),
        showPage: (id: number) => act(() => pushTabs(snapshot(id))),
      }
    }

    it('runs tab shortcuts on the shown browser, with the cursor in the address box for a new tab', async () => {
      const { shortcut, address } = await setup()
      await act(() => Promise.resolve(shortcut('closePage')))
      expect(window.api.runPageShortcut).toHaveBeenLastCalledWith(1, 'closePage')
      expect(document.activeElement).not.toBe(address)
      await act(() => Promise.resolve(shortcut('newPage')))
      expect(window.api.runPageShortcut).toHaveBeenLastCalledWith(1, 'newPage')
      expect(document.activeElement).toBe(address)
    })

    it('does nothing while a dialog or a management screen is open', async () => {
      const { shortcut, user } = await setup()
      await user.click(screen.getByRole('button', { name: 'Cài đặt' }))
      await act(() => Promise.resolve(shortcut('closePage')))
      await user.click(screen.getByRole('button', { name: 'Đóng cài đặt' }))
      await user.click(screen.getByRole('button', { name: 'Quản lý tài khoản' }))
      await act(() => Promise.resolve(shortcut('closePage')))
      act(() => shortcut('find'))
      expect(window.api.runPageShortcut).not.toHaveBeenCalled()
      expect(screen.queryByRole('search', { name: 'Tìm chữ trong trang' })).toBeNull()
    })

    it('finds in the shown page, and closes the bar when another page is shown', async () => {
      const { shortcut, user, showPage } = await setup()
      const bar = () => screen.queryByRole('search', { name: 'Tìm chữ trong trang' })
      act(() => shortcut('find'))
      expect(bar()).toBeTruthy()
      await user.keyboard('a')
      expect(window.api.findInPage).toHaveBeenLastCalledWith(1, 'a', true)
      await user.keyboard('{Escape}')
      expect(bar()).toBeNull()
      expect(window.api.stopFind).toHaveBeenCalledWith(true)

      act(() => shortcut('find'))
      vi.mocked(window.api.stopFind).mockClear()
      showPage(1)
      expect(bar()).toBeNull()
      expect(window.api.stopFind).toHaveBeenCalledWith(false)
      showPage(5)
      expect(bar()).toBeNull()
    })
  })

  describe('private browsers', () => {
    const type = makeType()
    const [a, b, c] = [1, 2, 3].map((id) =>
      makeAccount({ id, uid: `u${id}`, nickname: `Shop ${id}`, username: null }),
    ) as [Account, Account, Account]
    const subPage = (id: number) => ({
      id,
      home: false,
      url: 'https://www.facebook.com/x',
      title: `x${id}`,
      loading: false,
    })

    async function setup(subPages: number) {
      const home = makeTab(1).pages[0]!
      const pages = [home, ...Array.from({ length: subPages }, (_, i) => subPage(i + 2))]
      window.api = createMockApi({
        listAccountTypes: vi.fn().mockResolvedValue([type]),
        listAccounts: vi.fn().mockResolvedValue([a, b, c]),
        searchAccounts: vi.fn().mockResolvedValue([a, c]),
        listTabs: vi.fn().mockResolvedValue({
          tabs: [makeTab(1, { slot: 2, pages }), makeTab(2, { slot: 1 })],
          activeId: 1,
          pageOrder: [],
        }),
        createAccount: vi.fn().mockResolvedValue(c),
      })
      const i18n = await initI18n()
      render(
        <I18nextProvider i18n={i18n}>
          <App />
        </I18nextProvider>,
      )
      const user = userEvent.setup()
      const pick = async (name: RegExp): Promise<void> => {
        await user.click(await screen.findByRole('button', { name: /^Đổi tài khoản: #1/ }))
        await user.click(screen.getByRole('option', { name }))
      }
      return { user, pick }
    }

    it('lists only open accounts in the sidebar', async () => {
      await setup(0)
      await screen.findByRole('button', { name: /^Đổi tài khoản: #1/ })
      expect([...document.querySelectorAll('.account-label')].map((el) => el.textContent)).toEqual([
        '#2 (Shop 2)',
        '#1 (Shop 1)',
      ])
    })

    it('switches at once without other tabs, and hides the page while the list is open', async () => {
      const { user, pick } = await setup(0)
      await user.click(await screen.findByRole('button', { name: /^Đổi tài khoản: #1/ }))
      expect(window.api.setTabArea).toHaveBeenLastCalledWith(null)
      await user.keyboard('{Escape}')
      expect(window.api.setTabArea).toHaveBeenLastCalledWith(expect.objectContaining({ x: 0 }))
      await pick(/Shop 3/)
      expect(window.api.switchAccount).toHaveBeenCalledWith(1, 3)
      expect(screen.queryByRole('dialog')).toBeNull()
    })

    it('switches only the viewed tab, so other tabs need no question', async () => {
      const { pick } = await setup(3)
      await pick(/Shop 3/)
      expect(window.api.switchAccount).toHaveBeenCalledExactlyOnceWith(1, 3)
      expect(screen.queryByRole('dialog')).toBeNull()
    })

    it('goes to an account open elsewhere without asking: no tab closes', async () => {
      const { pick } = await setup(3)
      await pick(/Shop 2/)
      expect(screen.queryByRole('dialog')).toBeNull()
      expect(window.api.switchAccount).toHaveBeenCalledWith(1, 2)
    })

    it('goes from a sidebar row to the account manager with that account selected', async () => {
      const { user } = await setup(0)
      fireEvent.contextMenu(await screen.findByText('#1 (Shop 1)'))
      await user.click(screen.getByRole('menuitem', { name: 'Tới quản lý tài khoản' }))
      const screenEl = screen.getByRole('region', { name: 'Quản lý tài khoản' })
      const picked = screenEl.querySelectorAll('tbody tr.selected')
      expect([...picked].map((tr) => tr.querySelector('.col-id')!.textContent)).toEqual(['#1'])
    })

    it('selects the account asked for when the account manager is already open', async () => {
      const { user } = await setup(0)
      const manage = async (row: string): Promise<(string | null)[]> => {
        fireEvent.contextMenu(await screen.findByText(row, { selector: '.account-label' }))
        await user.click(screen.getByRole('menuitem', { name: 'Tới quản lý tài khoản' }))
        const table = screen.getByRole('region', { name: 'Quản lý tài khoản' })
        return [...table.querySelectorAll('tbody tr.selected .col-id')].map((el) => el.textContent)
      }
      expect(await manage('#1 (Shop 1)')).toEqual(['#1'])
      expect(await manage('#2 (Shop 2)')).toEqual(['#2'])
    })

    it('closes the selected browsers from the bar under the list, and deletes nothing', async () => {
      const { user } = await setup(0)
      await user.keyboard('{Control>}')
      await user.click(await screen.findByText('#1 (Shop 1)'))
      await user.keyboard('{/Control}')
      const bar = screen.getByRole('region', { name: 'Trình duyệt đang chọn' })
      await user.click(within(bar).getByRole('button', { name: 'Đóng' }))
      expect(window.api.closeTab).toHaveBeenCalledWith(1)
      expect(within(bar).queryByRole('button', { name: 'Xóa' })).toBeNull()
    })

    it('selects every quick search result in the account manager', async () => {
      const { user } = await setup(0)
      await screen.findByRole('button', { name: /^Đổi tài khoản: #1/ })
      await user.keyboard('{Control>}k{/Control}')
      await user.type(screen.getByRole('combobox', { name: 'Tìm tài khoản hoặc lệnh' }), 'shop')
      await user.click(
        await screen.findByRole('option', {
          name: 'Chọn tất cả 2 kết quả trong Quản lý tài khoản',
        }),
      )
      const screenEl = screen.getByRole('region', { name: 'Quản lý tài khoản' })
      expect(
        within(screenEl).getByRole<HTMLInputElement>('searchbox', { name: 'Lọc tài khoản' }).value,
      ).toBe('shop')
      expect(within(screenEl).getByText('Đã chọn 2')).toBeTruthy()
    })

    describe('several accounts in one browser', () => {
      async function setupShared() {
        const { user } = await setup(0)
        cleanup()
        const page = (id: number, title: string) => ({ ...makeTab(1).pages[0]!, id, title })
        const blank = makeTab(-1, {
          slot: 2,
          blank: { typeId: 1, proxyId: null },
          pageSaves: { 9: { kind: 'unsaved', typeIds: [1], own: false } },
          pages: [page(9, 'Đăng nhập')],
          activePageId: 9,
        })
        const snapshot: TabsSnapshot = {
          tabs: [
            makeTab(1, { slot: 2, pages: [page(7, 'Bảng tin')], activePageId: 7 }),
            makeTab(2, { slot: 1, pages: [page(8, 'Nhóm')], activePageId: 8 }),
            blank,
          ],
          activeId: -1,
          pageOrder: [7, 9, 8],
        }
        let push: (s: TabsSnapshot) => void = () => undefined
        window.api = createMockApi({
          listAccountTypes: vi.fn().mockResolvedValue([type]),
          listAccounts: vi.fn().mockResolvedValue([a, b, c]),
          listTabs: vi.fn().mockResolvedValue(snapshot),
          onTabsChanged: vi.fn((listener: typeof push) => {
            push = listener
            return () => undefined
          }),
        })
        render(
          <I18nextProvider i18n={await initI18n()}>
            <App />
          </I18nextProvider>,
        )
        const row = await screen.findByTitle(/^Trình duyệt số 2/)
        return { user, row, view: (activeId: number) => act(() => push({ ...snapshot, activeId })) }
      }

      it('names the browser after its first tab, with the accounts under it', async () => {
        const { row } = await setupShared()
        expect(row.title).toBe('Trình duyệt số 2: #1 (Shop 1), có 2 tài khoản')
        const items = [...document.querySelectorAll('.account-item')]
        expect(items.map((el) => el.querySelector('.account-label')!.textContent)).toEqual([
          '#2 (Shop 2)',
          '#1 (Shop 1)',
          '#1 (Shop 1)',
          'Trống',
        ])
        expect(items.map((el) => el.classList.contains('child'))).toEqual([
          false,
          false,
          true,
          true,
        ])
        expect(items[3]!.querySelector('[aria-current]')).toBeTruthy()
      })

      it('goes back to the account viewed last in that browser', async () => {
        const { user, row, view } = await setupShared()
        view(2)
        await user.dblClick(row)
        expect(window.api.activateTab).toHaveBeenLastCalledWith(-1)
      })

      it('closes the whole browser from its row, asking about unsaved tabs first', async () => {
        const { user, row } = await setupShared()
        fireEvent.contextMenu(row)
        await user.click(screen.getByRole('menuitem', { name: 'Đóng trình duyệt' }))
        expect(window.api.closeTab).not.toHaveBeenCalled()
        await user.click(screen.getByRole('button', { name: 'Đóng, không lưu' }))
        expect(vi.mocked(window.api.closeTab).mock.calls).toEqual([[1], [-1]])
      })

      it('asks before closing the only tab of an empty one from the strip', async () => {
        const { user } = await setupShared()
        await user.click(screen.getByRole('button', { name: 'Đóng tab Đăng nhập' }))
        expect(window.api.closePage).not.toHaveBeenCalled()
        await user.click(screen.getByRole('button', { name: 'Hủy' }))
        await user.click(screen.getByRole('button', { name: 'Đóng tab Bảng tin' }))
        expect(window.api.closePage).toHaveBeenCalledWith(1, 7)
      })

      it('puts an account from another browser in the one being viewed', async () => {
        const { user } = await setupShared()
        const name = 'Mở trong trình duyệt đang xem'
        fireEvent.contextMenu(screen.getByText('#2 (Shop 2)'))
        await user.click(screen.getByRole('menuitem', { name }))
        expect(window.api.openTabIn).toHaveBeenCalledWith(2, -1)
        fireEvent.contextMenu(screen.getAllByText('#1 (Shop 1)')[1]!)
        expect(screen.queryByRole('menuitem', { name })).toBeNull()
      })
    })

    describe('empty browser', () => {
      const FB = 'https://www.facebook.com/'
      const emptyTab = (saved: Record<number, number | null>, id = -1) =>
        makeTab(id, {
          slot: 3,
          title: 'Đăng nhập',
          blank: { typeId: 1, proxyId: null },
          pageSaves: Object.fromEntries(
            Object.entries(saved).map(([pageId, accountId]): [string, PageSave] => [
              pageId,
              accountId === null
                ? { kind: 'unsaved', typeIds: [1], own: false }
                : { kind: 'account', accountId },
            ]),
          ),
          pages: [
            { id: 11, home: true, url: FB, title: 'Đăng nhập', loading: false },
            { id: 12, home: false, url: `${FB}2`, title: 'Bảng tin', loading: false },
          ],
          activePageId: 11,
        })
      async function setupEmpty(tabs = [emptyTab({ 11: null, 12: null })], activeId = -1) {
        const { user } = await setup(0)
        cleanup()
        window.api = createMockApi({
          listAccountTypes: vi.fn().mockResolvedValue([type]),
          listAccounts: vi.fn().mockResolvedValue([a, b, { ...c, username: 'chi' }]),
          listTabs: vi.fn().mockResolvedValue({
            tabs: [...tabs, makeTab(2, { slot: 1 })],
            activeId,
            pageOrder: [],
          }),
          listProxies: vi.fn().mockResolvedValue([makeProxy(4, { name: 'Viettel' })]),
        })
        render(
          <I18nextProvider i18n={await initI18n()}>
            <App />
          </I18nextProvider>,
        )
        await screen.findByRole('button', { name: 'Lưu tài khoản Facebook' }).catch(() => undefined)
        const pick = async (name: RegExp): Promise<void> => {
          await user.click(screen.getByRole('button', { name: 'Chọn tài khoản cho tab này' }))
          await user.click(screen.getByRole('option', { name }))
        }
        const closeFromMenu = async (): Promise<void> => {
          fireEvent.contextMenu(document.querySelector('.blank-label')!)
          await user.click(screen.getByRole('menuitem', { name: 'Đóng' }))
        }
        return { user, pick, closeFromMenu }
      }

      it('opens from the + and the type list, leaving the management screen', async () => {
        const { user } = await setup(0)
        await user.click(await screen.findByRole('button', { name: 'Quản lý tài khoản' }))
        await user.click(screen.getByRole('button', { name: 'Mở trình duyệt mới' }))
        await user.click(screen.getByRole('menuitem', { name: 'Facebook' }))
        expect(window.api.openBlankBrowser).toHaveBeenCalledWith(1)
        expect(screen.queryByRole('region', { name: 'Quản lý tài khoản' })).toBeNull()
      })

      it('has its own row, no account tools, and saves the tab', async () => {
        const { user } = await setupEmpty()
        const rows = [...document.querySelectorAll('.account-row')]
        expect(rows.map((el) => el.querySelector('.account-label')!.textContent)).toEqual([
          '#2 (Shop 2)',
          'Trống',
        ])
        expect(rows[1]!.getAttribute('aria-current')).toBe('true')
        const loads = vi.mocked(window.api.listAccounts).mock.calls.length
        await user.click(screen.getByRole('button', { name: 'Lưu tài khoản Facebook' }))
        expect(window.api.saveAccountFromPage).toHaveBeenCalledWith(-1, 11, { typeId: 1 }, {})
        await waitFor(() =>
          expect(vi.mocked(window.api.listAccounts).mock.calls.length).toBeGreaterThan(loads),
        )
      })

      it('puts the cursor back in the page after saving, once the page is shown again', async () => {
        const { user } = await setupEmpty()
        vi.mocked(window.api.checkSaveAccount).mockResolvedValue({
          signIn: 'in',
          existing: null,
          move: 'warn',
        })
        await user.click(screen.getByRole('button', { name: 'Lưu tài khoản Facebook' }))
        const save = await screen.findByRole('button', { name: 'Lưu và mở lại' })
        await waitFor(() => expect(window.api.setTabArea).toHaveBeenLastCalledWith(null))
        expect(window.api.focusPage).not.toHaveBeenCalled()
        await user.click(save)
        await waitFor(() => expect(window.api.focusPage).toHaveBeenCalledTimes(1))
        expect(window.api.setTabArea).toHaveBeenLastCalledWith(expect.objectContaining({ x: 0 }))
        const shown = vi.mocked(window.api.setTabArea).mock.invocationCallOrder.at(-1)!
        const focused = vi.mocked(window.api.focusPage).mock.invocationCallOrder[0]!
        expect(focused).toBeGreaterThan(shown)
      })

      it('puts the cursor back even when no tab was shown for a moment while saving', async () => {
        const { user } = await setupEmpty()
        const showTabs = (tabs: TabState[], activeId: number | null): void =>
          act(() => {
            for (const [listener] of vi.mocked(window.api.onTabsChanged).mock.calls)
              listener({ tabs, activeId, pageOrder: [] })
          })
        let finish = (): void => undefined
        vi.mocked(window.api.saveAccountFromPage).mockReturnValue(
          new Promise((resolve) => (finish = () => resolve({ accountId: 3, moved: true }))),
        )
        await user.click(screen.getByRole('button', { name: 'Lưu tài khoản Facebook' }))
        await waitFor(() => expect(window.api.saveAccountFromPage).toHaveBeenCalled())
        // "Trống" đóng, rồi tài khoản mới mới được xem.
        showTabs([makeTab(2, { slot: 1 })], null)
        showTabs([makeTab(2, { slot: 1 }), makeTab(3, { slot: 3 })], 3)
        finish()
        await waitFor(() => expect(window.api.focusPage).toHaveBeenCalledTimes(1))
      })

      it('follows the page: its saved account in the picker, no Save button, its own sign-in', async () => {
        await setupEmpty(
          [makeTab(1, { slot: 3, pageSaves: { 1: { kind: 'account', accountId: 3 } } })],
          1,
        )
        expect(await screen.findByRole('button', { name: /^Đổi tài khoản: #3/ })).toBeTruthy()
        expect(screen.queryByRole('button', { name: /^Lưu tài khoản/ })).toBeNull()
        expect(screen.getByRole('button', { name: /^Đăng nhập/ })).toBeTruthy()
      })

      it('offers to save a page of an account browser that belongs to nobody', async () => {
        await setupEmpty(
          [
            makeTab(1, {
              slot: 3,
              pageSaves: { 1: { kind: 'unsaved', typeIds: [1], own: true } },
            }),
          ],
          1,
        )
        expect(await screen.findByRole('button', { name: 'Lưu tài khoản Facebook' })).toBeTruthy()
        // Chưa lưu thì ô tài khoản vẫn là tài khoản của trình duyệt, và chưa có gì để điền đăng nhập.
        expect(screen.getByRole('button', { name: /^Đổi tài khoản: #1/ })).toBeTruthy()
        expect(screen.queryByRole('button', { name: /^Đăng nhập/ })).toBeNull()
      })

      it('chooses a proxy for the whole browser and opens its cookies', async () => {
        const { user } = await setupEmpty()
        await user.click(screen.getByRole('button', { name: 'Proxy của tab này: Không proxy' }))
        expect(window.api.setTabArea).toHaveBeenLastCalledWith(null)
        await user.click(await screen.findByRole('option', { name: /Viettel/ }))
        expect(window.api.setBlankProxy).toHaveBeenCalledWith(-1, 4)
        expect(window.api.updateAccounts).not.toHaveBeenCalled()
        await user.click(screen.getByRole('button', { name: 'Cookie của tab này' }))
        expect(screen.getByRole('dialog', { name: 'Cookie: Trống' })).toBeTruthy()
        expect(window.api.listCookies).toHaveBeenCalledWith(-1)
      })

      it('changes the proxy of the account when the browser has one', async () => {
        const { user } = await setupEmpty([makeTab(1, { slot: 3 })], 1)
        const button = await screen.findByRole('button', {
          name: 'Proxy của tab này: Không proxy',
        })
        await user.click(button)
        await user.click(await screen.findByRole('option', { name: /Viettel/ }))
        expect(window.api.updateAccounts).toHaveBeenCalledWith([1], { proxyId: 4 })
        expect(window.api.setBlankProxy).not.toHaveBeenCalled()
        await user.click(button)
        await user.click(screen.getByRole('button', { name: 'Quản lý proxy…' }))
        expect(screen.getByRole('region', { name: 'Quản lý proxy' })).toBeTruthy()
      })

      it('names the unsaved tabs before closing', async () => {
        const { user, closeFromMenu } = await setupEmpty([emptyTab({ 11: 17, 12: null })])
        await closeFromMenu()
        const dialog = screen.getByRole('dialog', {
          name: 'Đóng khi chưa lưu tài khoản?',
        })
        expect(
          within(dialog)
            .getAllByRole('listitem')
            .map((li) => li.textContent),
        ).toEqual(['Bảng tin (www.facebook.com)'])
        expect(window.api.setTabArea).toHaveBeenLastCalledWith(null)
        await user.click(within(dialog).getByRole('button', { name: 'Hủy' }))
        expect(window.api.closeTab).not.toHaveBeenCalled()
        await closeFromMenu()
        await user.click(screen.getByRole('button', { name: 'Đóng, không lưu' }))
        expect(window.api.closeTab).toHaveBeenCalledWith(-1)
        expect(screen.queryByRole('dialog')).toBeNull()
      })

      it('closes at once when every tab is saved', async () => {
        const { closeFromMenu } = await setupEmpty([emptyTab({ 11: 17, 12: 17 })])
        await closeFromMenu()
        expect(window.api.closeTab).toHaveBeenCalledWith(-1)
      })

      it('changes only the viewed tab when it has others: nothing is lost, so no question', async () => {
        const { pick } = await setupEmpty()
        await pick(/Shop 3/)
        expect(window.api.switchAccount).toHaveBeenCalledExactlyOnceWith(-1, 3)
      })

      it('asks once before its last unsaved tab becomes an account', async () => {
        const only = emptyTab({ 11: null })
        const { user, pick } = await setupEmpty([{ ...only, pages: only.pages.slice(0, 1) }])
        await pick(/Shop 3/)
        expect(window.api.switchAccount).not.toHaveBeenCalled()
        await user.click(screen.getByRole('button', { name: 'Đổi, không lưu' }))
        expect(window.api.switchAccount).toHaveBeenCalledExactlyOnceWith(-1, 3)
        expect(screen.queryByRole('dialog')).toBeNull()
      })

      it('just goes to an account that is open, or saved in another empty browser', async () => {
        const { pick } = await setupEmpty([
          emptyTab({ 11: null, 12: null }),
          emptyTab({ 11: 3, 12: 3 }, -2),
        ])
        await pick(/Shop 2/)
        await pick(/Shop 3/)
        expect(vi.mocked(window.api.switchAccount).mock.calls).toEqual([
          [-1, 2],
          [-1, 3],
        ])
        expect(screen.queryByRole('dialog')).toBeNull()
      })
    })
  })
})
