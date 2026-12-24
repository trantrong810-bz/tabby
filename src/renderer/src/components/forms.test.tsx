import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { createMockApi } from '../test-api'
import { makeTab } from '../test-accounts'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App'
import { initI18n } from '../i18n'
import type { Account, AccountType } from '../../../shared/types'
import { makeProxy } from '../test-accounts'

const fb: AccountType = {
  id: 1,
  name: 'Facebook',
  homeUrl: 'https://www.facebook.com/',
  color: '#1877f2',
  icon: null,
  autoIcon: null,
  iconBg: null,
  sortOrder: 1,
  mcpEnabled: false,
  mcpPageControl: false,
  aiNotes: '',
  identityCookie: '',
  updatedAt: '2026-12-18T00:00:00.000Z',
}

const acc = (id: number, label: string): Account => ({
  id,
  typeId: 1,
  uid: `uid-${id}`,
  nickname: label,
  username: null,
  notes: '',
  tags: [],
  hasPassword: false,
  hasTotp: false,
  alwaysOn: false,
  sleepAfterMinutes: null,
  closeAfterMinutes: null,
  proxyId: null,
  sortOrder: id,
  mcpEnabled: false,
  updatedAt: '2026-12-18T00:00:00.000Z',
})

async function renderApp(): Promise<void> {
  const i18n = await initI18n()
  render(
    <I18nextProvider i18n={i18n}>
      <App />
    </I18nextProvider>,
  )
  await screen.findByRole('button', { name: 'Mở trình duyệt mới' })
}

/** Loại tài khoản quản lý trong hộp mở từ màn Quản lý tài khoản. */
async function openTypes(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Quản lý tài khoản' }))
  await user.click(await screen.findByRole('button', { name: 'Loại tài khoản' }))
  return screen.getByRole('dialog', { name: 'Loại tài khoản' })
}

/** Sửa tài khoản: chuột phải ở bảng Quản lý tài khoản. */
async function openEditForm(user: ReturnType<typeof userEvent.setup>, id: number) {
  await user.click(screen.getByRole('button', { name: 'Quản lý tài khoản' }))
  await user.pointer({ keys: '[MouseRight]', target: await screen.findByText(`#${id}`) })
  await user.click(screen.getByRole('menuitem', { name: 'Sửa' }))
}

/** Thêm tài khoản bằng tay chỉ còn ở màn Quản lý tài khoản. */
async function openAddForm(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Quản lý tài khoản' }))
  await user.click(await screen.findByRole('button', { name: 'Thêm tài khoản' }))
}

describe('account forms', () => {
  beforeEach(() => {
    window.api = createMockApi({
      listTabs: vi.fn().mockResolvedValue({ tabs: [makeTab(10)], activeId: null }),
      listAccountTypes: vi.fn().mockResolvedValue([fb]),
      listAccounts: vi.fn().mockResolvedValue([acc(10, 'Tài khoản 1'), acc(11, 'Tài khoản 2')]),
      searchAccounts: vi.fn().mockResolvedValue([]),
      createAccountType: vi.fn().mockResolvedValue(fb),
      updateAccountType: vi.fn().mockResolvedValue(fb),
      removeAccountType: vi.fn().mockResolvedValue(undefined),
      createAccount: vi.fn().mockResolvedValue(acc(12, 'x')),
      updateAccount: vi.fn().mockResolvedValue(acc(10, 'x')),
      removeAccount: vi.fn().mockResolvedValue(undefined),
    })
  })

  it('Escape in the add form leaves the accounts screen open', async () => {
    const user = userEvent.setup()
    await renderApp()
    await openAddForm(user)
    await screen.findByRole('dialog', { name: 'Thêm tài khoản' })
    await user.keyboard('{Escape}')
    expect(document.querySelector('.accounts-screen')).toBeTruthy()
  })

  it('adds an account type with the entered data', async () => {
    const user = userEvent.setup()
    await renderApp()
    const list = await openTypes(user)
    await user.click(within(list).getByRole('button', { name: 'Thêm loại tài khoản' }))
    const dialog = screen.getByRole('dialog', { name: 'Thêm loại tài khoản' })
    await user.type(within(dialog).getByLabelText('Tên loại'), 'Muse')
    const url = within(dialog).getByLabelText('Trang chủ')
    await user.clear(url)
    await user.type(url, 'https://muse.ai')
    await user.click(within(dialog).getByRole('button', { name: 'Lưu' }))
    expect(window.api.createAccountType).toHaveBeenCalledWith({
      name: 'Muse',
      homeUrl: 'https://muse.ai',
      identityCookie: '',
    })
    // Lưu xong thì về lại hộp Loại tài khoản.
    expect(screen.getAllByRole('dialog')).toEqual([list])
  })

  it('edits an account', async () => {
    const user = userEvent.setup()
    await renderApp()
    await openEditForm(user, 10)
    const dialog = screen.getByRole('dialog', { name: 'Sửa tài khoản' })
    expect(within(dialog).queryByLabelText('Loại')).toBeNull()
    const label = within(dialog).getByLabelText('Tên gợi nhớ (không bắt buộc)')
    await user.clear(label)
    await user.type(label, 'Tài khoản chính')
    await user.type(within(dialog).getByLabelText('Tên đăng nhập (không bắt buộc)'), 'me@x.vn')
    await user.click(within(dialog).getByRole('button', { name: 'Lưu' }))
    expect(window.api.updateAccount).toHaveBeenCalledWith(10, {
      nickname: 'Tài khoản chính',
      username: 'me@x.vn',
      notes: '',
      tags: [],
    })
    // Không nhập gì vào ô mật khẩu / 2FA thì không đụng tới bí mật đã lưu.
    expect(window.api.setAccountSecrets).not.toHaveBeenCalled()
  })

  it('adds an account without a nickname', async () => {
    const user = userEvent.setup()
    await renderApp()
    await openAddForm(user)
    const d = within(screen.getByRole('dialog', { name: 'Thêm tài khoản' }))
    expect(d.getByLabelText('Tên gợi nhớ (không bắt buộc)').hasAttribute('required')).toBe(false)
    await user.type(d.getByLabelText('Tên đăng nhập (không bắt buộc)'), 'a@x.vn')
    await user.click(d.getByRole('button', { name: 'Lưu' }))
    expect(window.api.createAccount).toHaveBeenCalledWith({
      typeId: 1,
      nickname: '',
      username: 'a@x.vn',
      notes: '',
      tags: [],
    })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('adds an account with notes, tags, password and 2FA key', async () => {
    const user = userEvent.setup()
    await renderApp()
    await openAddForm(user)
    const dialog = screen.getByRole('dialog', { name: 'Thêm tài khoản' })
    const d = within(dialog)
    await user.type(d.getByLabelText('Tên gợi nhớ (không bắt buộc)'), 'FB mới')
    await user.type(d.getByLabelText('Ghi chú'), 'mua tháng 12')
    await user.type(d.getByLabelText('Nhãn (cách nhau bằng dấu phẩy)'), 'vip, shop ,, ')
    const pw = d.getByLabelText('Mật khẩu (không bắt buộc)')
    expect(pw.getAttribute('type')).toBe('password')
    await user.type(pw, 'p@ss')
    await user.type(d.getByLabelText('Khóa 2FA (không bắt buộc)'), 'jbsw y3dp ehpk 3pxp')
    await user.click(d.getByRole('button', { name: 'Lưu' }))
    expect(window.api.createAccount).toHaveBeenCalledWith({
      typeId: 1,
      nickname: 'FB mới',
      username: '',
      notes: 'mua tháng 12',
      tags: ['vip', 'shop'],
    })
    expect(window.api.setAccountSecrets).toHaveBeenCalledWith(12, {
      password: 'p@ss',
      totpSecret: 'jbsw y3dp ehpk 3pxp',
    })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('checks the 2FA key before saving anything', async () => {
    const user = userEvent.setup()
    await renderApp()
    await openAddForm(user)
    const d = within(screen.getByRole('dialog', { name: 'Thêm tài khoản' }))
    await user.type(d.getByLabelText('Tên gợi nhớ (không bắt buộc)'), 'FB mới')
    await user.type(d.getByLabelText('Khóa 2FA (không bắt buộc)'), '123')
    await user.click(d.getByRole('button', { name: 'Lưu' }))
    expect((await d.findByRole('alert')).textContent).toMatch(/^Khóa 2FA phải là chuỗi base32/)
    expect(window.api.createAccount).not.toHaveBeenCalled()
  })

  it('keeps saved secrets unless the user types a new one or ticks remove', async () => {
    window.api = createMockApi({
      ...window.api,
      listAccounts: vi
        .fn()
        .mockResolvedValue([{ ...acc(10, 'Tài khoản 1'), hasPassword: true, hasTotp: true }]),
      setAccountSecrets: vi.fn().mockResolvedValue(acc(10, 'Tài khoản 1')),
    })
    const user = userEvent.setup()
    await renderApp()
    await openEditForm(user, 10)
    const d = within(screen.getByRole('dialog', { name: 'Sửa tài khoản' }))
    expect(d.getByText('Đã lưu mật khẩu. Để trống để giữ nguyên.')).toBeTruthy()
    expect(d.getByText('Đã lưu khóa 2FA. Để trống để giữ nguyên.')).toBeTruthy()
    await user.click(d.getByLabelText('Xóa mật khẩu đã lưu'))
    await user.click(d.getByRole('button', { name: 'Lưu' }))
    expect(window.api.setAccountSecrets).toHaveBeenCalledWith(10, { password: null })
  })

  it('moves a type to the Trash at once and offers to undo', async () => {
    const user = userEvent.setup()
    await renderApp()
    const list = await openTypes(user)
    await user.click(within(list).getByRole('button', { name: 'Thao tác với Facebook' }))
    await user.click(within(list).getByRole('menuitem', { name: 'Xóa' }))
    expect(window.api.removeAccountType).toHaveBeenCalledWith(1)
    expect(await within(list).findByText('Đã xóa loại “Facebook”.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Hoàn tác' }))
    await waitFor(() => expect(window.api.restoreAccountType).toHaveBeenCalledWith(1))
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Hoàn tác' })).toBeNull())
  })

  it('shows a URL error under the home page field', async () => {
    vi.mocked(window.api.createAccountType).mockRejectedValue(
      new Error(
        "Error invoking remote method 'accountTypes:create': ValidationError: homeUrl: must be a valid URL",
      ),
    )
    const user = userEvent.setup()
    await renderApp()
    const list = await openTypes(user)
    await user.click(within(list).getByRole('button', { name: 'Thêm loại tài khoản' }))
    const dialog = screen.getByRole('dialog', { name: 'Thêm loại tài khoản' })
    await user.type(within(dialog).getByLabelText('Tên loại'), 'Bad')
    await user.click(within(dialog).getByRole('button', { name: 'Lưu' }))
    expect(await within(dialog).findByRole('alert')).toHaveProperty(
      'textContent',
      'Trang chủ phải là địa chỉ http:// hoặc https:// hợp lệ.',
    )
    expect(screen.getByRole('dialog', { name: 'Thêm loại tài khoản' })).toBeTruthy()
  })

  it('pins an account and sets its own sleep and close minutes', async () => {
    const user = userEvent.setup()
    await renderApp()
    await openEditForm(user, 10)
    const d = within(screen.getByRole('dialog', { name: 'Sửa tài khoản' }))
    expect(
      await d.findByText('Để trống để theo Cài đặt chung: ngủ sau 20 phút, đóng sau 60 phút.'),
    ).toBeTruthy()
    await user.click(d.getByLabelText(/Luôn chạy để nhận tin nhắn/))
    await user.type(d.getByLabelText('Ngủ sau (phút không dùng)'), '30')
    await user.type(d.getByLabelText('Đóng sau (phút không dùng)'), '30')
    await user.click(d.getByRole('button', { name: 'Lưu' }))
    expect(d.getByRole('alert').textContent).toMatch(/lớn hơn số phút ngủ/)
    expect(window.api.updateAccount).not.toHaveBeenCalled()
    const close = d.getByLabelText('Đóng sau (phút không dùng)')
    await user.clear(close)
    await user.type(close, '120')
    await user.click(d.getByRole('button', { name: 'Lưu' }))
    expect(window.api.setAccountLifecycle).toHaveBeenCalledWith(10, {
      alwaysOn: true,
      sleepAfterMinutes: 30,
      closeAfterMinutes: 120,
    })
  })

  it('does not touch tab settings when they are unchanged', async () => {
    const user = userEvent.setup()
    await renderApp()
    await openAddForm(user)
    const d = within(screen.getByRole('dialog', { name: 'Thêm tài khoản' }))
    await user.click(d.getByRole('button', { name: 'Lưu' }))
    expect(window.api.createAccount).toHaveBeenCalled()
    expect(window.api.setAccountLifecycle).not.toHaveBeenCalled()
  })

  it('picks a proxy for an account and saves it only when changed', async () => {
    vi.mocked(window.api.listProxies).mockResolvedValue([makeProxy(3, { name: 'VN-01' })])
    vi.mocked(window.api.updateAccounts).mockResolvedValue(1)
    const user = userEvent.setup()
    await renderApp()
    await openEditForm(user, 10)
    const dialog = screen.getByRole('dialog', { name: 'Sửa tài khoản' })
    const proxy = within(dialog).getByRole('combobox', { name: 'Proxy' })
    await within(dialog).findByRole('option', { name: 'VN-01' })
    await user.selectOptions(proxy, 'VN-01')
    await user.click(within(dialog).getByRole('button', { name: 'Lưu' }))
    expect(window.api.updateAccounts).toHaveBeenCalledWith([10], { proxyId: 3 })
  })
})
