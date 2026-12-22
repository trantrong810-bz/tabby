import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type {
  AccountImportPreview,
  AccountImportRow,
  AccountImportRowResult,
} from '../../../shared/types'
import { initI18n } from '../i18n'
import { createMockApi } from '../test-api'
import { AccountImportDialog } from './AccountImportDialog'

// Task 3 của docs/plans/nhap-tai-khoan.md: hộp nhập tài khoản (dán/chọn file → danh sách → nhập).
const SESSION = '123e4567-e89b-12d3-a456-426614174000'

function row(index: number, patch: Partial<AccountImportRow>): AccountImportRow {
  return {
    index,
    stt: String(index),
    label: '',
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

const PREVIEW: AccountImportPreview = {
  sessionId: SESSION,
  rows: [
    row(1, { label: 'An', username: 'an@x.com', hasPassword: true, cookieCount: 3 }),
    row(2, { typeName: 'Zalo', typeId: null, status: 'error', error: 'unknownType' }),
    row(3, { typeName: 'Muse', typeId: 2, cookieCount: 1, noDuplicateCheck: true }),
    row(4, { status: 'duplicate', duplicateOfAccount: 7, cookieCount: 2 }),
    row(5, { status: 'duplicate', duplicateOfStt: '1', username: 'AN@x.com', hasPassword: true }),
  ],
}

async function setup(results: AccountImportRowResult[] = []) {
  const queue = [...results]
  window.api = createMockApi({
    previewAccountImportText: vi.fn().mockResolvedValue(PREVIEW),
    previewAccountImportFile: vi.fn().mockResolvedValue(null),
    getAccountImportCookies: vi.fn().mockResolvedValue([
      {
        name: 'c_user',
        value: '1',
        domain: '.facebook.com',
        path: '/',
        secure: true,
        httpOnly: false,
        session: true,
      },
    ]),
    importAccountRow: vi.fn(() =>
      Promise.resolve(queue.shift() ?? ({ ok: false, reason: 'failed' } as const)),
    ),
    copyAccountImportErrors: vi.fn().mockResolvedValue(1),
    saveAccountImportSample: vi.fn().mockResolvedValue(true),
    discardAccountImport: vi.fn().mockResolvedValue(undefined),
  })
  const i18n = await initI18n()
  const props = { onClose: vi.fn(), onOpenAccount: vi.fn(), onViewImported: vi.fn() }
  render(
    <I18nextProvider i18n={i18n}>
      <AccountImportDialog {...props} />
    </I18nextProvider>,
  )
  return { ...props, user: userEvent.setup() }
}

async function check(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByLabelText('Dán từ Excel hoặc nội dung file CSV'))
  await user.paste('1\tAn\tFacebook\tan@x.com\tpw\t\t[]')
  await user.click(screen.getByRole('button', { name: 'Kiểm tra' }))
  await screen.findByRole('table')
}

// Bảng đầu là danh sách dòng; nhập xong có thêm bảng tổng kết ở sau.
const rowOf = (stt: string): HTMLElement =>
  within(screen.getAllByRole('table')[0]!)
    .getAllByRole('row')
    .find((r) => within(r).queryAllByRole('cell')[0]?.textContent === stt)!

describe('AccountImportDialog', () => {
  beforeEach(() => vi.clearAllMocks())

  it('starts with a paste box, choose file, sample download and its fake cookie note', async () => {
    const { user } = await setup()
    expect(screen.getByRole('dialog', { name: 'Nhập tài khoản' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Kiểm tra' }).hasAttribute('disabled')).toBe(true)
    expect(screen.getByText(/cookie giả, không đăng nhập được gì/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Tải file mẫu' }))
    expect(window.api.saveAccountImportSample).toHaveBeenCalled()
    expect(await screen.findByText('Đã lưu file mẫu.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Chọn file' }))
    expect(window.api.previewAccountImportFile).toHaveBeenCalled()
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('checks pasted text in main and lists every row with its status', async () => {
    const { user } = await setup()
    await check(user)
    expect(window.api.previewAccountImportText).toHaveBeenCalledWith(
      '1\tAn\tFacebook\tan@x.com\tpw\t\t[]',
    )
    const heads = within(screen.getByRole('table'))
      .getAllByRole('columnheader')
      .map((h) => h.textContent)
    expect(heads).toEqual([
      'Stt',
      'ID',
      'Tên hiển thị',
      'Loại',
      'Tên đăng nhập',
      'Mật khẩu',
      'Ghi chú',
      'Cookie',
      'Trạng thái',
    ])
    expect(rowOf('1').textContent).toContain('Hợp lệ')
    expect(within(rowOf('1')).getByText('Có')).toBeTruthy()
    expect(within(rowOf('3')).getByText('Không')).toBeTruthy()
    expect(rowOf('2').textContent).toContain('Lỗi: loại chưa có trong app')
    expect(rowOf('3').textContent).toContain('Không kiểm tra được trùng')
    expect(rowOf('4').textContent).toContain('Trùng với #7')
    expect(rowOf('5').textContent).toContain('Trùng dòng 1')
    expect(screen.getByText('2 hợp lệ · 1 lỗi · 2 trùng')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Nhập 2 dòng hợp lệ' })).toBeTruthy()
  })

  it('filters to rows with errors with a chip', async () => {
    const { user } = await setup()
    await check(user)
    await user.click(screen.getByRole('button', { name: 'Chỉ xem dòng lỗi' }))
    const body = within(screen.getByRole('table')).getAllByRole('row').slice(1)
    expect(body).toHaveLength(1)
    expect(body[0]!.textContent).toContain('Zalo')
  })

  it('opens the read-only cookie viewer from the cookie count', async () => {
    const { user } = await setup()
    await check(user)
    await user.click(screen.getByRole('button', { name: 'Xem cookie dòng 1' }))
    expect(window.api.getAccountImportCookies).toHaveBeenCalledWith(SESSION, 1)
    expect(await screen.findByRole('dialog', { name: 'Cookie dòng 1' })).toBeTruthy()
  })

  it('copies error rows with their reasons through main', async () => {
    const { user } = await setup()
    await check(user)
    await user.click(screen.getByRole('button', { name: 'Chép dòng lỗi' }))
    expect(window.api.copyAccountImportErrors).toHaveBeenCalledWith(SESSION, {
      2: 'loại chưa có trong app',
    })
    expect(await screen.findByText('Đã chép 1 dòng lỗi.')).toBeTruthy()
  })

  it('imports valid rows one by one, fills IDs and shows a summary per type', async () => {
    const { user, onOpenAccount, onViewImported } = await setup([
      { ok: true, accountId: 100, cookiesFailed: 0 },
      { ok: true, accountId: 101, cookiesFailed: 1 },
    ])
    await check(user)
    await user.click(screen.getByRole('button', { name: 'Nhập 2 dòng hợp lệ' }))
    await screen.findByText('Đã nhập xong')
    expect(vi.mocked(window.api.importAccountRow).mock.calls).toEqual([
      [SESSION, 1],
      [SESSION, 3],
    ])
    expect(rowOf('1').textContent).toContain('Đã nhập')
    expect(rowOf('3').textContent).toContain('Đã nhập (1 cookie không nạp được)')
    expect(within(rowOf('2')).queryByRole('button', { name: /Mở tài khoản/ })).toBeNull()
    const summary = screen.getAllByRole('table').at(-1)!
    const cells = within(summary)
      .getAllByRole('row')
      .map((r) => Array.from(r.querySelectorAll('th, td')).map((c) => c.textContent))
    expect(cells[0]).toEqual(['Loại', 'Thành công', 'Lỗi'])
    expect(cells).toContainEqual(['Facebook', '1', '2'])
    expect(cells).toContainEqual(['Muse', '1', '0'])
    expect(cells).toContainEqual(['Zalo', '0', '1'])
    expect(cells.at(-1)).toEqual(['Tổng', '2', '3'])
    expect(screen.getByText(/Nên xóa file sau khi nhập/)).toBeTruthy()
    await user.click(within(rowOf('1')).getByRole('button', { name: 'Mở tài khoản #100 ở bảng' }))
    expect(onOpenAccount).toHaveBeenCalledWith(100)
    await user.click(screen.getByRole('button', { name: 'Xem tài khoản vừa nhập' }))
    expect(onViewImported).toHaveBeenCalledWith([100, 101])
    expect(window.api.discardAccountImport).toHaveBeenCalledWith(SESSION)
  })

  it('shows a row that fails or turns out duplicate at import time', async () => {
    const { user } = await setup([
      { ok: false, reason: 'failed' },
      { ok: false, reason: 'duplicate', duplicateOfAccount: 9 },
    ])
    await check(user)
    await user.click(screen.getByRole('button', { name: 'Nhập 2 dòng hợp lệ' }))
    await screen.findByText('Đã nhập xong')
    expect(within(rowOf('1')).getAllByRole('cell').at(-1)!.textContent).toBe('Lỗi')
    expect(rowOf('3').textContent).toContain('Trùng với #9')
  })

  it('asks before closing mid-import, keeps imported rows and stops the rest', async () => {
    let release: (r: AccountImportRowResult) => void = () => {}
    const { user, onClose } = await setup()
    vi.mocked(window.api.importAccountRow).mockImplementationOnce(
      () => new Promise((done) => (release = done)),
    )
    await check(user)
    await user.click(screen.getByRole('button', { name: 'Nhập 2 dòng hợp lệ' }))
    expect(rowOf('1').textContent).toContain('Đang nhập')
    const closes = screen.getAllByRole('button', { name: 'Đóng' })
    await user.click(closes[0]!)
    expect(screen.getByRole('dialog', { name: 'Dừng nhập?' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Dừng và đóng' }))
    await act(() => {
      release({ ok: true, accountId: 100, cookiesFailed: 0 })
      return Promise.resolve()
    })
    await waitFor(() => expect(onClose).toHaveBeenCalled())
    expect(window.api.importAccountRow).toHaveBeenCalledTimes(1)
    expect(window.api.discardAccountImport).toHaveBeenCalledWith(SESSION)
  })

  it('closes right away before import and forgets the session in main', async () => {
    const { user, onClose } = await setup()
    await check(user)
    await user.click(screen.getAllByRole('button', { name: 'Đóng' })[0]!)
    expect(onClose).toHaveBeenCalled()
    expect(window.api.discardAccountImport).toHaveBeenCalledWith(SESSION)
  })

  it('reports text that cannot be read and stays on the paste step', async () => {
    const { user } = await setup()
    vi.mocked(window.api.previewAccountImportText).mockRejectedValueOnce(
      new Error(
        "Error invoking remote method 'accountImport:previewText': ValidationError: text: has no rows",
      ),
    )
    await user.click(screen.getByLabelText('Dán từ Excel hoặc nội dung file CSV'))
    await user.paste('Stt,Tên')
    await user.click(screen.getByRole('button', { name: 'Kiểm tra' }))
    expect(await screen.findByText(/Không đọc được dữ liệu: text: has no rows/)).toBeTruthy()
    expect(screen.queryByRole('table')).toBeNull()
  })
})
