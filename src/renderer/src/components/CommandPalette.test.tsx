import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Account, AccountType } from '../../../shared/types'
import { initI18n } from '../i18n'
import { createMockApi } from '../test-api'
import { CommandPalette, type PaletteCommand } from './CommandPalette'

const type: AccountType = {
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
}

function account(id: number, label: string, username: string | null = null): Account {
  return {
    id,
    typeId: 1,
    uid: `acc-${id}`,
    nickname: label,
    username,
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
  }
}

async function setup(commands: PaletteCommand[] = [], onSelectResults = vi.fn()) {
  const i18n = await initI18n()
  const onOpenAccount = vi.fn()
  const onClose = vi.fn()
  const accounts = [account(12, 'Shop Hoa Mai', 'hoamai'), account(31, '', 'hoaphuong')]
  render(
    <I18nextProvider i18n={i18n}>
      <CommandPalette
        types={[type]}
        accounts={accounts}
        openAccountIds={[12]}
        commands={commands}
        onOpenAccount={onOpenAccount}
        onSelectResults={onSelectResults}
        onClose={onClose}
      />
    </I18nextProvider>,
  )
  return { onOpenAccount, onClose, accounts }
}

describe('CommandPalette', () => {
  beforeEach(() => {
    window.api = createMockApi()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('lists open tabs and commands before typing, focused on the search box', async () => {
    const run = vi.fn()
    await setup([{ id: 'lock', label: 'Khóa app', run }])
    const input = screen.getByRole('combobox', { name: 'Tìm tài khoản hoặc lệnh' })
    expect(document.activeElement).toBe(input)
    const options = screen.getAllByRole('option')
    // Bỏ phần icon ẩn (aria-hidden), chỉ so chữ người dùng đọc được.
    const visibleText = (o: HTMLElement): string => {
      const copy = o.cloneNode(true) as HTMLElement
      copy.querySelectorAll('[aria-hidden="true"]').forEach((n) => n.remove())
      return copy.textContent ?? ''
    }
    expect(options.map(visibleText)).toEqual([
      '#12 (Shop Hoa Mai) - hoamaiFacebook · đang mở',
      'Khóa app',
    ])
    expect(options[0]!.getAttribute('aria-selected')).toBe('true')
    expect(input.getAttribute('aria-activedescendant')).toBe(options[0]!.id)
  })

  it('searches accounts after a short pause and opens the chosen one with Enter', async () => {
    const { onOpenAccount, onClose } = await setup()
    const found = account(31, '', 'hoaphuong')
    window.api.searchAccounts = vi.fn().mockResolvedValue([found])
    vi.useFakeTimers()
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'hoa' } })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(150)
    })
    expect(window.api.searchAccounts).toHaveBeenCalledWith('hoa')
    expect(screen.getByRole('option', { name: /31 - hoaphuong/ })).toBeTruthy()
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter' })
    expect(onClose).toHaveBeenCalled()
    expect(onOpenAccount).toHaveBeenCalledWith(found)
  })

  it('puts the icon of the type before its name', async () => {
    await setup()
    const name = document.querySelector('.nav-row-meta .type-text')
    expect(name?.textContent).toContain('Facebook')
    expect(name?.firstElementChild?.classList.contains('type-icon')).toBe(true)
  })

  it('filters commands ignoring Vietnamese accents and moves with the arrow keys', async () => {
    const lock = vi.fn()
    const security = vi.fn()
    await setup([
      { id: 'lock', label: 'Khóa app', run: lock },
      { id: 'security', label: 'Bảo mật', run: security },
    ])
    const user = userEvent.setup()
    await user.type(screen.getByRole('combobox'), 'bao mat')
    expect(await screen.findByRole('option', { name: 'Bảo mật' })).toBeTruthy()
    expect(screen.queryByRole('option', { name: 'Khóa app' })).toBeNull()
    await user.keyboard('{ArrowDown}{ArrowUp}{Enter}')
    expect(security).toHaveBeenCalled()
  })

  it('says when nothing matches', async () => {
    await setup([{ id: 'lock', label: 'Khóa app', run: vi.fn() }])
    const user = userEvent.setup()
    await user.type(screen.getByRole('combobox'), 'zzz')
    expect(await screen.findByText('Không tìm thấy gì.')).toBeTruthy()
  })

  it('runs a command on click', async () => {
    const run = vi.fn()
    const { onClose } = await setup([{ id: 'lock', label: 'Khóa app', run }])
    await userEvent.setup().click(screen.getByRole('option', { name: 'Khóa app' }))
    expect(onClose).toHaveBeenCalled()
    expect(run).toHaveBeenCalled()
  })

  it('offers to select every result in the accounts screen', async () => {
    const onSelectResults = vi.fn()
    const { onClose, accounts } = await setup([], onSelectResults)
    window.api.searchAccounts = vi.fn().mockResolvedValue(accounts)
    vi.useFakeTimers()
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'hoa' } })
    await act(async () => {
      await vi.advanceTimersByTimeAsync(150)
    })
    fireEvent.click(
      screen.getByRole('option', { name: 'Chọn tất cả 2 kết quả trong Quản lý tài khoản' }),
    )
    expect(onClose).toHaveBeenCalled()
    expect(onSelectResults).toHaveBeenCalledWith('hoa', accounts)
  })
})
