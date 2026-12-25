import { makeTab } from '../test-accounts'
import { createMockApi } from '../test-api'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  Account,
  AccountType,
  AiTabActivity,
  TabState,
  TabStatus,
} from '../../../shared/types'
import { initI18n } from '../i18n'
import { aiTab } from '../test-ai'
import { Sidebar } from './Sidebar'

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

interface RenderOptions {
  types?: AccountType[]
  accounts?: Account[]
  selectedAccountId?: number | null
  onSelectAccount?: (account: Account) => void
  onOpenBlank?: (type: AccountType) => void
  onManageAccounts?: (accounts: Account[]) => void
  tabStatusFor?: (accountId: number) => TabStatus | null
  aiFor?: (browserId: number) => AiTabActivity | null
  blanks?: TabState[]
}

async function renderSidebar(options: RenderOptions = {}) {
  const i18n = await initI18n()
  const props = {
    types: options.types ?? [],
    accounts: options.accounts ?? [],
    selectedAccountId: options.selectedAccountId ?? null,
    onSelectAccount: options.onSelectAccount ?? vi.fn(),
    onOpenBlank: options.onOpenBlank ?? vi.fn(),
    onCloseBrowsers: vi.fn(),
    onSetAlwaysOn: vi.fn(),
    onManageAccounts: options.onManageAccounts ?? vi.fn(),
    slotFor: (id: number) => id,
    tabStatusFor: options.tabStatusFor,
    aiFor: options.aiFor,
    blanks: options.blanks,
  }
  const utils = render(
    <I18nextProvider i18n={i18n}>
      <Sidebar {...props} />
    </I18nextProvider>,
  )
  return { ...utils, props }
}

describe('Sidebar', () => {
  beforeEach(() => {
    window.api = createMockApi({
      listAccountTypes: vi.fn(),
      listAccounts: vi.fn(),
      searchAccounts: vi.fn(),
    })
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('marks the browsers the AI uses right before the status dot', async () => {
    const states: Record<number, AiTabActivity> = {
      10: aiTab({ browserId: 10 }),
      [-1]: aiTab({ browserId: -1, stopped: true }),
    }
    await renderSidebar({
      types: [makeType()],
      accounts: [makeAccount(), makeAccount({ id: 11 })],
      blanks: [makeTab(-1, { slot: 30, blank: { typeId: 1, saved: {}, proxyId: null } })],
      tabStatusFor: () => 'running',
      aiFor: (id) => states[id] ?? null,
    })
    const mark = screen.getByRole('img', { name: 'AI đang điều khiển' })
    expect(mark.nextElementSibling!.classList.contains('status-dot')).toBe(true)
    expect(mark.closest('[data-row-key]')!.textContent).toContain('#10')
    expect(
      screen
        .getByRole('img', { name: 'Đã dừng AI' })
        .nextElementSibling!.classList.contains('status-dot'),
    ).toBe(true)
    expect(document.querySelectorAll('.ai-mark')).toHaveLength(2)
  })

  it('lists open browsers of every type by number, with the type icon before the ID', async () => {
    const slots: Record<number, number> = { 10: 2, 20: 1 }
    const i18n = await initI18n()
    const { props, rerender } = await renderSidebar()
    rerender(
      <I18nextProvider i18n={i18n}>
        <Sidebar
          {...props}
          types={[makeType(), makeType({ id: 2, name: 'Muse' })]}
          accounts={[makeAccount(), makeAccount({ id: 20, typeId: 2 }), makeAccount({ id: 30 })]}
          slotFor={(id) => slots[id] ?? null}
          blanks={[makeTab(-1, { slot: 3, blank: { typeId: 1, saved: {}, proxyId: null } })]}
        />
      </I18nextProvider>,
    )
    const rows = [...document.querySelectorAll('.account-row')]
    expect(rows.map((el) => el.querySelector('.account-label')!.textContent)).toEqual([
      '#20 (acc1) - user1',
      '#10 (acc1) - user1',
      'Trống',
    ])
    // Trình duyệt "Trống" có icon của loại chọn lúc mở.
    expect(rows.map((el) => el.querySelector('.type-icon') !== null)).toEqual([true, true, true])
    expect(rows[2]!.textContent).toContain('Facebook')
    expect(rows[0]!.querySelector('.type-icon')!.previousElementSibling!.className).toBe('row-slot')
    expect(rows[0]!.getAttribute('title')).toBe('Muse: #20 (acc1) - user1')
    expect(document.querySelector('.type-row')).toBeNull()
  })

  it('has only the four agreed items on right click, and two for an empty browser', async () => {
    const onManageAccounts = vi.fn()
    const user = userEvent.setup()
    const { props, rerender } = await renderSidebar({
      types: [makeType()],
      accounts: [makeAccount()],
      onManageAccounts,
    })
    const items = () => screen.getAllByRole('menuitem').map((el) => el.textContent)
    await user.pointer({ keys: '[MouseRight]', target: screen.getByText('#10 (acc1) - user1') })
    expect(items()).toEqual(['Tới quản lý tài khoản', 'Đi tới', 'Đóng', 'Bật luôn chạy'])
    await user.click(screen.getByRole('menuitem', { name: 'Tới quản lý tài khoản' }))
    expect(onManageAccounts).toHaveBeenCalledWith([expect.objectContaining({ id: 10 })])
    rerender(
      <I18nextProvider i18n={await initI18n()}>
        <Sidebar
          {...props}
          blanks={[makeTab(-1, { blank: { typeId: 1, saved: {}, proxyId: null } })]}
        />
      </I18nextProvider>,
    )
    await user.pointer({ keys: '[MouseRight]', target: screen.getByText('Trống') })
    expect(items()).toEqual(['Đi tới', 'Đóng'])
  })

  it('says how to open a browser when none is open', async () => {
    await renderSidebar({ types: [makeType()], accounts: [] })
    expect(screen.getByText(/^Chưa mở trình duyệt nào/)).toBeTruthy()
  })

  it('a click only selects an account; double click, Enter or right-click › Đi tới opens it', async () => {
    const type = makeType({ id: 1, name: 'Facebook' })
    const account = makeAccount({ id: 10, typeId: 1, nickname: 'acc1' })
    const onSelectAccount = vi.fn()
    const user = userEvent.setup()

    await renderSidebar({ types: [type], accounts: [account], onSelectAccount })
    const label = screen.getByText('#10 (acc1) - user1')
    const rowButton = label.closest('button')!
    await user.click(label)
    expect(onSelectAccount).not.toHaveBeenCalled()
    expect(rowButton.getAttribute('aria-pressed')).toBe('true')
    expect(label.closest('li')!.className).toContain('focused')

    await user.dblClick(label)
    expect(onSelectAccount).toHaveBeenCalledTimes(1)

    rowButton.focus()
    await user.keyboard('{Enter}')
    expect(onSelectAccount).toHaveBeenCalledTimes(2)

    await user.pointer({ keys: '[MouseRight]', target: label })
    await user.click(screen.getByRole('menuitem', { name: 'Đi tới' }))
    expect(onSelectAccount).toHaveBeenCalledTimes(3)
    expect(onSelectAccount).toHaveBeenLastCalledWith(account)
  })

  it('has no buttons on a row, marks the one being viewed apart from the selected one', async () => {
    const type = makeType({ id: 1, name: 'Facebook' })
    const user = userEvent.setup()
    await renderSidebar({
      types: [type],
      accounts: [
        makeAccount({ id: 10, typeId: 1, nickname: 'acc1' }),
        makeAccount({ id: 11, typeId: 1, nickname: 'acc2' }),
      ],
      selectedAccountId: 10,
      tabStatusFor: () => 'active',
    })
    const viewing = screen.getByText('#10 (acc1) - user1').closest('li')!
    const other = screen.getByText('#11 (acc2) - user1').closest('li')!
    await user.click(within(other).getByRole('button'))
    expect(within(viewing).getAllByRole('button')).toHaveLength(1)
    expect(within(other).getAllByRole('button')).toHaveLength(1)
    expect(within(viewing).getByRole('button').getAttribute('aria-current')).toBe('true')
    expect(viewing.className).not.toContain('focused')
    expect(other.className).toContain('focused')
    expect(within(other).getByRole('button').getAttribute('aria-current')).toBeNull()
    // Đóng menu bằng Esc thì bàn phím về lại đúng hàng.
    await user.pointer({ keys: '[MouseRight]', target: within(other).getByRole('button') })
    expect(document.activeElement!.getAttribute('role')).toBe('menuitem')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).toBeNull()
    expect(document.activeElement).toBe(within(other).getByRole('button'))
  })

  it('has no add-type button; without types it points to the account manager', async () => {
    await renderSidebar({ types: [], accounts: [] })
    expect(screen.getByText(/^Chưa có loại tài khoản nào.*Quản lý tài khoản/)).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Thêm loại tài khoản' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Mở trình duyệt mới' })).toBeNull()
  })

  it('opens an empty browser of the type picked from the + menu', async () => {
    const types = [makeType(), makeType({ id: 2, name: 'Muse' })]
    const onOpenBlank = vi.fn()
    const user = userEvent.setup()
    await renderSidebar({ types, onOpenBlank })
    await user.click(screen.getByRole('button', { name: 'Mở trình duyệt mới' }))
    const items = screen.getAllByRole('menuitem')
    expect(items.map((el) => el.lastChild!.textContent)).toEqual(['Facebook', 'Muse'])
    expect(items.every((el) => el.querySelector('.type-icon'))).toBe(true)
    await user.click(items[1]!)
    expect(onOpenBlank).toHaveBeenCalledWith(types[1])
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('mixes empty browsers with accounts by number, and finds them with the filter', async () => {
    const type = makeType({ id: 1, name: 'Facebook' })
    const blank = (id: number, slot: number, typeId = 1) =>
      makeTab(id, {
        slot,
        title: 'Đăng nhập Facebook',
        blank: { typeId, saved: {}, proxyId: null },
      })
    const { props, rerender } = await renderSidebar({
      types: [type],
      accounts: [
        makeAccount({ id: 1, typeId: 1, nickname: 'A', username: null }),
        makeAccount({ id: 3, typeId: 1, nickname: 'C', username: null }),
      ],
    })
    const i18n = await initI18n()
    const onSelectBlank = vi.fn()
    const onSelectionChange = vi.fn()
    const show = (filter: string) =>
      rerender(
        <I18nextProvider i18n={i18n}>
          <Sidebar
            {...props}
            blanks={[blank(-2, 4), blank(-1, 2), blank(-3, 5, 9)]}
            onSelectBlank={onSelectBlank}
            onSelectionChange={onSelectionChange}
            filter={filter}
            onFilterChange={vi.fn()}
          />
        </I18nextProvider>,
      )
    const labels = () =>
      [...document.querySelectorAll('.account-row')].map(
        (el) =>
          `${el.querySelector('.row-slot [aria-hidden]')!.textContent} ${el.querySelector('.account-label')!.textContent}`,
      )
    show('')
    expect(labels()).toEqual(['1 #1 (A)', '2 Trống', '3 #3 (C)', '4 Trống', '5 Trống'])
    const user = userEvent.setup()
    await user.click(screen.getByText('#1 (A)'))
    await user.keyboard('{ArrowDown}{Enter}')
    expect(onSelectBlank).toHaveBeenCalledWith(expect.objectContaining({ id: -1 }))
    // Shift chọn qua trình duyệt "Trống" thì chỉ lấy tài khoản.
    await user.click(screen.getByText('#1 (A)'))
    await user.keyboard('{Shift>}{ArrowDown}{ArrowDown}{/Shift}')
    expect([...(onSelectionChange.mock.lastCall![0] as Set<number>)].every((id) => id > 0)).toBe(
      true,
    )
    show('trong')
    expect(labels()).toEqual(['2 Trống', '4 Trống', '5 Trống'])
    show('dang nhap')
    expect(labels()).toHaveLength(3)
    show('A')
    expect(labels()).toContain('1 #1 (A)')
  })
})
