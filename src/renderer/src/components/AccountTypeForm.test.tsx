import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccountType } from '../../../shared/types'
import { initI18n } from '../i18n'
import { createMockApi } from '../test-api'
import { AccountTypeForm } from './AccountTypeForm'

const shop: AccountType = {
  id: 3,
  name: 'Shop',
  homeUrl: 'https://shop.example/',
  color: '#1877f2',
  icon: null,
  autoIcon: null,
  iconBg: null,
  sortOrder: 3,
  mcpEnabled: false,
  mcpPageControl: false,
  aiNotes: '',
  identityCookie: '',
  updatedAt: '2026-12-19T00:00:00.000Z',
}

async function renderForm(type?: AccountType) {
  const i18n = await initI18n()
  const props = { onDone: vi.fn(), onCancel: vi.fn(), onIconChanged: vi.fn() }
  render(
    <I18nextProvider i18n={i18n}>
      <AccountTypeForm type={type} {...props} />
    </I18nextProvider>,
  )
  return props
}

describe('AccountTypeForm', () => {
  beforeEach(() => {
    window.api = createMockApi({
      createAccountType: vi.fn().mockResolvedValue(shop),
      updateAccountType: vi.fn().mockResolvedValue(shop),
      setAccountTypeIcon: vi.fn((id: number, icon: string | null) =>
        Promise.resolve({ ...shop, id, icon }),
      ),
      setAccountTypeIconBg: vi.fn((id: number, iconBg: string | null) =>
        Promise.resolve({ ...shop, id, icon: 'lucide:mail', iconBg }),
      ),
      pickAccountTypeIcon: vi
        .fn()
        .mockResolvedValue({ ...shop, icon: 'data:image/png;base64,AA==' }),
    })
  })

  it('adds a type with name and home page only: no colour, and says the icon comes later', async () => {
    const user = userEvent.setup()
    const props = await renderForm()
    expect(screen.queryByLabelText('Dùng màu')).toBeNull()
    expect(screen.queryByRole('group', { name: 'Icon' })).toBeNull()
    expect(screen.getByText(/chọn icon riêng sau khi tạo/)).toBeTruthy()
    await user.type(screen.getByLabelText('Tên loại'), 'Muse')
    const url = screen.getByLabelText('Trang chủ')
    await user.clear(url)
    await user.type(url, 'https://muse.ai')
    await user.click(screen.getByRole('button', { name: 'Lưu' }))
    expect(window.api.createAccountType).toHaveBeenCalledWith({
      name: 'Muse',
      homeUrl: 'https://muse.ai',
      identityCookie: '',
    })
    expect(props.onDone).toHaveBeenCalledOnce()
  })

  it('edits name and home page without touching the old colour', async () => {
    const user = userEvent.setup()
    await renderForm(shop)
    const name = screen.getByLabelText('Tên loại')
    await user.clear(name)
    await user.type(name, 'Shop 2')
    await user.click(screen.getByRole('button', { name: 'Lưu' }))
    expect(window.api.updateAccountType).toHaveBeenCalledWith(3, {
      name: 'Shop 2',
      homeUrl: 'https://shop.example/',
      identityCookie: '',
    })
  })

  it('saves a picked Lucide icon right away and tells the app', async () => {
    const user = userEvent.setup()
    const props = await renderForm(shop)
    await user.type(screen.getByRole('searchbox', { name: 'Tìm icon' }), 'mail')
    await user.click(await screen.findByRole('button', { name: 'mail' }))
    expect(window.api.setAccountTypeIcon).toHaveBeenCalledWith(3, 'lucide:mail')
    expect(props.onIconChanged).toHaveBeenCalledOnce()
    expect((await screen.findByRole('button', { name: 'mail' })).getAttribute('aria-pressed')).toBe(
      'true',
    )
  })

  it('saves an icon background color right away, and back to default', async () => {
    const user = userEvent.setup()
    const props = await renderForm({ ...shop, icon: 'lucide:mail' })
    expect(screen.getByText('Màu icon')).toBeTruthy()
    expect(
      screen.getByRole('button', { name: 'Mặc định (không nền)' }).getAttribute('aria-pressed'),
    ).toBe('true')
    await user.click(screen.getByRole('button', { name: 'Tím' }))
    expect(window.api.setAccountTypeIconBg).toHaveBeenCalledWith(3, '#5c2e91')
    expect(props.onIconChanged).toHaveBeenCalledOnce()
    expect(screen.getByRole('button', { name: 'Tím' }).getAttribute('aria-pressed')).toBe('true')
    await user.click(screen.getByRole('button', { name: 'Mặc định (không nền)' }))
    expect(window.api.setAccountTypeIconBg).toHaveBeenLastCalledWith(3, null)
  })

  it('uploads an image, and resets to the automatic icon', async () => {
    const user = userEvent.setup()
    const props = await renderForm({ ...shop, icon: 'lucide:mail' })
    await user.click(screen.getByRole('button', { name: 'Tải ảnh lên…' }))
    expect(window.api.pickAccountTypeIcon).toHaveBeenCalledWith(3)
    await user.click(screen.getByRole('button', { name: 'Dùng icon tự động' }))
    expect(window.api.setAccountTypeIcon).toHaveBeenLastCalledWith(3, null)
    expect(props.onIconChanged).toHaveBeenCalledTimes(2)
  })

  it('does nothing when the upload is cancelled', async () => {
    const user = userEvent.setup()
    vi.mocked(window.api.pickAccountTypeIcon).mockResolvedValue(null)
    const props = await renderForm(shop)
    await user.click(screen.getByRole('button', { name: 'Tải ảnh lên…' }))
    expect(props.onIconChanged).not.toHaveBeenCalled()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('explains a file that cannot be used', async () => {
    const user = userEvent.setup()
    vi.mocked(window.api.pickAccountTypeIcon).mockRejectedValue(new Error('not an image'))
    await renderForm(shop)
    await user.click(screen.getByRole('button', { name: 'Tải ảnh lên…' }))
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Không dùng được file này: chọn ảnh PNG, JPG hoặc ICO, tối đa 512 KB.',
    )
  })
})
