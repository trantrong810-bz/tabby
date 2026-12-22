import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { accountDisplayName } from '../../../shared/account-name'
import type { Account, AccountType } from '../../../shared/types'
import { initI18n } from '../i18n'
import { createMockApi } from '../test-api'
import { Sidebar } from './Sidebar'

const type = (id: number, name: string): AccountType => ({
  id,
  name,
  homeUrl: 'https://example.com/',
  color: null,
  icon: null,
  autoIcon: null,
  iconBg: null,
  sortOrder: id,
  mcpEnabled: false,
  mcpPageControl: false,
  aiNotes: '',
  identityCookie: '',
  updatedAt: '',
})

const account = (id: number, typeId: number, label: string, extra: Partial<Account> = {}) =>
  ({
    id,
    typeId,
    uid: `u${id}`,
    label,
    username: null,
    notes: '',
    tags: [],
    hasPassword: false,
    hasTotp: false,
    alwaysOn: false,
    sleepAfterMinutes: null,
    closeAfterMinutes: null,
    proxyId: null,
    sortOrder: id,
    mcpEnabled: true,
    updatedAt: '',
    ...extra,
  }) satisfies Account

const TYPES = [type(1, 'Facebook'), type(2, 'Muse')]
const ACCOUNTS: [Account, Account, Account, Account] = [
  account(11, 1, 'An', { notes: 'khách sỉ' }),
  account(12, 1, 'Bình', { tags: ['VIP'] }),
  account(13, 1, 'Chi'),
  account(21, 2, 'Dũng', { notes: 'Khach si mien Nam' }),
]

async function setup(accounts: Account[] = ACCOUNTS) {
  const i18n = await initI18n()
  const spies = {
    onSelectAccount: vi.fn(),
    onDeleteAccount: vi.fn(),
    onEditAccount: vi.fn(),
    onTurnOnAccount: vi.fn(),
    onSetAlwaysOn: vi.fn(),
    onMatchingChange: vi.fn(),
    onReorderAccounts: vi.fn(),
    onReorderTypes: vi.fn(),
    selection: [] as number[][],
  }
  function Harness() {
    const [filter, setFilter] = useState('')
    const [picked, setPicked] = useState<ReadonlySet<number>>(new Set())
    return (
      <Sidebar
        types={TYPES}
        accounts={accounts}
        selectedAccountId={null}
        filter={filter}
        onFilterChange={setFilter}
        selectedIds={picked}
        onSelectionChange={(ids) => {
          spies.selection.push([...ids].sort())
          setPicked(ids)
        }}
        onSelectAccount={spies.onSelectAccount}
        onAddType={vi.fn()}
        onAddAccount={vi.fn()}
        onEditType={vi.fn()}
        onDeleteType={vi.fn()}
        onEditAccount={spies.onEditAccount}
        onDeleteAccount={spies.onDeleteAccount}
        onTurnOnAccount={spies.onTurnOnAccount}
        onSetAlwaysOn={spies.onSetAlwaysOn}
        onMatchingChange={spies.onMatchingChange}
        onReorderAccounts={spies.onReorderAccounts}
        onReorderTypes={spies.onReorderTypes}
      />
    )
  }
  render(
    <I18nextProvider i18n={i18n}>
      <Harness />
    </I18nextProvider>,
  )
  return spies
}

const row = (name: string) =>
  screen.getByRole('button', { name: new RegExp(`^#\\d+ \\(${name}\\)`) })

const lastSelection = (spies: { selection: number[][] }) => spies.selection.at(-1)

describe('Sidebar keyboard and multi-account menu', () => {
  beforeEach(() => {
    window.api = createMockApi()
  })

  it('moves focus with arrows and opens with Enter', async () => {
    const user = userEvent.setup()
    const spies = await setup()
    row('An').focus()
    await user.keyboard('{ArrowDown}')
    expect(document.activeElement).toBe(row('Bình'))
    await user.keyboard('{Enter}')
    expect(spies.onSelectAccount).toHaveBeenCalledWith(expect.objectContaining({ id: 12 }))
  })

  it('extends the selection with Shift+ArrowDown', async () => {
    const user = userEvent.setup()
    const spies = await setup()
    row('An').focus()
    await user.keyboard('{Shift>}{ArrowDown}{/Shift}')
    await user.keyboard('{Shift>}{ArrowDown}{/Shift}')
    expect(lastSelection(spies)).toEqual([11, 12, 13])
  })

  it('deletes the clicked row with Delete', async () => {
    const user = userEvent.setup()
    const spies = await setup()
    await user.click(row('Bình'))
    await user.keyboard('{Delete}')
    expect(spies.onDeleteAccount).toHaveBeenCalledWith([expect.objectContaining({ id: 12 })])
  })

  it('shows a bulk delete item for a multi-selection context menu', async () => {
    const user = userEvent.setup()
    const spies = await setup()
    await user.keyboard('{Control>}')
    await user.click(row('An'))
    await user.click(row('Chi'))
    await user.keyboard('{/Control}')
    fireEvent.contextMenu(row('Chi'))
    await user.click(screen.getByText('Xóa 2 tài khoản'))
    expect(spies.onDeleteAccount).toHaveBeenCalledWith([
      expect.objectContaining({ id: 11 }),
      expect.objectContaining({ id: 13 }),
    ])
  })

  it('targets only the right-clicked account when it is not selected', async () => {
    const user = userEvent.setup()
    const spies = await setup()
    await user.keyboard('{Control>}')
    await user.click(row('An'))
    await user.click(row('Chi'))
    await user.keyboard('{/Control}')
    fireEvent.contextMenu(row('Bình'))
    expect(screen.queryByText(/Xóa \d+ tài khoản/)).toBeNull()
    await user.click(screen.getByText('Xóa'))
    expect(spies.onDeleteAccount).toHaveBeenCalledWith([expect.objectContaining({ id: 12 })])
  })

  it('reports matching accounts while filtering', async () => {
    const user = userEvent.setup()
    const spies = await setup()
    await user.type(screen.getByRole('searchbox', { name: 'Lọc tài khoản' }), 'khach si')
    const last = spies.onMatchingChange.mock.calls.at(-1)?.[0] as ReadonlySet<number> | undefined
    expect(last).toBeDefined()
    expect([...(last ?? [])].sort((a, b) => a - b)).toEqual([11, 21])
  })

  it('sets the full display name as the row title', async () => {
    await setup()
    const cases: [string, Account][] = [
      ['An', ACCOUNTS[0]],
      ['Bình', ACCOUNTS[1]],
      ['Chi', ACCOUNTS[2]],
      ['Dũng', ACCOUNTS[3]],
    ]
    for (const [name, account] of cases) {
      expect(row(name).getAttribute('title')).toBe(accountDisplayName(account))
    }
  })
})
