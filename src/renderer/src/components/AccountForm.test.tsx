import {
  render,
  screen,
  waitFor,
  within,
  type BoundFunctions,
  type queries,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { Account, AccountType } from '../../../shared/types'
import { initI18n } from '../i18n'
import { makeProxy } from '../test-accounts'
import { createMockApi } from '../test-api'
import { AccountForm } from './AccountForm'

type Form = BoundFunctions<typeof queries>

const type = (id: number, name: string): AccountType => ({
  id,
  name,
  homeUrl: `https://${name.toLowerCase()}.com/`,
  color: null,
  icon: null,
  autoIcon: `data:image/png;base64,${name}`,
  iconBg: null,
  sortOrder: id,
  mcpEnabled: true,
  mcpPageControl: true,
  aiNotes: '',
  identityCookie: '',
  updatedAt: '',
})
const account = (patch: Partial<Account> = {}): Account => ({
  id: 12,
  typeId: 1,
  uid: 'uid-12',
  nickname: 'Cáo',
  username: null,
  notes: '',
  tags: [],
  hasPassword: false,
  hasTotp: false,
  alwaysOn: false,
  sleepAfterMinutes: null,
  closeAfterMinutes: null,
  proxyId: null,
  createdAt: null,
  sortOrder: 1,
  mcpEnabled: true,
  updatedAt: '',
  ...patch,
})
const cookies = JSON.stringify([{ name: 'c_user', value: '1', domain: '.facebook.com', path: '/' }])

async function setup(edit?: Account) {
  const i18n = await initI18n()
  const onDone = vi.fn()
  const onCancel = vi.fn()
  render(
    <I18nextProvider i18n={i18n}>
      <AccountForm
        types={[type(1, 'Facebook'), type(2, 'Muse')]}
        proxies={[
          makeProxy(1, { name: 'VN-01', status: 'ok' }),
          makeProxy(2, { name: 'JP-01', status: 'bad' }),
        ]}
        onDone={onDone}
        onCancel={onCancel}
        {...(edit ? { account: edit } : {})}
      />
    </I18nextProvider>,
  )
  const form = within(
    screen.getByRole('dialog', { name: edit ? 'Sửa tài khoản' : 'Thêm tài khoản' }),
  )
  await waitFor(() =>
    expect(form.getByLabelText<HTMLInputElement>(/^Tên gợi nhớ/).placeholder).toBe('Cáo'),
  )
  return { user: userEvent.setup(), form, onDone, onCancel }
}

const save = (form: Form) => form.getByRole('button', { name: 'Lưu' })
const group = (form: Form) =>
  form.getByRole('group', { name: 'Thông tin đăng nhập (không bắt buộc)' })

async function addCookies(user: ReturnType<typeof userEvent.setup>, form: Form) {
  await user.click(form.getByRole('button', { name: 'Nhập cookie…' }))
  const box = within(await screen.findByRole('dialog', { name: 'Cookie của tài khoản mới' }))
  await user.click(box.getByRole('button', { name: 'Nhập' }))
  const paste = within(await screen.findByRole('dialog', { name: 'Nhập cookie' }))
  await user.click(paste.getByRole('textbox'))
  await user.paste(cookies)
  await user.click(paste.getByRole('button', { name: 'Nhập cookie' }))
  await box.findByText('c_user')
  await user.click(box.getAllByRole('button', { name: 'Đóng' }).at(-1)!)
}

describe('AccountForm', () => {
  beforeEach(() => {
    window.api = createMockApi({
      createAccount: vi.fn().mockResolvedValue(account()),
      updateAccount: vi.fn().mockResolvedValue(account()),
      setAccountSecrets: vi.fn().mockResolvedValue(account()),
      importCookiesText: vi.fn().mockResolvedValue({ imported: 1, failed: 0 }),
    })
  })

  it('orders the fields: type, nickname, cookies, sign-in, advanced', async () => {
    const { form } = await setup()
    const dialog = screen.getByRole('dialog')
    const order = [
      form.getByLabelText('Loại'),
      form.getByLabelText('Tên gợi nhớ (Để trống thì hệ thống tự động điền)'),
      form.getByRole('button', { name: 'Nhập cookie…' }),
      dialog.querySelector('hr.form-divider')!,
      form.getByLabelText('Tên đăng nhập'),
      form.getByLabelText('Mật khẩu'),
      form.getByLabelText('Khóa 2FA'),
      dialog.querySelector('details')!,
    ]
    for (let i = 1; i < order.length; i++)
      expect(
        order[i - 1]!.compareDocumentPosition(order[i]!) & Node.DOCUMENT_POSITION_FOLLOWING,
      ).toBeTruthy()
    for (const el of order.slice(2, 7)) expect(group(form).contains(el)).toBe(true)
    expect(group(form).contains(order[1]!)).toBe(false)
    const row = form.getByLabelText('Mật khẩu').closest('.form-row')
    expect(row?.contains(form.getByLabelText('Tên đăng nhập'))).toBe(true)
    expect(form.getByText('Chưa có cookie')).toBeTruthy()
  })

  it('shows type icons and proxy status dots first', async () => {
    const { form, user } = await setup()
    const types = form.getByLabelText('Loại')
    expect(types.querySelector('button img')?.getAttribute('src')).toContain('Facebook')
    await user.selectOptions(types, within(types).getByRole('option', { name: 'Muse' }))
    expect(types.querySelector('button img')?.getAttribute('src')).toContain('Muse')
    await user.click(form.getByText(/^Nâng cao/))
    const proxy = form.getByRole('combobox', { name: 'Proxy' })
    expect(
      [...proxy.querySelectorAll('option')].map((o) => o.firstElementChild?.className),
    ).toEqual(['proxy-dot-gap', 'proxy-dot ok', 'proxy-dot bad'])
    await user.selectOptions(proxy, within(proxy).getByRole('option', { name: 'JP-01' }))
    await user.click(save(form))
    expect(window.api.createAccount).toHaveBeenCalledWith(
      expect.objectContaining({ typeId: 2, nickname: '' }),
    )
    expect(window.api.updateAccounts).toHaveBeenCalledWith([12], { proxyId: 2 })
  })

  it('writes the drafted cookies only when the account is saved', async () => {
    const { form, user, onDone } = await setup()
    await addCookies(user, form)
    expect(form.getByText('Đã có 1 cookie')).toBeTruthy()
    expect(window.api.importCookiesText).not.toHaveBeenCalled()
    await user.click(save(form))
    await waitFor(() => expect(onDone).toHaveBeenCalledOnce())
    const [id, text] = vi.mocked(window.api.importCookiesText).mock.calls[0]!
    expect(id).toBe(12)
    expect(JSON.parse(text)).toMatchObject([{ name: 'c_user', value: '1' }])
  })

  it('cancelling drops the cookies and creates nothing', async () => {
    const { form, user, onDone, onCancel } = await setup()
    await addCookies(user, form)
    await user.click(form.getByRole('button', { name: 'Hủy' }))
    expect(onCancel).toHaveBeenCalledOnce()
    expect(onDone).not.toHaveBeenCalled()
    expect(window.api.createAccount).not.toHaveBeenCalled()
    expect(window.api.importCookiesText).not.toHaveBeenCalled()
  })

  it('retries on the account it already created when cookies fail', async () => {
    vi.mocked(window.api.importCookiesText).mockResolvedValueOnce({ imported: 0, failed: 1 })
    const { form, user, onDone, onCancel } = await setup()
    await addCookies(user, form)
    await user.click(save(form))
    expect((await form.findByRole('alert')).textContent).toMatch(/có cookie không nhập được/)
    expect(onDone).not.toHaveBeenCalled()
    expect(form.getByLabelText<HTMLSelectElement>('Loại').disabled).toBe(true)
    await user.click(save(form))
    await waitFor(() => expect(onDone).toHaveBeenCalledOnce())
    expect(window.api.createAccount).toHaveBeenCalledOnce()
    // Tên trống thì gửi lại tên đã điền, không lấy thêm tên con vật khác.
    expect(window.api.updateAccount).toHaveBeenCalledWith(
      12,
      expect.objectContaining({ nickname: 'Cáo' }),
    )
    expect(onCancel).not.toHaveBeenCalled()
  })

  it('cancelling after the account was created reloads the list', async () => {
    vi.mocked(window.api.importCookiesText).mockRejectedValue(new Error('x'))
    const { form, user, onDone, onCancel } = await setup()
    await addCookies(user, form)
    await user.click(save(form))
    await form.findByRole('alert')
    await user.click(form.getByRole('button', { name: 'Hủy' }))
    expect(onDone).toHaveBeenCalledOnce()
    expect(onCancel).not.toHaveBeenCalled()
  })

  describe('edit', () => {
    const saved = account({ hasPassword: true, username: 'a@x.vn' })

    it('has no type or cookies and keeps the saved password untouched', async () => {
      const { form, user } = await setup(saved)
      expect(form.queryByLabelText('Loại')).toBeNull()
      expect(form.queryByRole('button', { name: 'Nhập cookie…' })).toBeNull()
      expect(document.querySelector('hr.form-divider')).toBeNull()
      expect(form.queryByText('Xóa mật khẩu đã lưu')).toBeNull()
      await user.click(save(form))
      expect(window.api.updateAccount).toHaveBeenCalled()
      expect(window.api.setAccountSecrets).not.toHaveBeenCalled()
    })

    it('shows the saved password with the eye without changing it', async () => {
      vi.mocked(window.api.revealAccountPassword).mockResolvedValue('bí mật')
      const { form, user } = await setup(saved)
      expect(window.api.revealAccountPassword).not.toHaveBeenCalled()
      await user.click(form.getByRole('button', { name: 'Hiện mật khẩu' }))
      await waitFor(() =>
        expect(form.getByLabelText<HTMLInputElement>('Mật khẩu').value).toBe('bí mật'),
      )
      expect(window.api.revealAccountPassword).toHaveBeenCalledWith(12)
      await user.click(save(form))
      expect(window.api.setAccountSecrets).not.toHaveBeenCalled()
    })

    it('clearing the field removes the saved password', async () => {
      const { form, user } = await setup(saved)
      await user.clear(form.getByLabelText('Mật khẩu'))
      await user.click(save(form))
      expect(window.api.setAccountSecrets).toHaveBeenCalledWith(12, { password: null })
    })
  })
})
