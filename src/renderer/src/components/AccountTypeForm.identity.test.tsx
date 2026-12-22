import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccountType } from '../../../shared/types'
import { initI18n } from '../i18n'
import { createMockApi } from '../test-api'
import { AccountTypeForm } from './AccountTypeForm'

// Task 1 của docs/plans/nhap-tai-khoan.md: ô "Cookie nhận dạng" trong mục gập "Nâng cao".
const facebook: AccountType = {
  id: 3,
  name: 'Facebook',
  homeUrl: 'https://www.facebook.com/',
  color: null,
  icon: null,
  autoIcon: null,
  iconBg: null,
  sortOrder: 3,
  mcpEnabled: false,
  mcpPageControl: false,
  aiNotes: '',
  identityCookie: 'c_user',
  updatedAt: '2026-12-22T00:00:00.000Z',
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

const section = (): HTMLDetailsElement =>
  screen.getByText('Nâng cao: cookie nhận dạng').closest('details')!

describe('AccountTypeForm: identity cookie', () => {
  beforeEach(() => {
    window.api = createMockApi({
      createAccountType: vi.fn().mockResolvedValue(facebook),
      updateAccountType: vi.fn().mockResolvedValue(facebook),
    })
  })

  it('keeps the identity cookie in a collapsed "Nâng cao" section that opens on click', async () => {
    const user = userEvent.setup()
    await renderForm(facebook)
    expect(section().open).toBe(false)
    await user.click(screen.getByText('Nâng cao: cookie nhận dạng'))
    expect(section().open).toBe(true)
    const box = screen.getByLabelText<HTMLInputElement>('Cookie nhận dạng')
    expect(box.value).toBe('c_user')
    expect(screen.getByText(/ví dụ c_user của Facebook/)).toBeTruthy()
  })

  it('saves a changed identity cookie with the type', async () => {
    const user = userEvent.setup()
    const props = await renderForm(facebook)
    await user.click(screen.getByText('Nâng cao: cookie nhận dạng'))
    const box = screen.getByLabelText('Cookie nhận dạng')
    await user.clear(box)
    await user.type(box, 'uid')
    await user.click(screen.getByRole('button', { name: 'Lưu' }))
    expect(window.api.updateAccountType).toHaveBeenCalledWith(3, {
      name: 'Facebook',
      homeUrl: 'https://www.facebook.com/',
      identityCookie: 'uid',
    })
    expect(props.onDone).toHaveBeenCalled()
  })

  it('creates a type with an empty identity cookie when left alone', async () => {
    const user = userEvent.setup()
    await renderForm()
    await user.type(screen.getByLabelText('Tên loại'), 'Muse')
    const home = screen.getByLabelText('Trang chủ')
    await user.clear(home)
    await user.type(home, 'https://muse.ai/')
    await user.click(screen.getByRole('button', { name: 'Lưu' }))
    expect(window.api.createAccountType).toHaveBeenCalledWith({
      name: 'Muse',
      homeUrl: 'https://muse.ai/',
      identityCookie: '',
    })
  })

  it('shows a field error for a bad cookie name, opens the section and does not save', async () => {
    const user = userEvent.setup()
    await renderForm(facebook)
    await user.click(screen.getByText('Nâng cao: cookie nhận dạng'))
    const box = screen.getByLabelText('Cookie nhận dạng')
    await user.clear(box)
    await user.type(box, 'c user')
    await user.click(screen.getByText('Nâng cao: cookie nhận dạng'))
    expect(section().open).toBe(false)
    await user.click(screen.getByRole('button', { name: 'Lưu' }))
    expect(section().open).toBe(true)
    expect(screen.getByText(/Cookie nhận dạng chỉ gồm chữ/)).toBeTruthy()
    expect(window.api.updateAccountType).not.toHaveBeenCalled()
  })
})
