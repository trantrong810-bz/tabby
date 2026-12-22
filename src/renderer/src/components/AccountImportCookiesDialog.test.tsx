import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { AccountImportCookie } from '../../../shared/types'
import { initI18n } from '../i18n'
import { AccountImportCookiesDialog } from './AccountImportCookiesDialog'

// Task 2 của docs/plans/nhap-tai-khoan.md: hộp chỉ xem cookie của một dòng trong file nhập.
const cookies: AccountImportCookie[] = [
  {
    name: 'c_user',
    value: '100042',
    domain: '.facebook.com',
    path: '/',
    secure: true,
    httpOnly: false,
    session: false,
    expirationDate: 1893456000,
  },
  {
    name: 'xs',
    value: 'abc',
    domain: '.facebook.com',
    path: '/',
    secure: true,
    httpOnly: true,
    session: true,
  },
  {
    name: 'bad name',
    value: '1',
    domain: '.facebook.com',
    path: '/',
    secure: false,
    httpOnly: false,
    session: true,
    error: 'name: is not a valid cookie name',
  },
]

async function renderDialog(list: AccountImportCookie[] | null) {
  const i18n = await initI18n()
  const onClose = vi.fn()
  render(
    <I18nextProvider i18n={i18n}>
      <AccountImportCookiesDialog stt="7" cookies={list} onClose={onClose} />
    </I18nextProvider>,
  )
  return onClose
}

describe('AccountImportCookiesDialog', () => {
  it('lists each cookie with name, value, domain, path, expiry and flags', async () => {
    await renderDialog(cookies)
    const dialog = screen.getByRole('dialog', { name: 'Cookie dòng 7' })
    const table = within(dialog).getByRole('table')
    for (const head of ['Tên', 'Giá trị', 'Tên miền', 'Đường dẫn', 'Hết hạn', 'Cờ'])
      expect(within(table).getByRole('columnheader', { name: head })).toBeTruthy()
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(3)
    expect(within(rows[0]!).getByText('c_user')).toBeTruthy()
    expect(within(rows[0]!).getByText('100042')).toBeTruthy()
    expect(within(rows[0]!).getByText('Secure')).toBeTruthy()
    expect(within(rows[0]!).getByText(/2030/)).toBeTruthy()
    expect(within(rows[1]!).getByText('Hết khi đóng phiên')).toBeTruthy()
    expect(within(rows[1]!).getByText('Secure · HttpOnly')).toBeTruthy()
  })

  it('shows the reason on the row of a bad cookie', async () => {
    await renderDialog(cookies)
    const row = screen.getByText('bad name').closest('tr')!
    expect(row.textContent).toContain('Lỗi: name: is not a valid cookie name')
  })

  it('is read only: no box to type in and no edit or delete button', async () => {
    await renderDialog(cookies)
    const dialog = screen.getByRole('dialog')
    expect(within(dialog).queryAllByRole('textbox')).toHaveLength(0)
    expect(
      within(dialog)
        .getAllByRole('button')
        .map((b) => b.textContent?.trim() || b.getAttribute('aria-label')),
    ).toEqual(expect.not.arrayContaining(['Sửa', 'Xóa']))
  })

  it('says when the row has no cookie, and closes', async () => {
    const user = userEvent.setup()
    const onClose = await renderDialog([])
    expect(screen.getByText('Dòng này không có cookie.')).toBeTruthy()
    const closes = screen.getAllByRole('button', { name: 'Đóng' })
    await user.click(closes[closes.length - 1]!)
    expect(onClose).toHaveBeenCalled()
  })
})
