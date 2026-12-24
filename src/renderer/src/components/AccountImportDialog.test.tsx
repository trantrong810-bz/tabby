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

/** Chữ của ô, bỏ icon loại (chữ cái đầu chỉ để nhìn, trình đọc màn hình bỏ qua). */
const visibleText = (el: Element): string => {
  const copy = el.cloneNode(true) as Element
  copy.querySelectorAll('.type-icon').forEach((icon) => icon.remove())
  return copy.textContent ?? ''
}

// Task 3 của docs/plans/nhap-tai-khoan.md: hộp nhập tài khoản (dán/chọn file → danh sách → nhập).
const SESSION = '123e4567-e89b-12d3-a456-426614174000'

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

const PREVIEW: AccountImportPreview = {
  sessionId: SESSION,
  rows: [
    row(1, { nickname: 'An', username: 'an@x.com', hasPassword: true, cookieCount: 3 }),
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
      'Tên gợi nhớ',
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
    // Ô Loại luôn có icon đằng trước, cả loại chưa có trong app (chủ dự án 2026-12-22).
    for (const stt of ['1', '2', '3']) expect(rowOf(stt).querySelector('.type-icon')).toBeTruthy()
    // Mỗi nhóm trạng thái một màu (chủ dự án 2026-12-22).
    const kind = (stt: string): string =>
      rowOf(stt).querySelector('.import-status')!.className.replace('import-status ', '')
    expect([kind('1'), kind('2'), kind('4')]).toEqual([
      'import-status-valid',
      'import-status-error',
      'import-status-duplicate',
    ])
    expect(screen.getByText('2 hợp lệ · 1 lỗi · 2 trùng')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Nhập 2 dòng hợp lệ' })).toBeTruthy()
  })

  it('searches outside the table and filters by status, type, cookies and password', async () => {
    const { user } = await setup()
    await check(user)
    const bodyRows = (): string[] =>
      within(screen.getAllByRole('table')[0]!)
        .getAllByRole('row')
        .slice(1)
        .map((r) => within(r).getAllByRole('cell')[0]!.textContent ?? '')
    // Ô tìm nằm ngoài bảng; tìm cả chữ ở cột Trạng thái (1B).
    const search = screen.getByRole('searchbox', { name: 'Lọc danh sách dòng' })
    expect(search.closest('table')).toBeNull()
    await user.type(search, 'trùng')
    expect(bodyRows()).toEqual(['3', '4', '5'])
    await user.type(search, ' dòng')
    expect(bodyRows()).toEqual(['5'])
    expect(screen.getByText(/Đang hiện 1\/5 dòng/)).toBeTruthy()
    await user.clear(search)
    // Trong một nhóm là "hoặc", giữa các nhóm là "và".
    await user.click(screen.getByRole('button', { name: 'Bộ lọc danh sách dòng' }))
    await user.click(screen.getByRole('button', { name: 'Lỗi', pressed: false }))
    expect(bodyRows()).toEqual(['2'])
    await user.click(screen.getByRole('button', { name: 'Hợp lệ', pressed: false }))
    expect(bodyRows()).toEqual(['1', '2', '3'])
    await user.click(screen.getByRole('button', { name: 'Có cookie', pressed: false }))
    expect(bodyRows()).toEqual(['1', '3'])
    await user.click(screen.getByRole('button', { name: 'Có mật khẩu', pressed: false }))
    expect(bodyRows()).toEqual(['1'])
    await user.click(screen.getByRole('button', { name: 'Có ghi chú', pressed: false }))
    expect(bodyRows()).toEqual([])
    await user.click(screen.getByRole('button', { name: 'Có ghi chú', pressed: true }))
    expect(bodyRows()).toEqual(['1'])
    // Chip Trạng thái cùng màu với nhãn trạng thái (chủ dự án 2026-12-22).
    expect(screen.getByRole('button', { name: 'Lỗi', pressed: true }).className).toContain(
      'import-status-error',
    )
    expect(screen.getByRole('button', { name: 'Hợp lệ', pressed: true }).className).toContain(
      'import-status-valid',
    )
    // Lọc chỉ để xem (4A): nút nhập vẫn tính cả file.
    expect(screen.getByRole('button', { name: 'Nhập 2 dòng hợp lệ' })).toBeTruthy()
    // Chip đang lọc hiện dưới ô tìm, có "Xóa bộ lọc".
    const chips = screen.getByRole('list', { name: 'Bộ lọc đang dùng' })
    expect(within(chips).getAllByRole('listitem')).toHaveLength(4)
    expect(within(chips).getByText('Lỗi').closest('li')!.className).toContain('import-status-error')
    await user.click(screen.getAllByRole('button', { name: 'Xóa bộ lọc' }).at(-1)!)
    expect(bodyRows()).toEqual(['1', '2', '3', '4', '5'])
  })

  it('filters by account type, with the type icon on the chip', async () => {
    const { user } = await setup()
    await check(user)
    await user.click(screen.getByRole('button', { name: 'Bộ lọc danh sách dòng' }))
    const muse = screen.getByRole('button', { name: /Muse/, pressed: false })
    expect(muse.querySelector('.type-icon')).toBeTruthy()
    await user.click(muse)
    expect(
      within(screen.getAllByRole('table')[0]!)
        .getAllByRole('row')
        .slice(1)
        .map((r) => within(r).getAllByRole('cell')[0]!.textContent),
    ).toEqual(['3'])
    await user.keyboard('{Escape}')
    // Esc đóng bảng lọc, hộp nhập vẫn mở.
    expect(screen.queryByRole('group', { name: 'Bộ lọc danh sách dòng' })).toBeNull()
    expect(screen.getByRole('dialog', { name: 'Nhập tài khoản' })).toBeTruthy()
  })

  it('opens the cookies of a row from the cookie count', async () => {
    const { user } = await setup()
    await check(user)
    await user.click(screen.getByRole('button', { name: 'Mở cookie dòng 1' }))
    expect(window.api.getAccountImportCookies).toHaveBeenCalledWith(SESSION, 1)
    expect(await screen.findByRole('dialog', { name: 'Cookie dòng 1' })).toBeTruthy()
  })

  it('shows the new state of every row after a cookie of one row was deleted', async () => {
    const { user } = await setup()
    await check(user)
    const cookie = {
      id: 4,
      name: 'c_user',
      value: '1',
      domain: '.facebook.com',
      hostOnly: false,
      path: '/',
      secure: true,
      httpOnly: false,
      sameSite: 'lax' as const,
      session: true,
    }
    vi.mocked(window.api.getAccountImportCookies).mockResolvedValue([cookie])
    vi.mocked(window.api.removeAccountImportCookies).mockResolvedValue({
      cookies: [],
      rows: [row(1, { status: 'error', error: 'missingLogin' })],
    })
    await user.click(screen.getByRole('button', { name: 'Mở cookie dòng 1' }))
    const dialog = await screen.findByRole('dialog', { name: 'Cookie dòng 1' })
    await user.click(await within(dialog).findByText('c_user'))
    await user.keyboard('{Delete}')
    expect(window.api.removeAccountImportCookies).toHaveBeenCalledWith(SESSION, 1, [4])
    expect(await within(dialog).findByText(/Trạng thái của dòng: Lỗi/)).toBeTruthy()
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
    expect(rowOf('1').querySelector('.import-status-imported')).toBeTruthy()
    expect(rowOf('3').querySelector('.import-status-partial')).toBeTruthy()
    expect(within(rowOf('2')).queryByRole('button', { name: /Mở tài khoản/ })).toBeNull()
    const summary = screen.getAllByRole('table').at(-1)!
    const cells = within(summary)
      .getAllByRole('row')
      .map((r) => Array.from(r.querySelectorAll('th, td')).map(visibleText))
    expect(cells[0]).toEqual(['Loại', 'Thành công', 'Lỗi'])
    expect(cells).toContainEqual(['Facebook', '1', '2'])
    expect(cells).toContainEqual(['Muse', '1', '0'])
    expect(cells).toContainEqual(['Zalo', '0', '1'])
    expect(cells.at(-1)).toEqual(['Tổng', '2', '3'])
    expect(
      within(summary)
        .getAllByRole('row')
        .slice(1, -1)
        .every((r) => r.querySelector('.type-icon')),
    ).toBe(true)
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
