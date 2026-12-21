import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Account } from '../../../shared/types'
import { initI18n } from '../i18n'
import { createMockApi } from '../test-api'
import { CredentialBar } from './CredentialBar'

const account = (patch: Partial<Account> = {}): Account => ({
  id: 7,
  typeId: 1,
  uid: 'u7',
  label: 'FB 7',
  username: 'a@x.vn',
  notes: '',
  tags: [],
  hasPassword: true,
  hasTotp: false,
  alwaysOn: false,
  sleepAfterMinutes: null,
  closeAfterMinutes: null,
  proxyId: null,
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

  it('copies username and password through main, never showing the password', async () => {
    const user = userEvent.setup()
    await renderBar(account())
    expect(screen.getByRole('group', { name: 'Thông tin đăng nhập' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Chép tên đăng nhập' }))
    expect(window.api.copyAccountField).toHaveBeenCalledWith(7, 'username')
    await user.click(screen.getByRole('button', { name: 'Chép mật khẩu' }))
    expect(window.api.copyAccountField).toHaveBeenLastCalledWith(7, 'password')
    expect(await screen.findByRole('status')).toHaveProperty(
      'textContent',
      'Đã chép, tự xóa sau 30 giây',
    )
    expect(screen.queryByRole('button', { name: 'Chép mã 2FA' })).toBeNull()
    expect(window.api.getTotpCode).not.toHaveBeenCalled()
  })

  it('hides buttons for missing fields', async () => {
    await renderBar(account({ username: null }))
    expect(screen.queryByRole('button', { name: 'Chép tên đăng nhập' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Chép mật khẩu' })).toBeTruthy()
  })

  it('shows the current 2FA code, refreshes it every second, and copies it', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const getTotpCode = vi
      .fn()
      .mockResolvedValueOnce({ code: '111111', secondsLeft: 2 })
      .mockResolvedValue({ code: '222222', secondsLeft: 30 })
    window.api = createMockApi({ getTotpCode })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    const { unmount } = await renderBar(account({ hasTotp: true, hasPassword: false }))
    expect(await screen.findByText('111111')).toBeTruthy()
    expect(screen.getByText('còn 2 giây')).toBeTruthy()
    expect(getTotpCode).toHaveBeenCalledWith(7)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1000)
    })
    expect(await screen.findByText('222222')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Chép mã 2FA' }))
    expect(window.api.copyAccountField).toHaveBeenCalledWith(7, 'totp')
    const calls = getTotpCode.mock.calls.length
    unmount()
    await act(async () => {
      await vi.advanceTimersByTimeAsync(3000)
    })
    expect(getTotpCode.mock.calls.length).toBe(calls)
  })
})
