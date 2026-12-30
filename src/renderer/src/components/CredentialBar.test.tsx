import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Account } from '../../../shared/types'
import { initI18n } from '../i18n'
import { createMockApi } from '../test-api'
import { CredentialBar } from './CredentialBar'
import { CoversProbe, pageCovers } from '../test-covers'

const account = (patch: Partial<Account> = {}): Account => ({
  id: 7,
  typeId: 1,
  uid: 'u7',
  nickname: 'FB 7',
  username: 'a@x.vn',
  notes: '',
  tags: [],
  hasPassword: true,
  hasTotp: false,
  alwaysOn: false,
  sleepAfterMinutes: null,
  closeAfterMinutes: null,
  proxyId: null,
  createdAt: null,
  sortOrder: 0,
  mcpEnabled: true,
  updatedAt: '',
  ...patch,
})

async function renderBar(a: Account) {
  const i18n = await initI18n()
  return render(
    <I18nextProvider i18n={i18n}>
      <CredentialBar account={a} />
    </I18nextProvider>,
  )
}

describe('CredentialBar', () => {
  beforeEach(() => {
    window.api = createMockApi()
  })
  afterEach(() => vi.useRealTimers())

  it('renders nothing when the account has nothing to copy', async () => {
    const { container } = await renderBar(account({ username: null, hasPassword: false }))
    expect(container.innerHTML).toBe('')
  })

  it('is one Sign-in button; its menu copies username and password, never showing the password', async () => {
    const user = userEvent.setup()
    const i18n = await initI18n()
    render(
      <I18nextProvider i18n={i18n}>
        <CoversProbe>
          <CredentialBar account={account()} />
        </CoversProbe>
      </I18nextProvider>,
    )
    expect(screen.getByRole('group', { name: 'Thông tin đăng nhập' })).toBeTruthy()
    // Chỉ một nút trên thanh công cụ (rà soát giao diện đợt 3, mục 15A).
    expect(screen.getAllByRole('button')).toHaveLength(1)
    const trigger = screen.getByRole('button', { name: /Đăng nhập/ })
    await user.click(trigger)
    expect(pageCovers().dialogOpen).toBe(true)
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Chép tên đăng nhập',
      'Chép mật khẩu',
    ])
    await user.click(screen.getByRole('menuitem', { name: 'Chép tên đăng nhập' }))
    expect(window.api.copyAccountField).toHaveBeenCalledWith(7, 'username')
    expect(screen.queryByRole('menu')).toBeNull()
    expect(pageCovers().hidden).toBe(false)
    await user.click(trigger)
    await user.click(screen.getByRole('menuitem', { name: 'Chép mật khẩu' }))
    expect(window.api.copyAccountField).toHaveBeenLastCalledWith(7, 'password')
    expect(await screen.findByRole('status')).toHaveProperty(
      'textContent',
      'Đã chép, tự xóa sau 30 giây',
    )
    expect(window.api.getTotpCode).not.toHaveBeenCalled()
  })

  it('Esc closes the menu and returns focus to the button', async () => {
    const user = userEvent.setup()
    await renderBar(account())
    const trigger = screen.getByRole('button', { name: /Đăng nhập/ })
    await user.click(trigger)
    expect(document.activeElement?.textContent).toBe('Chép tên đăng nhập')
    await user.keyboard('{ArrowDown}')
    expect(document.activeElement?.textContent).toBe('Chép mật khẩu')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).toBeNull()
    expect(document.activeElement).toBe(trigger)
  })

  it('hides items for missing fields', async () => {
    const user = userEvent.setup()
    await renderBar(account({ username: null }))
    await user.click(screen.getByRole('button', { name: /Đăng nhập/ }))
    expect(screen.queryByRole('menuitem', { name: 'Chép tên đăng nhập' })).toBeNull()
    expect(screen.getByRole('menuitem', { name: 'Chép mật khẩu' })).toBeTruthy()
  })

  it('shows the 2FA code inside the menu only while it is open, refreshing every second', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const getTotpCode = vi
      .fn()
      .mockResolvedValueOnce({ code: '111111', secondsLeft: 2 })
      .mockResolvedValue({ code: '222222', secondsLeft: 30 })
    window.api = createMockApi({ getTotpCode })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const { unmount } = await renderBar(account({ hasTotp: true, hasPassword: false }))
    expect(getTotpCode).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: /Đăng nhập/ }))
    expect(
      await screen.findByRole('menuitem', { name: 'Chép mã 2FA: 111111 (còn 2 giây)' }),
    ).toBeTruthy()
    expect(getTotpCode).toHaveBeenCalledWith(7)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000)
    })
    const item = await screen.findByRole('menuitem', { name: 'Chép mã 2FA: 222222 (còn 30 giây)' })
    await user.click(item)
    expect(window.api.copyAccountField).toHaveBeenCalledWith(7, 'totp')
    // Menu đóng thì thôi lấy mã.
    const calls = getTotpCode.mock.calls.length
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000)
    })
    expect(getTotpCode.mock.calls.length).toBe(calls)
    unmount()
  })
})
