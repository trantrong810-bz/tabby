import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { AccountType } from '../../../shared/types'
import { initI18n } from '../i18n'
import { SaveTypeDialog } from './SaveTypeDialog'

const type = (id: number, name: string): AccountType => ({
  id,
  name,
  homeUrl: 'https://example.com/',
  color: null,
  icon: null,
  autoIcon: null,
  iconBg: null,
  sortOrder: id,
  mcpEnabled: false,
  mcpPageControl: false,
  aiNotes: '',
  identityCookie: '',
  updatedAt: '',
})

async function setup(onSave = vi.fn().mockResolvedValue(undefined), matches: AccountType[] = []) {
  const i18n = await initI18n()
  const onCancel = vi.fn()
  render(
    <I18nextProvider i18n={i18n}>
      <SaveTypeDialog
        types={[type(1, 'Facebook'), type(2, 'Muse')]}
        matches={matches}
        url="https://www.mail.test:8443/inbox?token=1"
        onSave={onSave}
        onCancel={onCancel}
      />
    </I18nextProvider>,
  )
  return { onSave, onCancel, user: userEvent.setup() }
}
const select = () => screen.getByLabelText('Loại tài khoản')
const nameBox = () => screen.queryByLabelText<HTMLInputElement>('Tên loại mới')
const save = () => screen.getByRole('button', { name: 'Lưu tài khoản' })

describe('SaveTypeDialog', () => {
  it('offers a new type named after the site first, then the existing types', async () => {
    const { user, onSave } = await setup()
    expect(
      screen.getByRole('dialog', { name: 'Lưu thành tài khoản của loại nào?' }).textContent,
    ).toContain('Chưa có loại tài khoản nào cho mail.test.')
    expect(
      [...select().querySelectorAll('option')].map((o) => o.lastElementChild?.textContent),
    ).toEqual(['Tạo loại mới', 'Facebook', 'Muse'])
    expect(nameBox()?.value).toBe('mail.test')
    await user.click(save())
    // Trang chủ của loại mới là gốc trang web, không mang theo đường dẫn hay tham số.
    expect(onSave).toHaveBeenCalledExactlyOnceWith({
      name: 'mail.test',
      homeUrl: 'https://www.mail.test:8443/',
    })
  })

  it('saves to an existing type without asking for a name', async () => {
    const { user, onSave } = await setup()
    await user.selectOptions(select(), screen.getByRole('option', { name: 'Muse' }))
    expect(nameBox()).toBeNull()
    await user.click(save())
    expect(onSave).toHaveBeenCalledExactlyOnceWith({ typeId: 2 })
  })

  it('offers only the types that share the site, the preferred one first', async () => {
    const { user, onSave } = await setup(undefined, [type(4, 'Muse phim'), type(3, 'Muse')])
    const dialog = screen.getByRole('dialog', { name: 'Lưu thành tài khoản của loại nào?' })
    expect(dialog.textContent).toContain('Có 2 loại dùng trang mail.test.')
    expect(dialog.textContent).not.toContain('Chưa có loại')
    expect(
      [...select().querySelectorAll('option')].map((o) => o.lastElementChild?.textContent),
    ).toEqual(['Muse phim', 'Muse'])
    // Icon loại đứng trước tên, cả trong danh sách.
    expect(select().querySelectorAll('option .type-icon')).toHaveLength(2)
    expect(nameBox()).toBeNull()
    await user.click(save())
    expect(onSave).toHaveBeenLastCalledWith({ typeId: 4 })
    await user.selectOptions(select(), screen.getByRole('option', { name: 'Muse' }))
    await user.click(save())
    expect(onSave).toHaveBeenLastCalledWith({ typeId: 3 })
  })

  it('needs a name for a new type', async () => {
    const { user, onSave } = await setup()
    await user.clear(nameBox()!)
    await user.type(nameBox()!, '   ')
    await user.click(save())
    expect(onSave).not.toHaveBeenCalled()
    expect(nameBox()?.getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByRole('alert').textContent).toContain('Nhập tên loại mới.')
    await user.type(nameBox()!, ' Thư ')
    expect(screen.queryByRole('alert')).toBeNull()
    await user.keyboard('{Enter}')
    expect(onSave).toHaveBeenCalledExactlyOnceWith({
      name: 'Thư',
      homeUrl: 'https://www.mail.test:8443/',
    })
  })

  it('stays open and says so when saving fails', async () => {
    const { user, onSave } = await setup(vi.fn().mockRejectedValue(new Error('x')))
    await user.click(save())
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Chưa lưu được tài khoản. Thử lại.',
    )
    expect(save().hasAttribute('disabled')).toBe(false)
    await user.click(save())
    expect(onSave).toHaveBeenCalledTimes(2)
  })

  it('cancels', async () => {
    const { user, onCancel, onSave } = await setup()
    await user.click(screen.getByRole('button', { name: 'Hủy' }))
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onSave).not.toHaveBeenCalled()
  })
})
