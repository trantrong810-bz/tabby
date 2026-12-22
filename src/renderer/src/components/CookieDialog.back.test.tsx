import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { CookieRecord } from '../../../shared/types'
import { initI18n } from '../i18n'
import { createMockApi } from '../test-api'
import { CookieDialog } from './CookieDialog'

const rec = (patch: Partial<CookieRecord>): CookieRecord => ({
  name: 'c_user',
  value: '42',
  domain: '.facebook.com',
  hostOnly: false,
  path: '/',
  secure: true,
  httpOnly: true,
  sameSite: 'no_restriction',
  session: false,
  expirationDate: 1800000000,
  ...patch,
})

const cookies = [rec({})]

const pages = [
  { id: 1, title: 'Facebook', url: 'https://m.facebook.com/home' },
  { id: 2, title: 'Messenger', url: 'https://www.messenger.com/t/1' },
]

async function setup() {
  window.api = createMockApi({
    listCookies: vi.fn().mockResolvedValue(cookies),
  })
  const i18n = await initI18n()
  const onClose = vi.fn()
  render(
    <I18nextProvider i18n={i18n}>
      <CookieDialog
        accountId={7}
        accountName="#7 (Shop A)"
        pageUrl="https://m.facebook.com/home"
        pages={pages}
        activePageId={1}
        onClose={onClose}
      />
    </I18nextProvider>,
  )
  await screen.findByText('c_user')
  return { onClose, user: userEvent.setup() }
}

const listTitle = () => screen.queryByText('Cookie: #7 (Shop A)')
const closeButton = () =>
  within(screen.getByRole('dialog').querySelector<HTMLElement>('.dialog-header')!).getByRole(
    'button',
    { name: 'Đóng' },
  )

describe('CookieDialog back to list', () => {
  it('returns to the list from the add form with the X button', async () => {
    const { user, onClose } = await setup()
    await user.click(screen.getByRole('button', { name: 'Thêm cookie' }))
    expect(screen.queryByLabelText('Tên miền')).toBeTruthy()
    expect(listTitle()).toBeNull()
    await user.click(closeButton())
    expect(listTitle()).toBeTruthy()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('returns to the list from the add form on cancel', async () => {
    const { user, onClose } = await setup()
    await user.click(screen.getByRole('button', { name: 'Thêm cookie' }))
    expect(listTitle()).toBeNull()
    fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }))
    expect(listTitle()).toBeTruthy()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('returns to the list from the import form with the X button', async () => {
    const { user, onClose } = await setup()
    await user.click(screen.getByRole('button', { name: 'Nhập' }))
    expect(screen.getByLabelText('Dán cookie (JSON hoặc cookies.txt)')).toBeTruthy()
    expect(listTitle()).toBeNull()
    await user.click(closeButton())
    expect(listTitle()).toBeTruthy()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('calls onClose once when the X button is clicked in the list', async () => {
    const { user, onClose } = await setup()
    await user.click(closeButton())
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('clears the save error when going back to the list', async () => {
    const { user } = await setup()
    vi.mocked(window.api.saveCookie).mockRejectedValueOnce(new Error('name: bad'))
    await user.click(screen.getByRole('button', { name: 'Thêm cookie' }))
    await user.type(screen.getByLabelText('Tên'), 'x')
    await user.click(screen.getByRole('button', { name: 'Lưu' }))
    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('Không lưu được cookie')
    expect(alert.closest('form')).not.toBeNull()
    await user.click(screen.getByRole('button', { name: 'Hủy' }))
    expect(listTitle()).toBeTruthy()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
