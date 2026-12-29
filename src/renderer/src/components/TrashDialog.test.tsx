import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { Trash } from '../../../shared/types'
import { initI18n } from '../i18n'
import { createMockApi } from '../test-api'
import { TrashDialog } from './TrashDialog'

const base = {
  homeUrl: 'https://x.vn/',
  color: null,
  icon: null,
  autoIcon: null,
  iconBg: null,
  sortOrder: 1,
  mcpEnabled: false,
  mcpPageControl: false,
  aiNotes: '',
  identityCookie: '',
  updatedAt: '',
}
const acc = (id: number, label: string, typeId: number, typeName: string, typeDeleted = false) => ({
  id,
  typeId,
  uid: `u${id}`,
  nickname: label,
  username: null,
  notes: id === 5 ? 'khách sỉ' : '',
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
  deletedAt: '2026-12-19T01:00:00.000Z',
  typeName,
  typeDeleted,
})

const TRASH: Trash = {
  types: [{ id: 2, name: 'Muse', ...base, deletedAt: '2026-12-19T02:00:00.000Z', accountCount: 1 }],
  accounts: [
    acc(5, 'An', 1, 'Facebook'),
    acc(6, 'Bình', 1, 'Facebook'),
    acc(7, 'Chi', 2, 'Muse', true),
  ],
}

async function setup(trash: Trash = TRASH) {
  const i18n = await initI18n()
  window.api = createMockApi({ listTrash: vi.fn().mockResolvedValue(trash) })
  const onChanged = vi.fn()
  const onClose = vi.fn()
  render(
    <I18nextProvider i18n={i18n}>
      <TrashDialog onClose={onClose} onChanged={onChanged} />
    </I18nextProvider>,
  )
  await screen.findByText('Muse')
  return { onChanged, onClose }
}

describe('TrashDialog', () => {
  it('shows the type icon before every type name', async () => {
    await setup()
    const row = (name: string): HTMLElement => screen.getByText(name).closest('tr')!
    // Chính loại đã xóa: icon ở cột tên. Tài khoản: icon ở cột loại.
    expect(row('Muse').querySelector('.trash-name .type-text .type-icon')).toBeTruthy()
    const kind = row('#7 (Chi)').querySelector('.trash-kind')!
    expect(kind.querySelector('.type-text .type-icon')).toBeTruthy()
    expect(kind.textContent).toContain('(loại cũng đã xóa)')
    expect(row('#5 (An)').querySelector('.trash-kind .type-text .type-icon')).toBeTruthy()
  })

  it('restores the selected type and accounts', async () => {
    const user = userEvent.setup()
    const { onChanged } = await setup()
    await user.click(screen.getByRole('checkbox', { name: 'Chọn “Muse”' }))
    await user.keyboard('{Shift>}')
    await user.click(screen.getByText('#6 (Bình)'))
    await user.keyboard('{/Shift}')
    expect(screen.getByText('Đã chọn 3 mục')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Khôi phục' }))
    expect(window.api.restoreAccountType).toHaveBeenCalledWith(2)
    expect(window.api.restoreAccounts).toHaveBeenCalledWith([5, 6])
    expect(onChanged).toHaveBeenCalled()
  })

  it('filters by notes, selects all results and purges after confirming', async () => {
    const user = userEvent.setup()
    await setup()
    await user.type(screen.getByRole('searchbox'), 'khach')
    await user.click(screen.getByRole('checkbox', { name: 'Chọn tất cả (1 mục)' }))
    await user.click(screen.getByRole('button', { name: 'Xóa vĩnh viễn' }))
    const confirm = screen.getByRole('dialog', { name: 'Xóa vĩnh viễn' })
    expect(confirm.textContent).toContain('1 tài khoản')
    expect(window.api.purgeAccounts).not.toHaveBeenCalled()
    await user.click(within(confirm).getByRole('button', { name: 'Xóa vĩnh viễn' }))
    expect(window.api.purgeAccounts).toHaveBeenCalledWith([5])
  })

  it('shows an empty state', async () => {
    const i18n = await initI18n()
    window.api = createMockApi()
    render(
      <I18nextProvider i18n={i18n}>
        <TrashDialog onClose={vi.fn()} onChanged={vi.fn()} />
      </I18nextProvider>,
    )
    expect(await screen.findByText('Thùng rác trống')).toBeTruthy()
  })
})
