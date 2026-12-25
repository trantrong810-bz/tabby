import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccountColumnKey, AccountType, ProxyServer } from '../../../shared/types'
import { initI18n } from '../i18n'
import { createMockApi } from '../test-api'
import { makeAccount, makeProxy } from '../test-accounts'
import { ACCOUNTS_VIEW_KEY, resetSessionSelection } from '../accounts-view-state'
import { AccountsScreen } from './AccountsScreen'

const type = (id: number, name: string): AccountType => ({
  id,
  name,
  homeUrl: 'https://x.test/',
  color: null,
  icon: null,
  autoIcon: null,
  iconBg: null,
  sortOrder: id,
  mcpEnabled: false,
  mcpPageControl: false,
  aiNotes: '',
  identityCookie: '',
  updatedAt: '2026-12-20T00:00:00.000Z',
})

const accounts = [
  makeAccount(1, { typeId: 1, nickname: 'Lan' }),
  makeAccount(2, { typeId: 1, nickname: 'Minh' }),
  makeAccount(3, { typeId: 2, nickname: 'Muse 1' }),
]

async function setup(
  opts: {
    types?: AccountType[]
    initialTypeId?: number | null
    proxies?: ProxyServer[]
    initialProxyId?: number | null
    accounts?: typeof accounts
    columns?: AccountColumnKey[]
  } = {},
) {
  const rows = opts.accounts ?? accounts
  const types = opts.types ?? [type(1, 'Facebook'), type(2, 'Muse')]
  window.api = createMockApi({
    updateAccounts: vi.fn().mockResolvedValue(2),
    getCookieCounts: vi.fn((typeId: number) => {
      const counts: Record<number, number> = typeId === 1 ? { 1: 5, 2: 0 } : { 3: 7 }
      return Promise.resolve(counts)
    }),
    copyCookies: vi.fn().mockResolvedValue(5),
    ...(opts.columns ? { getAccountColumns: vi.fn().mockResolvedValue(opts.columns) } : {}),
  })
  const i18n = await initI18n()
  const props = {
    onOpenAccount: vi.fn(),
    onEditAccount: vi.fn(),
    onDataChanged: vi.fn(),
    onTrashAccounts: vi.fn().mockResolvedValue(undefined),
    onManageTypes: vi.fn(),
    onAddAccount: vi.fn(),
    onClose: vi.fn(),
    onOpenProxy: vi.fn(),
  }
  const view = (t: AccountType[], initialTypeId: number | null = opts.initialTypeId ?? null) => (
    <I18nextProvider i18n={i18n}>
      <AccountsScreen
        types={t}
        accounts={rows}
        proxies={opts.proxies ?? []}
        initialProxyId={opts.initialProxyId ?? null}
        initialTypeId={initialTypeId}
        statusFor={() => null}
        memoryFor={() => null}
        {...props}
      />
    </I18nextProvider>
  )
  const result = render(view(types))
  return {
    ...props,
    user: userEvent.setup(),
    rerender: (t: AccountType[]) => result.rerender(view(t)),
    unmount: () => result.unmount(),
    remount: (initialTypeId: number | null = null) => render(view(types, initialTypeId)),
  }
}

const tableRow = (id: number) => screen.getByText(`#${id}`).closest('tr')!
const pick = async (user: ReturnType<typeof userEvent.setup>, id: number) => {
  await user.keyboard('{Control>}')
  await user.click(screen.getByText(`#${id}`))
  await user.keyboard('{/Control}')
}
const rightClick = (user: ReturnType<typeof userEvent.setup>, id: number) =>
  user.pointer({ keys: '[MouseRight]', target: screen.getByText(`#${id}`) })
const openFilters = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: 'Bộ lọc' }))
  return screen.getByRole('group', { name: 'Bộ lọc' })
}

beforeEach(() => {
  localStorage.clear()
  resetSessionSelection()
})

describe('AccountsScreen', () => {
  it('updates the cookie count of an open account as its cookies change', async () => {
    await setup({ columns: ['id', 'cookies'] })
    await waitFor(() => expect(tableRow(1).textContent).toContain('5'))
    const push = vi.mocked(window.api.onCookieCount).mock.calls[0]![0]
    act(() => push(1, 48))
    expect(tableRow(1).textContent).toContain('48')
    expect(tableRow(2).textContent).not.toContain('48')
  })

  it('shows every account in one table, with no type tabs', async () => {
    await setup()
    expect(screen.queryByRole('tab')).toBeNull()
    expect(screen.getByText('Lan')).toBeTruthy()
    expect(screen.getByText('Muse 1')).toBeTruthy()
    expect(screen.getByRole('cell', { name: 'Muse' })).toBeTruthy()
    expect(window.api.getAccountColumns).toHaveBeenCalledWith()
  })

  it('filters by status and account type chips in groups', async () => {
    const { user } = await setup()
    const panel = await openFilters(user)
    expect(within(panel).getByRole('group', { name: 'Trạng thái' })).toBeTruthy()
    const types = within(panel).getByRole('group', { name: 'Loại tài khoản' })
    const muse = within(types).getByRole('button', { name: 'Muse' })
    await user.click(muse)
    expect(muse.getAttribute('aria-pressed')).toBe('true')
    expect(screen.queryByText('Lan')).toBeNull()
    expect(screen.getByText('Muse 1')).toBeTruthy()
    const chips = screen.getByRole('list', { name: 'Bộ lọc đang dùng' })
    const chip = within(chips).getByRole('listitem')
    expect(chip.firstElementChild?.classList.contains('type-icon')).toBe(true)
    expect(chip.childNodes[1]?.textContent).toBe('Muse')
    await user.click(screen.getByRole('button', { name: 'Bỏ lọc Muse' }))
    expect(screen.getByText('Lan')).toBeTruthy()
  })

  it('clears every chip at once and keeps the typed text', async () => {
    const { user } = await setup()
    await user.type(screen.getByRole('searchbox', { name: 'Lọc tài khoản' }), 'u')
    const panel = await openFilters(user)
    await user.click(
      within(within(panel).getByRole('group', { name: 'Loại tài khoản' })).getByRole('button', {
        name: 'Muse',
      }),
    )
    await user.click(
      within(within(panel).getByRole('group', { name: 'Trạng thái' })).getByRole('button', {
        name: 'Luôn chạy',
      }),
    )
    expect(
      within(screen.getByRole('list', { name: 'Bộ lọc đang dùng' })).getAllByRole('listitem'),
    ).toHaveLength(2)
    await user.click(within(panel).getByRole('button', { name: 'Xóa bộ lọc' }))
    expect(screen.queryByRole('list', { name: 'Bộ lọc đang dùng' })).toBeNull()
    expect(screen.getByRole<HTMLInputElement>('searchbox', { name: 'Lọc tài khoản' }).value).toBe(
      'u',
    )
  })

  it('"Thêm tài khoản" opens the add dialog for the only filtered type', async () => {
    const { user, onAddAccount } = await setup()
    await user.click(screen.getByRole('button', { name: 'Thêm tài khoản' }))
    expect(onAddAccount).toHaveBeenLastCalledWith(null)
    const panel = await openFilters(user)
    await user.click(
      within(within(panel).getByRole('group', { name: 'Loại tài khoản' })).getByRole('button', {
        name: 'Muse',
      }),
    )
    await user.click(screen.getByRole('button', { name: 'Thêm tài khoản' }))
    expect(onAddAccount).toHaveBeenLastCalledWith(2)
  })

  it('always shows the ID column first, even if the saved columns lack it', async () => {
    await setup({ columns: ['nickname', 'type'] })
    await waitFor(() =>
      expect(
        screen
          .getAllByRole('columnheader')
          .map((h) => h.querySelector('.table-sort')?.textContent ?? h.textContent),
      ).toEqual(['ID', 'Tên gợi nhớ', 'Loại']),
    )
  })

  it('preselects the type chip when opened from a type in the sidebar', async () => {
    await setup({ initialTypeId: 2 })
    expect(screen.queryByText('Lan')).toBeNull()
    expect(screen.getByText('Muse 1')).toBeTruthy()
  })

  it('filters rows by text', async () => {
    const { user } = await setup()
    await user.type(screen.getByRole('searchbox', { name: 'Lọc tài khoản' }), 'minh')
    expect(screen.queryByText('Lan')).toBeNull()
    expect(screen.getByText('Minh')).toBeTruthy()
  })

  it('remembers search, chips and selection after leaving and coming back', async () => {
    const { user, unmount, remount } = await setup()
    await user.type(screen.getByRole('searchbox', { name: 'Lọc tài khoản' }), 'n')
    const panel = await openFilters(user)
    await user.click(within(panel).getByRole('button', { name: 'Facebook' }))
    await pick(user, 2)
    unmount()
    expect(JSON.parse(localStorage.getItem(ACCOUNTS_VIEW_KEY) ?? '{}')).toMatchObject({
      text: 'n',
      typeIds: [1],
    })
    remount()
    expect(screen.getByRole<HTMLInputElement>('searchbox', { name: 'Lọc tài khoản' }).value).toBe(
      'n',
    )
    expect(screen.queryByText('Muse 1')).toBeNull()
    expect(tableRow(2).getAttribute('aria-selected')).toBe('true')
  })

  it('drops a remembered type chip whose type no longer exists', async () => {
    localStorage.setItem(ACCOUNTS_VIEW_KEY, JSON.stringify({ typeIds: [9] }))
    await setup()
    expect(screen.getByText('Lan')).toBeTruthy()
    expect(screen.queryByRole('list', { name: 'Bộ lọc đang dùng' })).toBeNull()
  })

  it('moves the selected rows to the Trash at once, without asking', async () => {
    const { user, onTrashAccounts } = await setup()
    await pick(user, 1)
    await pick(user, 2)
    const bar = screen.getByRole('region', { name: 'Hàng đang chọn' })
    expect(within(bar).getByText('Đã chọn 2')).toBeTruthy()
    await user.click(within(bar).getByRole('button', { name: 'Xóa' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(onTrashAccounts).toHaveBeenCalledWith([
      expect.objectContaining({ id: 1 }),
      expect.objectContaining({ id: 2 }),
    ])
  })

  it('edits the selected rows in bulk', async () => {
    const { user } = await setup()
    await user.click(screen.getByRole('button', { name: 'Chọn tất cả' }))
    await user.click(
      within(screen.getByRole('region', { name: 'Hàng đang chọn' })).getByRole('button', {
        name: 'Sửa',
      }),
    )
    const dialog = screen.getByRole('dialog')
    await user.click(
      within(within(dialog).getByRole('group', { name: 'Luôn chạy' })).getByRole('checkbox'),
    )
    await user.click(within(dialog).getByRole('button', { name: 'Lưu' }))
    await waitFor(() =>
      expect(window.api.updateAccounts).toHaveBeenCalledWith([1, 2, 3], { alwaysOn: true }),
    )
  })

  it('never acts on a selected account hidden by the filter', async () => {
    const { user, onTrashAccounts } = await setup()
    await user.click(screen.getByRole('button', { name: 'Chọn tất cả' }))
    await user.type(screen.getByRole('searchbox', { name: 'Lọc tài khoản' }), 'minh')
    expect(screen.getByText('Đã chọn 1')).toBeTruthy()
    await rightClick(user, 2)
    await user.click(screen.getByRole('menuitem', { name: 'Xóa' }))
    expect(onTrashAccounts).toHaveBeenCalledWith([expect.objectContaining({ id: 2 })])
  })

  it('tells an empty app apart from a filter with no match', async () => {
    const { user } = await setup()
    await user.type(screen.getByRole('searchbox', { name: 'Lọc tài khoản' }), 'zzz')
    expect(screen.getByText('Không có tài khoản nào khớp bộ lọc.')).toBeTruthy()
    cleanup()
    localStorage.clear()
    await setup({ accounts: [] })
    expect(screen.getByText('Chưa có tài khoản nào')).toBeTruthy()
  })

  it('saves a cell through the API, then reloads the list', async () => {
    const { user, onDataChanged } = await setup()
    window.api.updateAccount = vi.fn().mockResolvedValue(accounts[0])
    await user.click(screen.getByText('#1'))
    await user.keyboard('{F2}')
    const box = screen.getByRole('textbox', { name: /^Tên gợi nhớ: #1/ })
    await user.clear(box)
    await user.type(box, 'Hoa{Enter}')
    expect(window.api.updateAccount).toHaveBeenCalledWith(
      1,
      expect.objectContaining({ nickname: 'Hoa' }),
    )
    await waitFor(() => expect(onDataChanged).toHaveBeenCalled())
  })

  it('saves one shared set of columns', async () => {
    const { user } = await setup()
    await user.click(screen.getByRole('button', { name: 'Cột' }))
    await user.click(screen.getByRole('checkbox', { name: 'Ghi chú' }))
    expect(window.api.setAccountColumns).toHaveBeenCalledWith(expect.arrayContaining(['notes']))
  })

  it('"Bật" runs the selected accounts in the background and stays on the screen', async () => {
    const { user, onOpenAccount, onClose } = await setup()
    await user.click(screen.getByRole('button', { name: 'Chọn tất cả' }))
    const bar = screen.getByRole('region', { name: 'Hàng đang chọn' })
    await user.click(within(bar).getByRole('button', { name: 'Bật' }))
    expect(window.api.openTabInBackground).toHaveBeenCalledWith(1)
    expect(window.api.openTabInBackground).toHaveBeenCalledWith(3)
    expect(window.api.openTab).not.toHaveBeenCalled()
    expect(onOpenAccount).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('"Bật" on a row runs that account in the background', async () => {
    const { user, onOpenAccount } = await setup()
    await rightClick(user, 1)
    await user.click(screen.getByRole('menuitem', { name: 'Bật' }))
    expect(window.api.openTabInBackground).toHaveBeenCalledWith(1)
    expect(onOpenAccount).not.toHaveBeenCalled()
  })

  it('Escape on an open row menu closes only the menu, not the screen', async () => {
    const { user, onClose } = await setup()
    await rightClick(user, 1)
    expect(screen.getByRole('menu')).toBeTruthy()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
    // Lần kế bỏ chọn hàng, lần nữa mới đóng màn.
    await user.keyboard('{Escape}')
    expect(screen.queryByText('Đã chọn 1')).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalled()
  })

  it('closes with Escape', async () => {
    const { user, onClose } = await setup()
    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalled()
  })

  it('shows an empty state when there is no account type', async () => {
    const { rerender } = await setup()
    rerender([])
    expect(screen.getByText('Chưa có loại tài khoản nào.')).toBeTruthy()
  })

  it('loads cookie counts for every type and copies cookies', async () => {
    const { user } = await setup()
    expect(await screen.findByText('5 cookie')).toBeTruthy()
    expect(await screen.findByText('7 cookie')).toBeTruthy()
    expect(window.api.getCookieCounts).toHaveBeenCalledWith(1)
    expect(window.api.getCookieCounts).toHaveBeenCalledWith(2)
    await user.click(
      screen.getByRole('button', { name: 'Chép hoặc lưu cookie của #1 (Lan) - user1' }),
    )
    await user.click(screen.getByRole('menuitem', { name: 'Chép JSON' }))
    expect(window.api.copyCookies).toHaveBeenCalledWith(1, 'json')
    expect((await screen.findByRole('status', { name: '' })).textContent).toBe('Đã chép 5 cookie.')
  })

  it('saves the cookies of an account to a file, and says nothing when it is canceled', async () => {
    const { user } = await setup()
    await screen.findByText('5 cookie')
    const open = async () => {
      await user.click(
        screen.getByRole('button', { name: 'Chép hoặc lưu cookie của #1 (Lan) - user1' }),
      )
      await user.click(screen.getByRole('menuitem', { name: 'Lưu file cookies.txt…' }))
    }
    await open()
    expect(window.api.saveAccountCookiesFile).toHaveBeenCalledWith(1, 'netscape')
    expect(screen.queryByText(/Đã lưu/)).toBeNull()
    vi.mocked(window.api.saveAccountCookiesFile).mockResolvedValueOnce(5)
    await open()
    expect(await screen.findByText('Đã lưu 5 cookie ra file.')).toBeTruthy()
  })

  it('tells when copying cookies fails', async () => {
    const { user } = await setup()
    vi.mocked(window.api.copyCookies).mockRejectedValueOnce(new Error('x'))
    await screen.findByText('5 cookie')
    await user.click(
      screen.getByRole('button', { name: 'Chép hoặc lưu cookie của #1 (Lan) - user1' }),
    )
    await user.click(screen.getByRole('menuitem', { name: 'Chép JSON' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Không chép được cookie. Thử lại.')
  })

  it('remembers dragged column widths after leaving and coming back', async () => {
    const { unmount, remount } = await setup()
    const handle = screen.getByRole('separator', { name: 'Đổi độ rộng cột Tên gợi nhớ' })
    fireEvent.pointerDown(handle, { clientX: 0 })
    fireEvent.pointerUp(window, { clientX: 150 })
    unmount()
    remount()
    const th = screen.getByRole('button', { name: 'Tên gợi nhớ' }).closest('th')!
    expect(th.style.width).toBe('150px')
  })

  describe('proxy', () => {
    const proxies = [
      makeProxy(1, { name: 'VN-01', accountCount: 1 }),
      makeProxy(2, { name: 'JP-01', status: 'bad', accountCount: 1 }),
    ]
    const proxied = [
      makeAccount(1, { typeId: 1, nickname: 'Lan', proxyId: 1 }),
      makeAccount(2, { typeId: 1, nickname: 'Minh', proxyId: 2 }),
      makeAccount(3, { typeId: 2, nickname: 'Muse 1' }),
    ]

    it('filters by the Có proxy / Không dùng proxy / Proxy lỗi chips', async () => {
      const { user } = await setup({ proxies, accounts: proxied })
      const panel = await openFilters(user)
      const group = within(panel).getByRole('group', { name: 'Proxy' })
      await user.click(within(group).getByRole('button', { name: 'Proxy lỗi' }))
      expect(screen.queryByText('Lan')).toBeNull()
      expect(screen.getByText('Minh')).toBeTruthy()
      await user.click(within(group).getByRole('button', { name: 'Proxy lỗi' }))
      await user.click(within(group).getByRole('button', { name: 'Không dùng proxy' }))
      expect(screen.queryByText('Minh')).toBeNull()
      expect(screen.getByText('Muse 1')).toBeTruthy()
    })

    it('picks proxies from the overlay list; only picked ones show as chips', async () => {
      const { user } = await setup({ proxies, accounts: proxied })
      const panel = await openFilters(user)
      const search = within(panel).getByRole('combobox', { name: 'Tìm proxy để lọc' })
      await user.type(search, 'vn')
      const list = screen.getByRole('listbox')
      expect(
        within(list)
          .getAllByRole('option')
          .map((o) => o.textContent),
      ).toEqual(['VN-011 tài khoản'])
      await user.click(within(list).getByRole('option'))
      expect(within(list).getByRole('option').getAttribute('aria-selected')).toBe('true')
      expect(screen.getByText('Lan')).toBeTruthy()
      expect(screen.queryByText('Minh')).toBeNull()
      const picked = within(panel).getByRole('list', { name: 'Proxy đã chọn' })
      expect(
        within(picked)
          .getAllByRole('listitem')
          .map((li) => li.textContent),
      ).toEqual(['VN-01'])
      const chips = screen.getByRole('list', { name: 'Bộ lọc đang dùng' })
      expect(within(chips).getByRole('listitem').textContent).toBe('Proxy: VN-01')
      // Esc chỉ đóng danh sách, bảng lọc vẫn mở.
      await user.keyboard('{Escape}')
      expect(screen.queryByRole('listbox')).toBeNull()
      expect(screen.getByRole('group', { name: 'Bộ lọc' })).toBeTruthy()
    })

    it('shows the status dot right before each proxy name, in the table and the filter chip', async () => {
      await setup({ proxies, accounts: proxied, initialProxyId: 2 })
      const dots = screen.getAllByRole('img', { name: 'Không kết nối được' })
      expect(dots).toHaveLength(2)
      for (const dot of dots) expect(dot.nextSibling!.textContent).toBe('JP-01')
    })

    it('opens pre-filtered by a proxy from the proxy screen, ignoring remembered filters', async () => {
      localStorage.setItem(ACCOUNTS_VIEW_KEY, JSON.stringify({ text: 'muse', typeIds: [2] }))
      await setup({ proxies, accounts: proxied, initialProxyId: 2 })
      expect(screen.getByText('Minh')).toBeTruthy()
      expect(screen.queryByText('Lan')).toBeNull()
      expect(screen.queryByText('Muse 1')).toBeNull()
      expect(screen.getByRole<HTMLInputElement>('searchbox', { name: 'Lọc tài khoản' }).value).toBe(
        '',
      )
    })

    it('opens the proxy of an account from the right-click menu', async () => {
      const { user, onOpenProxy } = await setup({ proxies, accounts: proxied })
      await screen.findByText('VN-01')
      await rightClick(user, 1)
      await user.click(screen.getByRole('menuitem', { name: 'Hiện thêm lựa chọn' }))
      await user.click(screen.getByRole('menuitem', { name: 'Mở proxy' }))
      expect(onOpenProxy).toHaveBeenCalledWith(1)
      expect(screen.getByText('lỗi')).toBeTruthy()
      expect(screen.getByText('Không dùng')).toBeTruthy()
    })
  })

  describe('Có / Không có filters', () => {
    // Cookie: #1 có 5, #2 có 0, #3 có 7 (setup).
    const mixed = [
      makeAccount(1, { typeId: 1, nickname: 'Lan', username: null, notes: 'vip' }),
      makeAccount(2, { typeId: 1, nickname: 'Minh', username: 'minh@x.vn', notes: 'vip' }),
      makeAccount(3, { typeId: 2, nickname: 'Muse 1', username: 'm1' }),
    ]
    const shown = () =>
      ['Lan', 'Minh', 'Muse 1'].filter((label) => screen.queryByText(label) !== null)

    it('shows three groups and needs every picked group to match', async () => {
      const { user } = await setup({ accounts: mixed })
      await screen.findByText('5 cookie')
      const panel = await openFilters(user)
      const chip = (group: string, name: string) =>
        within(within(panel).getByRole('group', { name: group })).getByRole('button', { name })
      await user.click(chip('Cookie', 'Có cookie'))
      expect(shown()).toEqual(['Lan', 'Muse 1'])
      await user.click(chip('Tên đăng nhập', 'Có tên đăng nhập'))
      expect(shown()).toEqual(['Muse 1'])
      await user.click(chip('Ghi chú', 'Có ghi chú'))
      expect(shown()).toEqual([])
      await user.click(chip('Tên đăng nhập', 'Có tên đăng nhập'))
      expect(shown()).toEqual(['Lan'])
    })

    it('shows the picked chips, removes one, and "Xóa bộ lọc" clears them all', async () => {
      const { user } = await setup({ accounts: mixed })
      await screen.findByText('5 cookie')
      const panel = await openFilters(user)
      await user.click(within(panel).getByRole('button', { name: 'Không có cookie' }))
      await user.click(within(panel).getByRole('button', { name: 'Có ghi chú' }))
      expect(shown()).toEqual(['Minh'])
      const chips = screen.getByRole('list', { name: 'Bộ lọc đang dùng' })
      expect(
        within(chips)
          .getAllByRole('listitem')
          .map((li) => li.textContent),
      ).toEqual(['Không có cookie', 'Có ghi chú'])
      await user.click(within(chips).getByRole('button', { name: /Không có cookie/ }))
      expect(shown()).toEqual(['Lan', 'Minh'])
      // Bấm ra ngoài đã đóng bảng lọc: mở lại để thử nút trong bảng.
      const reopened = await openFilters(user)
      await user.click(within(reopened).getByRole('button', { name: 'Không có ghi chú' }))
      await user.click(within(reopened).getByRole('button', { name: 'Xóa bộ lọc' }))
      expect(shown()).toEqual(['Lan', 'Minh', 'Muse 1'])
      expect(screen.queryByRole('list', { name: 'Bộ lọc đang dùng' })).toBeNull()
    })

    it('remembers the picked chips when the screen opens again', async () => {
      const { user, unmount, remount } = await setup({ accounts: mixed })
      const panel = await openFilters(user)
      await user.click(within(panel).getByRole('button', { name: 'Không có tên đăng nhập' }))
      unmount()
      remount()
      expect(shown()).toEqual(['Lan'])
    })
  })
})
