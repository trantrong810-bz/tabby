import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'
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
const ACCOUNTS = [
  account(11, 1, 'An', { notes: 'khách sỉ' }),
  account(12, 1, 'Bình', { tags: ['VIP'] }),
  account(13, 1, 'Chi'),
  account(21, 2, 'Dũng', { notes: 'Khach si mien Nam' }),
]

async function setup(accounts: Account[] = ACCOUNTS) {
  const i18n = await initI18n()
  const spies = {
    onSelectAccount: vi.fn(),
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
        onEditAccount={vi.fn()}
        onDeleteAccount={vi.fn()}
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

describe('Sidebar selection, filter and ordering', () => {
  beforeEach(() => {
    window.api = createMockApi()
  })

  it('filters by notes and tags and selects every match', async () => {
    const user = userEvent.setup()
    const spies = await setup()
    await user.type(screen.getByRole('searchbox', { name: 'Lọc tài khoản' }), 'khach si')
    expect(screen.getByRole('status').textContent).toBe('2 tài khoản khớp')
    expect(screen.queryByText(/Bình/)).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Chọn tất cả' }))
    expect(lastSelection(spies)).toEqual([11, 21])
    await user.clear(screen.getByRole('searchbox'))
    await user.type(screen.getByRole('searchbox'), 'vip')
    expect(row('Bình')).toBeTruthy()
    expect(screen.queryByText(/\(An\)/)).toBeNull()
  })

  it('toggles with Ctrl+click and selects a range with Shift+click without opening tabs', async () => {
    const user = userEvent.setup()
    const spies = await setup()
    await user.keyboard('{Control>}')
    await user.click(row('An'))
    await user.keyboard('{/Control}')
    expect(lastSelection(spies)).toEqual([11])
    await user.keyboard('{Shift>}')
    await user.click(row('Dũng'))
    await user.keyboard('{/Shift}')
    expect(lastSelection(spies)).toEqual([11, 12, 13, 21])
    expect(spies.onSelectAccount).not.toHaveBeenCalled()
    expect(row('An').textContent).toContain('đã chọn')
    // Bấm thường: bỏ chọn nhiều, chỉ chọn tài khoản này, chưa mở tab.
    await user.click(row('Chi'))
    expect(lastSelection(spies)).toEqual([])
    expect(spies.onSelectAccount).not.toHaveBeenCalled()
    // Bấm đúp mới mở.
    await user.dblClick(row('Chi'))
    expect(spies.onSelectAccount).toHaveBeenCalledWith(expect.objectContaining({ id: 13 }))
  })

  it('selects all with Ctrl+A in the list and clears with Esc', async () => {
    const user = userEvent.setup()
    const spies = await setup()
    row('An').focus()
    await user.keyboard('{Control>}a{/Control}')
    expect(lastSelection(spies)).toEqual([11, 12, 13, 21])
    await user.keyboard('{Escape}')
    expect(lastSelection(spies)).toEqual([])
  })

  it('moves an account or a type with Alt+arrow keys', async () => {
    const user = userEvent.setup()
    const spies = await setup()
    row('An').focus()
    await user.keyboard('{Alt>}{ArrowDown}{/Alt}')
    expect(spies.onReorderAccounts).toHaveBeenCalledWith(1, [12, 11, 13])
    screen.getByRole('button', { name: /^Muse/ }).focus()
    await user.keyboard('{Alt>}{ArrowUp}{/Alt}')
    expect(spies.onReorderTypes).toHaveBeenCalledWith([2, 1])
  })

  it('reorders accounts by drag and drop within a type only', async () => {
    const spies = await setup()
    const from = row('Chi').closest('li')!
    const to = row('An').closest('li')!
    const other = row('Dũng').closest('li')!
    const dataTransfer = { setData: vi.fn(), effectAllowed: '', dropEffect: '' }
    act(() => {
      fireEvent.dragStart(from, { dataTransfer })
      fireEvent.dragOver(other, { dataTransfer, clientY: 0 })
      fireEvent.drop(other, { dataTransfer, clientY: 0 })
    })
    expect(spies.onReorderAccounts).not.toHaveBeenCalled()
    act(() => {
      fireEvent.dragStart(from, { dataTransfer })
      fireEvent.dragOver(to, { dataTransfer, clientY: -1 })
      fireEvent.drop(to, { dataTransfer, clientY: -1 })
    })
    expect(spies.onReorderAccounts).toHaveBeenCalledWith(1, [13, 11, 12])
  })

  it('renders only the rows in view for a long list', async () => {
    const many = Array.from({ length: 1000 }, (_, i) => account(100 + i, 1, `n${i}`))
    const height = vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600)
    try {
      await setup(many)
      const rendered = document.querySelectorAll('.tree-rows > li').length
      expect(rendered).toBeGreaterThan(10)
      expect(rendered).toBeLessThan(100)
    } finally {
      height.mockRestore()
    }
  })
})
