import { createMockApi } from '../test-api'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Account, AccountType, TabStatus } from '../../../shared/types'
import { initI18n } from '../i18n'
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
    label: 'acc1',
    username: 'user1',
    notes: '',
    tags: [],
    hasPassword: false,
    hasTotp: false,
    alwaysOn: false,
    sleepAfterMinutes: null,
    closeAfterMinutes: null,
    proxyId: null,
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
  onAddType?: () => void
  onAddAccount?: (type: AccountType) => void
  onEditType?: (type: AccountType) => void
  onDeleteType?: (type: AccountType) => void
  onEditAccount?: (accounts: Account[]) => void
  onDeleteAccount?: (accounts: Account[]) => void
  onManageType?: (type: AccountType) => void
  tabStatusFor?: (accountId: number) => TabStatus | null
}

async function renderSidebar(options: RenderOptions = {}) {
  const i18n = await initI18n()
  const props = {
    types: options.types ?? [],
    accounts: options.accounts ?? [],
    selectedAccountId: options.selectedAccountId ?? null,
    onSelectAccount: options.onSelectAccount ?? vi.fn(),
    onAddType: options.onAddType ?? vi.fn(),
    onAddAccount: options.onAddAccount ?? vi.fn(),
    onEditType: options.onEditType ?? vi.fn(),
    onDeleteType: options.onDeleteType ?? vi.fn(),
    onEditAccount: options.onEditAccount ?? vi.fn(),
    onDeleteAccount: options.onDeleteAccount ?? vi.fn(),
    onManageType: options.onManageType,
    slotFor: (id: number) => id,
    tabStatusFor: options.tabStatusFor,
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

  it('groups accounts under the correct type', async () => {
    const type = makeType({ id: 1, name: 'Facebook' })
    const account = makeAccount({ id: 10, typeId: 1, label: 'acc1', username: 'u1' })

    await renderSidebar({ types: [type], accounts: [account] })

    expect(screen.getByText('Facebook')).toBeTruthy()
    expect(screen.getByText('#10 (acc1) - u1')).toBeTruthy()
  })

  it('collapses and expands a type to hide and show its accounts', async () => {
    const type = makeType({ id: 1, name: 'Facebook' })
    const account = makeAccount({ id: 10, typeId: 1, label: 'acc1' })
    const user = userEvent.setup()

    await renderSidebar({ types: [type], accounts: [account] })
    expect(screen.getByText('#10 (acc1) - user1')).toBeTruthy()

    const collapse = screen.getByRole('button', { name: /Facebook/ })
    expect(collapse.getAttribute('title')).toBe('Thu gọn')
    expect(collapse.getAttribute('aria-expanded')).toBe('true')
    await user.click(collapse)
    expect(screen.queryByText('#10 (acc1) - user1')).toBeNull()

    const expand = screen.getByRole('button', { name: /Facebook/ })
    expect(expand.getAttribute('title')).toBe('Mở rộng')
    expect(expand.getAttribute('aria-expanded')).toBe('false')
    await user.click(expand)
    expect(screen.getByText('#10 (acc1) - user1')).toBeTruthy()
  })

  it('a click only selects an account; double click, Enter, the Open button or right-click › Đi tới opens it', async () => {
    const type = makeType({ id: 1, name: 'Facebook' })
    const account = makeAccount({ id: 10, typeId: 1, label: 'acc1' })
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

    await user.click(screen.getByRole('button', { name: 'Mở' }))
    expect(onSelectAccount).toHaveBeenCalledTimes(3)

    await user.pointer({ keys: '[MouseRight]', target: label })
    const menuOpen = document.querySelector<HTMLElement>('.menu .menu-item')!
    expect(menuOpen.textContent).toBe('Đi tới')
    await user.click(menuOpen)
    expect(onSelectAccount).toHaveBeenCalledTimes(4)
    expect(onSelectAccount).toHaveBeenLastCalledWith(account)
  })

  it('hides the Open button on the account that is open and being viewed', async () => {
    const type = makeType({ id: 1, name: 'Facebook' })
    const viewing = makeAccount({ id: 10, typeId: 1, label: 'acc1' })
    const other = makeAccount({ id: 11, typeId: 1, label: 'acc2' })
    await renderSidebar({
      types: [type],
      accounts: [viewing, other],
      selectedAccountId: 10,
      tabStatusFor: (id) => (id === 10 ? 'active' : null),
    })
    const viewingRow = screen.getByText('#10 (acc1) - user1').closest('li')!
    const otherRow = screen.getByText('#11 (acc2) - user1').closest('li')!
    expect(viewingRow.className).toContain('viewing')
    expect(within(viewingRow).queryByRole('button', { name: 'Mở' })).toBeNull()
    expect(within(otherRow).getByRole('button', { name: 'Mở' })).toBeTruthy()
  })

  it('shows the empty state and an add-type button when there are no types', async () => {
    const onAddType = vi.fn()
    const user = userEvent.setup()

    await renderSidebar({ types: [], accounts: [], onAddType })

    expect(screen.getByText('Chưa có loại tài khoản nào.')).toBeTruthy()
    await user.click(screen.getByText('Thêm loại tài khoản'))
    expect(onAddType).toHaveBeenCalled()
  })

  it('routes the + and ⋯ buttons to the correct handlers', async () => {
    const type = makeType({ id: 1, name: 'Facebook' })
    const account = makeAccount({ id: 10, typeId: 1, label: 'acc1' })
    const onAddType = vi.fn()
    const onAddAccount = vi.fn()
    const onEditType = vi.fn()
    const onDeleteType = vi.fn()
    const user = userEvent.setup()

    await renderSidebar({
      types: [type],
      accounts: [account],
      onAddType,
      onAddAccount,
      onEditType,
      onDeleteType,
    })

    await user.click(screen.getByLabelText('Thêm loại tài khoản'))
    expect(onAddType).toHaveBeenCalled()

    await user.click(screen.getByLabelText('Thêm tài khoản vào loại'))
    expect(onAddAccount).toHaveBeenCalledWith(type)

    await user.click(screen.getAllByRole('button', { name: 'Thao tác khác' })[0]!)
    await user.click(screen.getByRole('menuitem', { name: 'Sửa' }))
    expect(onEditType).toHaveBeenCalledWith(type)

    await user.click(screen.getAllByRole('button', { name: 'Thao tác khác' })[0]!)
    await user.click(screen.getByRole('menuitem', { name: 'Xóa' }))
    expect(onDeleteType).toHaveBeenCalledWith(type)
  })

  it('opens account management for a type from its menu', async () => {
    const type = makeType({ id: 1, name: 'Facebook' })
    const onManageType = vi.fn()
    const user = userEvent.setup()
    await renderSidebar({ types: [type], onManageType })
    const row = screen.getByText('Facebook').closest('li')!
    await user.click(within(row).getByRole('button', { name: 'Thao tác khác' }))
    await user.click(screen.getByRole('menuitem', { name: 'Quản lý tài khoản' }))
    expect(onManageType).toHaveBeenCalledWith(type)
  })
})
