import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { Account, AccountType, TabStatus } from '../../../shared/types'
import { initI18n } from '../i18n'
import { Sidebar } from './Sidebar'

const type = (id: number, name: string): AccountType => ({
  id,
  name,
  homeUrl: 'https://example.com',
  color: '#000000',
  icon: null,
  autoIcon: null,
  iconBg: null,
  sortOrder: id,
  mcpEnabled: false,
  mcpPageControl: false,
  aiNotes: '',
  identityCookie: '',
  updatedAt: '2026-12-19T00:00:00.000Z',
})

const account = (id: number, typeId: number, label: string, alwaysOn = false): Account => ({
  id,
  typeId,
  uid: `acc-${id}`,
  label,
  username: '',
  notes: '',
  tags: [],
  hasPassword: false,
  hasTotp: false,
  alwaysOn,
  sleepAfterMinutes: null,
  closeAfterMinutes: null,
  proxyId: null,
  sortOrder: id,
  mcpEnabled: false,
  updatedAt: '2026-12-19T00:00:00.000Z',
})

const types = [type(1, 'Facebook'), type(2, 'Muse')]
const accounts = [
  account(10, 1, 'Shop A'),
  account(11, 1, 'Shop B', true),
  account(20, 2, 'Kênh C'),
  account(21, 2, 'Kênh D'),
]
const statuses: Record<number, TabStatus> = { 10: 'active', 11: 'sleeping', 20: 'unloaded' }
/** Kênh D chưa mở: không có số, không hiện. */
const slots: Record<number, number> = { 10: 3, 11: 1, 20: 2 }

async function setup() {
  const i18n = await initI18n()
  const onCloseTab = vi.fn()
  function Harness() {
    const [filter, setFilter] = useState('')
    return (
      <Sidebar
        types={types}
        accounts={accounts}
        selectedAccountId={null}
        slotFor={(id) => slots[id] ?? null}
        tabStatusFor={(id) => statuses[id] ?? null}
        onCloseTab={onCloseTab}
        filter={filter}
        onFilterChange={setFilter}
        onSelectAccount={vi.fn()}
        onAddType={vi.fn()}
        onAddAccount={vi.fn()}
        onEditType={vi.fn()}
        onDeleteType={vi.fn()}
        onEditAccount={vi.fn()}
        onDeleteAccount={vi.fn()}
      />
    )
  }
  render(
    <I18nextProvider i18n={i18n}>
      <Harness />
    </I18nextProvider>,
  )
  return { onCloseTab, user: userEvent.setup() }
}

const shownAccounts = () =>
  Array.from(document.querySelectorAll('.account-label')).map((el) => el.textContent?.trim())

const filterBox = () => screen.getByRole('searchbox', { name: 'Lọc trình duyệt đang mở' })

const chip = (name: string) =>
  within(screen.getByRole('group', { name: 'Bộ lọc' })).getByRole('button', { name })

describe('Sidebar filters', () => {
  it('opens a filter panel with a status group and an account type group of chips', async () => {
    const { user } = await setup()
    const button = screen.getByRole('button', { name: 'Bộ lọc' })
    expect(button.getAttribute('aria-expanded')).toBe('false')
    await user.click(button)
    expect(button.getAttribute('aria-expanded')).toBe('true')
    const panel = screen.getByRole('group', { name: 'Bộ lọc' })
    const status = within(panel).getByRole('group', { name: 'Trạng thái' })
    const type = within(panel).getByRole('group', { name: 'Loại tài khoản' })
    expect(
      within(status)
        .getAllByRole('button')
        .map((i) => i.textContent),
    ).toEqual(['Đang ngủ', 'Luôn chạy'])
    // Chip loại có icon loại đứng trước tên, như ở thanh bên.
    const typeChips = within(type).getAllByRole('button')
    expect(typeChips.map((i) => i.lastChild?.textContent)).toEqual(['Facebook', 'Muse'])
    expect(typeChips.every((i) => i.firstElementChild?.classList.contains('type-icon'))).toBe(true)
    const chips = within(panel).getAllByRole('button')
    expect(chips.every((i) => i.getAttribute('aria-pressed') === 'false')).toBe(true)
    await user.click(within(status).getByRole('button', { name: 'Đang ngủ' }))
    expect(
      within(status).getByRole('button', { name: 'Đang ngủ' }).getAttribute('aria-pressed'),
    ).toBe('true')
  })

  it('shows a chip for each chosen filter and only accounts that match', async () => {
    const { user } = await setup()
    await user.click(screen.getByRole('button', { name: 'Bộ lọc' }))
    await user.click(chip('Đang ngủ'))
    expect(shownAccounts()).toEqual(['#11 (Shop B)', '#20 (Kênh C)'])
    const chips = screen.getByRole('list', { name: 'Bộ lọc đang dùng' })
    expect(
      within(chips)
        .getAllByRole('listitem')
        .map((c) => c.textContent),
    ).toEqual(['Đang ngủ'])
    expect(screen.getByRole('status').textContent).toBe('2 tài khoản khớp')
  })

  it('clears every chip at once, from the chip row or the filter panel', async () => {
    const { user } = await setup()
    await user.click(screen.getByRole('button', { name: 'Bộ lọc' }))
    await user.click(chip('Đang ngủ'))
    expect(screen.getByRole('list', { name: 'Bộ lọc đang dùng' })).toBeTruthy()
    const panel = screen.getByRole('group', { name: 'Bộ lọc' })
    await user.click(within(panel).getByRole('button', { name: 'Xóa bộ lọc' }))
    expect(screen.queryByRole('list', { name: 'Bộ lọc đang dùng' })).toBeNull()
    expect(within(panel).queryByRole('button', { name: 'Xóa bộ lọc' })).toBeNull()
    await user.click(chip('Đang ngủ'))
    const row = screen.getByRole('list', { name: 'Bộ lọc đang dùng' }).parentElement!
    await user.click(within(row).getByRole('button', { name: 'Xóa bộ lọc' }))
    expect(screen.queryByRole('list', { name: 'Bộ lọc đang dùng' })).toBeNull()
  })

  it('combines filters and typed text: all must match', async () => {
    const { user } = await setup()
    await user.click(screen.getByRole('button', { name: 'Bộ lọc' }))
    await user.click(chip('Đang ngủ'))
    await user.click(chip('Facebook'))
    expect(shownAccounts()).toEqual(['#11 (Shop B)'])
    await user.type(filterBox(), 'Shop A')
    expect(shownAccounts()).toEqual([])
  })

  it('filters sleeping (asleep or closed to save memory) and always-on accounts', async () => {
    const { user } = await setup()
    await user.click(screen.getByRole('button', { name: 'Bộ lọc' }))
    await user.click(chip('Đang ngủ'))
    expect(shownAccounts()).toEqual(['#11 (Shop B)', '#20 (Kênh C)'])
    await user.click(chip('Đang ngủ'))
    await user.click(chip('Luôn chạy'))
    expect(shownAccounts()).toEqual(['#11 (Shop B)'])
  })

  it('removes a filter with the x on its chip', async () => {
    const { user } = await setup()
    await user.click(screen.getByRole('button', { name: 'Bộ lọc' }))
    await user.click(chip('Muse'))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('group', { name: 'Bộ lọc' })).toBeNull()
    expect(shownAccounts()).toEqual(['#20 (Kênh C)'])
    await user.click(screen.getByRole('button', { name: 'Bỏ lọc Muse' }))
    expect(screen.queryByRole('list', { name: 'Bộ lọc đang dùng' })).toBeNull()
    expect(shownAccounts()).toHaveLength(3)
  })

  it('marks the filter button when filters are on', async () => {
    const { user } = await setup()
    const button = screen.getByRole('button', { name: 'Bộ lọc' })
    expect(button.classList.contains('active')).toBe(false)
    await user.click(button)
    await user.click(chip('Luôn chạy'))
    expect(button.classList.contains('active')).toBe(true)
  })
})

describe('Sidebar account rows', () => {
  it('shows every type with its total, but only open browsers, by number', async () => {
    await setup()
    expect(screen.getByRole('heading', { name: 'Loại tài khoản' })).toBeTruthy()
    expect([...document.querySelectorAll('.type-count')].map((el) => el.textContent)).toEqual([
      '2',
      '2',
    ])
    expect(shownAccounts()).toEqual(['#11 (Shop B)', '#10 (Shop A)', '#20 (Kênh C)'])
    expect(
      [...document.querySelectorAll('.row-slot [aria-hidden]')].map((el) => el.textContent),
    ).toEqual(['1', '3', '2'])
    expect(screen.getByRole('button', { name: /^Trình duyệt số 3 ?#10 \(Shop A\)/ })).toBeTruthy()
  })

  it('lets only types be dragged', async () => {
    await setup()
    const draggable = (selector: string) =>
      [...document.querySelectorAll(selector)].map((li) => li.getAttribute('draggable'))
    expect(draggable('.type-row')).toEqual(['true', 'true'])
    expect(draggable('.account-item')).toEqual([null, null, null])
  })

  it('shows the tab state on each row and a pin for always-on accounts', async () => {
    await setup()
    const row = (label: string) => screen.getByText(label, { exact: false }).closest('li')!
    expect(within(row('Shop A')).getByRole('img', { name: 'đang mở' })).toBeTruthy()
    expect(within(row('Shop B')).getByRole('img', { name: 'ngủ' })).toBeTruthy()
    expect(within(row('Shop B')).getByRole('img', { name: 'Luôn chạy' })).toBeTruthy()
    expect(within(row('Kênh C')).getByRole('img', { name: 'đã đóng' })).toBeTruthy()
  })

  it('closes an open tab from the row menu', async () => {
    const { onCloseTab, user } = await setup()
    const row = screen.getByText('Shop A', { exact: false }).closest('li')!
    await user.click(within(row).getByRole('button', { name: 'Thao tác khác' }))
    await user.click(within(row).getByRole('menuitem', { name: 'Đóng tab' }))
    expect(onCloseTab).toHaveBeenCalledWith([accounts[0]])
  })
})
