import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { AccountType } from '../../../shared/types'
import { initI18n } from '../i18n'
import { makeProxy } from '../test-accounts'
import { BulkEditDialog } from './BulkEditDialog'

const type = (id: number, name: string): AccountType => ({
  id,
  name,
  homeUrl: 'https://x.test/',
  color: null,
  icon: null,
  autoIcon: null,
  iconBg: null,
  sortOrder: id,
  mcpEnabled: false,
  mcpPageControl: false,
  aiNotes: '',
  identityCookie: '',
  updatedAt: '2026-12-20T00:00:00.000Z',
})

async function setup(onSubmit = vi.fn(() => Promise.resolve(3))) {
  const i18n = await initI18n()
  const onClose = vi.fn()
  render(
    <I18nextProvider i18n={i18n}>
      <BulkEditDialog
        count={3}
        types={[type(1, 'Facebook'), type(2, 'Muse')]}
        proxies={[makeProxy(4, { name: 'VN-01' })]}
        currentTypeId={1}
        onSubmit={onSubmit}
        onClose={onClose}
      />
    </I18nextProvider>,
  )
  return { onSubmit, onClose, user: userEvent.setup() }
}

const group = (name: string) => screen.getByRole('group', { name })
const save = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Lưu' })

describe('BulkEditDialog', () => {
  it('cannot save until a section is turned on', async () => {
    await setup()
    expect(save().disabled).toBe(true)
  })

  it('adds tags', async () => {
    const { user, onSubmit } = await setup()
    await user.click(within(group('Nhãn')).getByRole('checkbox', { name: 'Nhãn' }))
    await user.type(screen.getByLabelText('Thêm nhãn'), 'vip, mới')
    await user.click(save())
    expect(onSubmit).toHaveBeenCalledWith({ addTags: ['vip', 'mới'] })
    expect(await screen.findByText('Đã sửa 3 tài khoản.')).toBeTruthy()
  })

  it('checks that close minutes are greater than sleep minutes', async () => {
    const { user, onSubmit } = await setup()
    await user.click(
      within(group('Ngủ và đóng tab')).getByRole('checkbox', { name: 'Ngủ và đóng tab' }),
    )
    await user.click(screen.getByRole('radio', { name: 'Riêng' }))
    await user.clear(screen.getByLabelText('Ngủ sau (phút)'))
    await user.type(screen.getByLabelText('Ngủ sau (phút)'), '30')
    await user.clear(screen.getByLabelText('Đóng sau (phút)'))
    await user.type(screen.getByLabelText('Đóng sau (phút)'), '30')
    expect(screen.getByRole('alert').textContent).toBe('Số phút đóng phải lớn hơn số phút ngủ.')
    expect(save().disabled).toBe(true)
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('sends idle null for general settings', async () => {
    const { user, onSubmit } = await setup()
    await user.click(
      within(group('Ngủ và đóng tab')).getByRole('checkbox', { name: 'Ngủ và đóng tab' }),
    )
    await user.click(save())
    expect(onSubmit).toHaveBeenCalledWith({ idle: null })
  })

  it('offers only other types to move to', async () => {
    const { user, onSubmit } = await setup()
    await user.click(
      within(group('Chuyển sang loại')).getByRole('checkbox', { name: 'Chuyển sang loại' }),
    )
    const select = screen.getByRole('combobox', { name: 'Chuyển sang loại' })
    expect(
      within(select)
        .getAllByRole('option')
        .map((o) => o.lastElementChild?.textContent),
    ).toEqual(['Muse'])
    await user.click(save())
    expect(onSubmit).toHaveBeenCalledWith({ typeId: 2 })
  })

  it('keeps the dialog open and shows an error when saving fails', async () => {
    const { user } = await setup(vi.fn(() => Promise.reject(new Error('x'))))
    await user.click(within(group('Luôn chạy')).getByRole('checkbox', { name: 'Luôn chạy' }))
    await user.click(save())
    expect((await screen.findByRole('alert')).textContent).toBe('Không lưu được. Thử lại.')
    expect(save()).toBeTruthy()
  })

  it('sets or clears the proxy of every selected account', async () => {
    const { user, onSubmit } = await setup()
    await user.click(within(group('Proxy')).getByRole('checkbox'))
    const select = within(group('Proxy')).getByRole('combobox', { name: 'Proxy' })
    await user.selectOptions(select, within(select).getByRole('option', { name: 'VN-01' }))
    await user.click(save())
    expect(onSubmit).toHaveBeenCalledWith({ proxyId: 4 })
  })
})
