import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { AccountImportRow } from '../../../shared/types'
import { initI18n } from '../i18n'
import { createMockApi } from '../test-api'
import { cookieItem } from '../test-cookies'
import { AccountImportCookiesDialog } from './AccountImportCookiesDialog'

const row = {
  index: 6,
  stt: '7',
  status: 'error',
  error: 'badCookies',
  errorDetail: '1',
  cookieCount: 2,
} as unknown as AccountImportRow
const good = cookieItem(1, { name: 'c_user' })
const bad = cookieItem(2, { name: 'bad name', error: 'name: is not a valid cookie name' })

async function setup(readOnly = false) {
  window.api = createMockApi({
    getAccountImportCookies: vi.fn().mockResolvedValue([good, bad]),
    removeAccountImportCookies: vi.fn().mockResolvedValue({ cookies: [good], rows: [row] }),
  })
  const i18n = await initI18n()
  const onRows = vi.fn()
  render(
    <I18nextProvider i18n={i18n}>
      <AccountImportCookiesDialog
        sessionId="s1"
        row={row}
        readOnly={readOnly}
        onRows={onRows}
        onClose={vi.fn()}
      />
    </I18nextProvider>,
  )
  await screen.findByText('c_user')
  return { onRows, user: userEvent.setup() }
}

const footer = () =>
  Array.from(
    screen.getByRole('dialog', { name: 'Cookie dòng 7' }).querySelectorAll('.dialog-footer button'),
  ).map((b) => b.textContent)

describe('AccountImportCookiesDialog', () => {
  it('finds the wrong cookie, deletes it, and gives back the checked rows', async () => {
    const { user, onRows } = await setup()
    expect(footer()).toEqual(['Thêm cookie', 'Nhập', 'Xuất', 'Đóng'])
    expect(screen.getByText('bad name').closest('tr')!.textContent).toContain('Tên không hợp lệ')
    await user.click(screen.getByRole('button', { name: 'Lọc cookie' }))
    const panel = screen.getByRole('group', { name: 'Lọc cookie' })
    await user.click(within(panel).getByRole('button', { name: 'Lỗi 1' }))
    expect(screen.queryByText('c_user')).toBeNull()
    await user.click(screen.getByText('bad name'))
    await user.keyboard('{Delete}')
    expect(window.api.removeAccountImportCookies).toHaveBeenCalledWith('s1', 6, [2])
    expect(onRows).toHaveBeenCalledWith([row])
    expect(await screen.findByText('Đã xóa 1 cookie.')).toBeTruthy()
  })

  it('only views and exports a row that was already imported', async () => {
    const { user } = await setup(true)
    expect(footer()).toEqual(['Xuất', 'Đóng'])
    await user.click(screen.getByText('bad name'))
    await user.keyboard('{Delete}{Enter}')
    expect(window.api.removeAccountImportCookies).not.toHaveBeenCalled()
    expect(screen.queryByRole('dialog', { name: 'Sửa cookie' })).toBeNull()
    expect(screen.getByRole('region', { name: 'Hàng đang chọn' }).textContent).toContain(
      'Chuột phải để xuất',
    )
  })
})
