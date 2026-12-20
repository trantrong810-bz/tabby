import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { AccountType } from '../../../shared/types'
import { initI18n } from '../i18n'
import { createMockApi } from '../test-api'
import { makeAccount } from '../test-accounts'
import { AccountsScreen } from './AccountsScreen'

const type = (id: number, name: string): AccountType => ({
  id,
  name,
  homeUrl: 'https://x.test/',
  color: null,
  icon: null,
  autoIcon: null,
  sortOrder: id,
  mcpEnabled: false,
  updatedAt: '2026-12-20T00:00:00.000Z',
})

const accounts = [
  makeAccount(1, { typeId: 1, label: 'Lan' }),
  makeAccount(2, { typeId: 1, label: 'Minh' }),
  makeAccount(3, { typeId: 2, label: 'Muse 1' }),
]

async function setup(types = [type(1, 'Facebook'), type(2, 'Muse')]) {
  window.api = createMockApi({
    updateAccounts: vi.fn().mockResolvedValue(2),
    getCookieCounts: vi.fn().mockResolvedValue({ 1: 5, 2: 0 }),
    copyCookies: vi.fn().mockResolvedValue(5),
  })
  const i18n = await initI18n()
  const props = {
    onOpenAccount: vi.fn(),
    onEditAccount: vi.fn(),
    onDataChanged: vi.fn(),
    onClose: vi.fn(),
  }
  const view = (t: AccountType[]) => (
    <I18nextProvider i18n={i18n}>
      <AccountsScreen
        types={t}
        accounts={accounts}
        initialTypeId={null}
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
  }
}

const rowBox = (name: string) => screen.getByRole('checkbox', { name: `Chọn ${name}` })

describe('AccountsScreen', () => {
  it('shows the first type and switches type', async () => {
    const { user } = await setup()
    expect(screen.getByRole('tab', { name: /Facebook/ }).getAttribute('aria-selected')).toBe('true')
    expect(screen.getByText('Lan')).toBeTruthy()
    expect(screen.queryByText('Muse 1')).toBeNull()
    await user.click(rowBox('#1 (Lan) - user1'))
    await user.click(screen.getByRole('tab', { name: /Muse/ }))
    expect(screen.getByText('Muse 1')).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'Tài khoản đang chọn' })).toBeNull()
    expect(window.api.getAccountColumns).toHaveBeenCalledWith(2)
  })

  it('filters rows by text', async () => {
    const { user } = await setup()
    await user.type(screen.getByRole('searchbox', { name: 'Lọc tài khoản' }), 'minh')
    expect(screen.queryByText('Lan')).toBeNull()
    expect(screen.getByText('Minh')).toBeTruthy()
  })

  it('deletes the selected rows after confirming', async () => {
    const { user, onDataChanged } = await setup()
    await user.click(rowBox('#1 (Lan) - user1'))
    await user.click(rowBox('#2 (Minh) - user2'))
    const bar = screen.getByRole('region', { name: 'Tài khoản đang chọn' })
    expect(within(bar).getByRole('status').textContent).toBe('Đã chọn 2')
    await user.click(within(bar).getByRole('button', { name: 'Xóa' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Xóa' }))
    await waitFor(() => expect(window.api.removeAccounts).toHaveBeenCalledWith([1, 2]))
    expect(onDataChanged).toHaveBeenCalled()
  })

  it('edits the selected rows in bulk', async () => {
    const { user } = await setup()
    await user.click(screen.getByRole('checkbox', { name: 'Chọn mọi dòng đang hiện' }))
    await user.click(
      within(screen.getByRole('region', { name: 'Tài khoản đang chọn' })).getByRole('button', {
        name: 'Sửa',
      }),
    )
    const dialog = screen.getByRole('dialog')
    await user.click(
      within(within(dialog).getByRole('group', { name: 'Luôn chạy' })).getByRole('checkbox'),
    )
    await user.click(within(dialog).getByRole('button', { name: 'Lưu' }))
    await waitFor(() =>
      expect(window.api.updateAccounts).toHaveBeenCalledWith([1, 2], { alwaysOn: true }),
    )
  })

  it('saves the chosen columns for the type', async () => {
    const { user } = await setup()
    await user.click(screen.getByRole('button', { name: 'Cột' }))
    await user.click(screen.getByRole('checkbox', { name: 'Ghi chú' }))
    expect(window.api.setAccountColumns).toHaveBeenCalledWith(1, expect.arrayContaining(['notes']))
  })

  it('"Bật" runs the selected accounts in the background and stays on the screen', async () => {
    const { user, onOpenAccount, onClose } = await setup()
    await user.click(screen.getByRole('checkbox', { name: 'Chọn mọi dòng đang hiện' }))
    const bar = screen.getByRole('region', { name: 'Tài khoản đang chọn' })
    await user.click(within(bar).getByRole('button', { name: 'Bật' }))
    expect(window.api.openTabInBackground).toHaveBeenCalledWith(1)
    expect(window.api.openTabInBackground).toHaveBeenCalledWith(2)
    expect(window.api.openTab).not.toHaveBeenCalled()
    expect(onOpenAccount).not.toHaveBeenCalled()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('"Bật" on a row runs that account in the background', async () => {
    const { user, onOpenAccount } = await setup()
    await user.click(screen.getAllByRole('button', { name: 'Bật' })[0]!)
    expect(window.api.openTabInBackground).toHaveBeenCalledWith(1)
    expect(onOpenAccount).not.toHaveBeenCalled()
  })

  it('closes with Escape', async () => {
    const { user, onClose } = await setup()
    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalled()
  })

  it('moves to another type when the shown type is deleted, empty when none is left', async () => {
    const { rerender } = await setup()
    rerender([type(2, 'Muse')])
    await waitFor(() => expect(screen.getByText('Muse 1')).toBeTruthy())
    rerender([])
    expect(screen.getByText('Chưa có loại tài khoản nào.')).toBeTruthy()
  })

  it('loads cookie counts per type and copies cookies', async () => {
    const { user } = await setup()
    expect(await screen.findByText('5 cookie')).toBeTruthy()
    expect(window.api.getCookieCounts).toHaveBeenCalledWith(1)
    await user.click(screen.getByRole('button', { name: 'Copy cookie của #1 (Lan) - user1' }))
    await user.click(screen.getByRole('menuitem', { name: 'Copy dạng JSON' }))
    expect(window.api.copyCookies).toHaveBeenCalledWith(1, 'json')
    expect((await screen.findByRole('status', { name: '' })).textContent).toBe('Đã chép 5 cookie.')
    await user.click(screen.getByRole('tab', { name: /Muse/ }))
    expect(window.api.getCookieCounts).toHaveBeenCalledWith(2)
  })

  it('tells when copying cookies fails', async () => {
    const { user } = await setup()
    vi.mocked(window.api.copyCookies).mockRejectedValueOnce(new Error('x'))
    await screen.findByText('5 cookie')
    await user.click(screen.getByRole('button', { name: 'Copy cookie của #1 (Lan) - user1' }))
    await user.click(screen.getByRole('menuitem', { name: 'Copy dạng JSON' }))
    expect((await screen.findByRole('alert')).textContent).toBe('Không chép được cookie. Thử lại.')
  })
})
