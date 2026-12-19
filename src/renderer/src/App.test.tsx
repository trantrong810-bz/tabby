import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { createMockApi, vaultStatus } from './test-api'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'
import { initI18n } from './i18n'
import type { Account, AccountType, VaultStatus } from '../../shared/types'

function makeType(overrides: Partial<AccountType> = {}): AccountType {
  return {
    id: 1,
    name: 'Facebook',
    homeUrl: 'https://facebook.com',
    color: '#1877f2',
    icon: null,
    autoIcon: null,
    sortOrder: 0,
    mcpEnabled: false,
    updatedAt: '2026-12-18T00:00:00.000Z',
    ...overrides,
  }
}

function makeAccount(overrides: Partial<Account> = {}): Account {
  return {
    id: 10,
    typeId: 1,
    uid: 'acc-10',
    label: 'acc1',
    username: 'user1',
    notes: '',
    tags: [],
    hasPassword: false,
    hasTotp: false,
    alwaysOn: false,
    sleepAfterMinutes: null,
    closeAfterMinutes: null,
    sortOrder: 0,
    mcpEnabled: false,
    updatedAt: '2026-12-18T00:00:00.000Z',
    ...overrides,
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
    expect(await screen.findByText('Chưa có loại tài khoản nào.')).toBeTruthy()
    expect(screen.getByText('Chọn một tài khoản ở thanh bên để mở.')).toBeTruthy()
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
    expect(await screen.findByRole('heading', { name: 'All accounts' })).toBeTruthy()
  })

  it('opens a tab when an account is clicked', async () => {
    const type = makeType({ id: 1, name: 'Facebook' })
    const account = makeAccount({ id: 10, typeId: 1, label: 'acc1', username: 'u1' })
    vi.mocked(window.api.listAccountTypes).mockResolvedValue([type])
    vi.mocked(window.api.listAccounts).mockResolvedValue([account])
    const i18n = await initI18n()
    const user = userEvent.setup()
    render(
      <I18nextProvider i18n={i18n}>
        <App />
      </I18nextProvider>,
    )
    await user.click(await screen.findByText('#10 (acc1) - u1'))
    expect(window.api.openTab).toHaveBeenCalledWith(10)
  })

  it('shows the address bar and page area for open tabs, and closes a tab from the sidebar', async () => {
    const type = makeType({ id: 1, name: 'Facebook' })
    const account = makeAccount({ id: 10, typeId: 1, label: 'acc1', username: 'u1' })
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
        },
      ],
      activeId: 10,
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
    expect(screen.queryByText('Chọn một tài khoản ở thanh bên để mở.')).toBeNull()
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
    await user.click(within(row).getByRole('button', { name: 'Thao tác khác' }))
    await user.click(within(row).getByRole('button', { name: 'Đóng tab' }))
    expect(window.api.closeTab).toHaveBeenCalledWith(10)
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
        },
      ],
      activeId: 10,
    })
    const i18n = await initI18n()
    const user = userEvent.setup()
    render(
      <I18nextProvider i18n={i18n}>
        <App />
      </I18nextProvider>,
    )
    await screen.findByTestId('tab-area')
    await user.click(screen.getAllByRole('button', { name: 'Thêm loại tài khoản' })[0]!)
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
        },
      ],
      activeId: 10,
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
        },
      ],
      activeId: 10,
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

  it('shows the PIN dialog while temporarily locked and opens with the PIN', async () => {
    window.api = createMockApi({
      getVaultStatus: vi.fn().mockResolvedValue(vaultStatus({ state: 'pin' })),
      unlockVault: vi.fn().mockResolvedValue(vaultStatus()),
    })
    const i18n = await initI18n()
    const user = userEvent.setup()
    render(
      <I18nextProvider i18n={i18n}>
        <App />
      </I18nextProvider>,
    )
    expect(await screen.findByRole('heading', { name: 'Nhập mã PIN' })).toBeTruthy()
    expect(screen.getByText(/các tab vẫn chạy/)).toBeTruthy()
    expect(window.api.listAccounts).not.toHaveBeenCalled()
    await user.click(screen.getAllByLabelText(/^Mã PIN \d\/6$/)[0]!)
    await user.keyboard('123456')
    expect(window.api.unlockVault).toHaveBeenCalledWith('123456')
    expect(await screen.findByRole('button', { name: 'Cài đặt' })).toBeTruthy()
  })

  it('shows the blurred snapshot behind the temporary lock, but not on a cold start', async () => {
    window.api = createMockApi({
      getVaultStatus: vi.fn().mockResolvedValue(vaultStatus({ state: 'pin' })),
      getLockSnapshot: vi.fn().mockResolvedValue({
        shell: 'data:image/jpeg;base64,U0hFTEw=',
        page: null,
        pageBounds: null,
      }),
    })
    const i18n = await initI18n()
    const { unmount } = render(
      <I18nextProvider i18n={i18n}>
        <App />
      </I18nextProvider>,
    )
    expect(await screen.findByTestId('lock-backdrop')).toBeTruthy()
    expect(screen.getByRole('main').classList.contains('has-backdrop')).toBe(true)
    unmount()

    window.api = createMockApi({
      getVaultStatus: vi.fn().mockResolvedValue(vaultStatus({ state: 'locked' })),
    })
    render(
      <I18nextProvider i18n={i18n}>
        <App />
      </I18nextProvider>,
    )
    expect(await screen.findByRole('heading', { name: 'Nhập mã PIN' })).toBeTruthy()
    await new Promise((r) => setTimeout(r, 400))
    expect(window.api.getLockSnapshot).not.toHaveBeenCalled()
    expect(screen.queryByTestId('lock-backdrop')).toBeNull()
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
    // Tự khóa (main báo) thì quay lại màn khóa.
    act(() => push(vaultStatus({ state: 'pin' })))
    expect(await screen.findByRole('heading', { name: 'Nhập mã PIN' })).toBeTruthy()
  })

  it('closes the settings dialog with Esc or a click on the backdrop', async () => {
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
    expect(screen.queryByRole('dialog', { name: 'Cài đặt' })).toBeNull()

    await user.click(screen.getByRole('button', { name: 'Cài đặt' }))
    fireEvent.click(screen.getByRole('heading', { name: 'Chung' }))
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
    expect(await screen.findByRole('heading', { name: 'Nhập mã PIN' })).toBeTruthy()
  })

  it('opens quick search with Ctrl+K, the sidebar button, or a shortcut from the page', async () => {
    let shortcut: (name: 'palette') => void = () => undefined
    window.api = createMockApi({
      onShortcut: vi.fn((listener: (name: 'palette') => void) => {
        shortcut = listener
        return () => undefined
      }),
    })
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
})
