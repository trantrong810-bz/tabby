import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { AccountImportRow, AccountImportRowResult } from '../../../shared/types'
import { accountImportReason } from '../account-import-reason'
import { initI18n } from '../i18n'
import { AccountImportTable } from './AccountImportTable'

/** Chữ của ô, bỏ icon loại (chữ cái đầu chỉ để nhìn, trình đọc màn hình bỏ qua). */
const visibleText = (el: Element): string => {
  const copy = el.cloneNode(true) as Element
  copy.querySelectorAll('.type-icon').forEach((icon) => icon.remove())
  return copy.textContent ?? ''
}

// Task 3a của docs/plans/nhap-tai-khoan.md: bảng các dòng trong file nhập.
function row(index: number, patch: Partial<AccountImportRow>): AccountImportRow {
  return {
    index,
    stt: String(index),
    nickname: '',
    typeName: 'Facebook',
    typeId: 1,
    username: '',
    hasPassword: false,
    notes: '',
    cookieCount: 0,
    status: 'valid',
    noDuplicateCheck: false,
    ...patch,
  }
}

async function setup(
  rows: AccountImportRow[],
  results: [number, AccountImportRowResult | 'importing'][] = [],
) {
  const i18n = await initI18n()
  const props = { onOpenAccount: vi.fn(), onViewCookies: vi.fn() }
  render(
    <I18nextProvider i18n={i18n}>
      <AccountImportTable rows={rows} results={new Map(results)} {...props} />
    </I18nextProvider>,
  )
  return { ...props, user: userEvent.setup() }
}

const cellsOf = (index: number): HTMLElement[] =>
  within(screen.getAllByRole('row')[index]!).getAllByRole('cell')
const statusOf = (index: number) => cellsOf(index).at(-1)!.textContent

describe('AccountImportTable', () => {
  it('shows nine columns and the values of a row', async () => {
    const long = 'ghi chú dài'
    await setup([row(1, { nickname: 'An', username: 'an@x.com', hasPassword: true, notes: long })])
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      'Stt',
      'ID',
      'Tên gợi nhớ',
      'Loại',
      'Tên đăng nhập',
      'Mật khẩu',
      'Ghi chú',
      'Cookie',
      'Trạng thái',
    ])
    expect(cellsOf(1).map(visibleText)).toEqual([
      '1',
      '',
      'An',
      'Facebook',
      'an@x.com',
      'Có',
      long,
      '0',
      'Hợp lệ',
    ])
    expect(screen.getByTitle(long)).toBeTruthy()
  })

  it('shows the checked status of each row', async () => {
    await setup([
      row(1, { noDuplicateCheck: true }),
      row(2, { status: 'error', error: 'badField', errorDetail: 'notes' }),
      row(3, { status: 'error', error: 'badCookies', errorDetail: '2' }),
      row(4, { status: 'duplicate', duplicateOfAccount: 7 }),
      row(5, { status: 'duplicate', duplicateOfStt: '1' }),
    ])
    expect([1, 2, 3, 4, 5].map(statusOf)).toEqual([
      'Hợp lệ · Không kiểm tra được trùng',
      'Lỗi: Ghi chú quá dài',
      'Lỗi: 2 cookie sai',
      'Trùng với #7',
      'Trùng dòng 1',
    ])
  })

  it('shows the import result over the checked status', async () => {
    const { user, onOpenAccount } = await setup(
      [1, 2, 3, 4, 5].map((i) => row(i, {})),
      [
        [1, 'importing'],
        [2, { ok: true, accountId: 100, cookiesFailed: 0 }],
        [3, { ok: true, accountId: 101, cookiesFailed: 2 }],
        [4, { ok: false, reason: 'duplicate', duplicateOfAccount: 9 }],
        [5, { ok: false, reason: 'failed' }],
      ],
    )
    expect([1, 2, 3, 4, 5].map(statusOf)).toEqual([
      'Đang nhập',
      'Đã nhập',
      'Đã nhập (2 cookie không nạp được)',
      'Trùng với #9',
      'Lỗi',
    ])
    const open = screen.getByRole('button', { name: 'Mở tài khoản #100 ở bảng' })
    expect(open.textContent).toBe('#100')
    await user.click(open)
    expect(onOpenAccount).toHaveBeenCalledWith(100)
  })

  it('asks for the cookies of a row from its cookie count', async () => {
    const withCookies = row(1, { cookieCount: 3 })
    const { user, onViewCookies } = await setup([withCookies, row(2, {})])
    const button = screen.getByRole('button', { name: 'Mở cookie dòng 1' })
    expect(button.textContent).toBe('3')
    await user.click(button)
    expect(onViewCookies).toHaveBeenCalledWith(withCookies)
    // Dòng chưa có cookie cũng mở được, để thêm cookie.
    expect(screen.getByRole('button', { name: 'Mở cookie dòng 2' }).textContent).toBe('0')
  })

  it('accountImportReason gives the reason without the "Lỗi: " prefix', async () => {
    const { t } = await initI18n()
    expect(accountImportReason(t, row(1, { status: 'error', error: 'unknownType' }))).toBe(
      'loại chưa có trong app',
    )
    expect(
      accountImportReason(
        t,
        row(1, { status: 'error', error: 'badField', errorDetail: 'nickname' }),
      ),
    ).toBe('Tên gợi nhớ quá dài')
    expect(accountImportReason(t, row(1, {}))).toBe('')
  })
})

describe('AccountImportTable: type cell', () => {
  it('always puts an icon before the type, with the app name when the type exists', async () => {
    const i18n = await initI18n()
    const fb = {
      id: 1,
      name: 'Facebook',
      homeUrl: 'https://facebook.com/',
      color: null,
      icon: null,
      autoIcon: null,
      iconBg: null,
      sortOrder: 1,
      mcpEnabled: false,
      mcpPageControl: false,
      aiNotes: '',
      identityCookie: 'c_user',
      updatedAt: '2026-12-22T00:00:00.000Z',
    }
    render(
      <I18nextProvider i18n={i18n}>
        <AccountImportTable
          rows={[
            row(1, { typeName: 'facebook' }),
            row(2, { typeName: 'Zalo', typeId: null, status: 'error', error: 'unknownType' }),
          ]}
          results={new Map()}
          types={[fb]}
          onOpenAccount={vi.fn()}
          onViewCookies={vi.fn()}
        />
      </I18nextProvider>,
    )
    const typeCells = screen
      .getAllByRole('row')
      .slice(1)
      .map((r) => within(r).getAllByRole('cell')[3]!)
    expect(typeCells.map(visibleText)).toEqual(['Facebook', 'Zalo'])
    expect(typeCells.every((c) => c.querySelector('.type-icon'))).toBe(true)
  })
})
