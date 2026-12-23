import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import { initI18n } from '../i18n'
import { makeType } from '../test-accounts'
import { AccountTypesDialog, type AccountTypesDialogProps } from './AccountTypesDialog'

const TYPES = [
  makeType(1, { name: 'Facebook' }),
  makeType(2, { name: 'Muse' }),
  makeType(3, { name: 'Gmail' }),
]

async function setup(patch: Partial<AccountTypesDialogProps> = {}) {
  const props = {
    types: TYPES,
    countFor: (id: number) => (id === 1 ? 3 : 0),
    onAdd: vi.fn(),
    onEdit: vi.fn(),
    onDelete: vi.fn(),
    onReorder: vi.fn(),
    onClose: vi.fn(),
    ...patch,
  }
  render(
    <I18nextProvider i18n={await initI18n()}>
      <AccountTypesDialog {...props} />
    </I18nextProvider>,
  )
  return { props, user: userEvent.setup() }
}
const dialog = () => screen.getByRole('dialog', { name: 'Loại tài khoản' })
const more = (name: string) => screen.getByRole('button', { name: `Thao tác với ${name}` })
const item = (name: string) => screen.getByRole<HTMLButtonElement>('menuitem', { name })

describe('AccountTypesDialog', () => {
  it('lists the types in order with icon and account count', async () => {
    await setup()
    const rows = within(dialog()).getAllByRole('listitem')
    expect(rows.map((r) => r.querySelector('.type-manager-name')!.textContent)).toEqual([
      'Facebook',
      'Muse',
      'Gmail',
    ])
    expect(rows.map((r) => r.querySelector('.type-manager-count')!.textContent)).toEqual([
      '3 tài khoản',
      '0 tài khoản',
      '0 tài khoản',
    ])
    expect(rows.every((r) => r.querySelector('.type-icon'))).toBe(true)
  })

  it('edits and deletes from the row menu', async () => {
    const { props, user } = await setup()
    await user.click(more('Muse'))
    expect(more('Muse').getAttribute('aria-expanded')).toBe('true')
    expect(screen.getAllByRole('menuitem').map((el) => el.textContent)).toEqual([
      'Sửa',
      'Đưa lên',
      'Đưa xuống',
      'Xóa',
    ])
    await user.click(item('Sửa'))
    expect(props.onEdit).toHaveBeenCalledWith(TYPES[1])
    expect(screen.queryByRole('menu')).toBeNull()
    await user.click(more('Gmail'))
    await user.click(item('Xóa'))
    expect(props.onDelete).toHaveBeenCalledWith(TYPES[2])
  })

  it('moves a type up or down, but not past the ends', async () => {
    const { props, user } = await setup()
    await user.click(more('Muse'))
    await user.click(item('Đưa lên'))
    expect(props.onReorder).toHaveBeenLastCalledWith([2, 1, 3])
    await user.click(more('Muse'))
    await user.click(item('Đưa xuống'))
    expect(props.onReorder).toHaveBeenLastCalledWith([1, 3, 2])
    await user.click(more('Facebook'))
    expect(item('Đưa lên').disabled).toBe(true)
    expect(item('Đưa xuống').disabled).toBe(false)
    await user.click(more('Gmail'))
    expect(screen.getAllByRole('menu')).toHaveLength(1)
    expect(item('Đưa xuống').disabled).toBe(true)
  })

  it('opens the same menu with a right click; Escape closes only the menu', async () => {
    const { props, user } = await setup()
    fireEvent.contextMenu(screen.getByText('Muse'))
    expect(item('Sửa')).toBeTruthy()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).toBeNull()
    expect(document.activeElement).toBe(more('Muse'))
    expect(props.onClose).not.toHaveBeenCalled()
    await user.click(more('Muse'))
    fireEvent.pointerDown(document.body)
    expect(screen.queryByRole('menu')).toBeNull()
  })

  it('adds, closes and shows the undo bar inside the dialog', async () => {
    const { props, user } = await setup({ undo: <p>Đã xóa loại</p> })
    await user.click(screen.getByRole('button', { name: 'Thêm loại tài khoản' }))
    expect(props.onAdd).toHaveBeenCalled()
    expect(within(dialog()).getByText('Đã xóa loại')).toBeTruthy()
    const footer = document.querySelector<HTMLElement>('.dialog-footer')!
    await user.click(within(footer).getByRole('button', { name: 'Đóng' }))
    expect(props.onClose).toHaveBeenCalled()
  })

  it('says so when there is no type', async () => {
    await setup({ types: [] })
    expect(screen.getByText('Chưa có loại tài khoản nào.')).toBeTruthy()
    expect(screen.queryByRole('list')).toBeNull()
  })
})
