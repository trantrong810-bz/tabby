import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { CookieItem } from '../cookie-source'
import { initI18n } from '../i18n'
import { EMPTY_SELECTION } from '../row-selection'
import { cookieItem } from '../test-cookies'
import { CookieTable, type CookieTableProps } from './CookieTable'

const items = [
  cookieItem(1, { name: 'xs', session: false, expirationDate: 1893456000 }),
  cookieItem(2, { name: 'c_user', value: '42', httpOnly: true }),
  cookieItem(3, { name: 'bad name', error: 'name: is not a valid cookie name' }),
]

function Host(props: Omit<CookieTableProps, 'selection' | 'onSelection'>) {
  const [selection, onSelection] = useState(EMPTY_SELECTION)
  return <CookieTable {...props} selection={selection} onSelection={onSelection} />
}

async function setup(readOnly = false) {
  const i18n = await initI18n()
  const props = {
    onEdit: vi.fn(),
    onRemove: vi.fn<(list: CookieItem[], next: number | null) => void>(),
    onCopyValue: vi.fn(),
    onExport: vi.fn(),
  }
  render(
    <I18nextProvider i18n={i18n}>
      <Host
        items={items}
        onCopyValue={props.onCopyValue}
        onExport={props.onExport}
        {...(readOnly ? {} : { onEdit: props.onEdit, onRemove: props.onRemove })}
      />
    </I18nextProvider>,
  )
  return { ...props, user: userEvent.setup() }
}

const rowOf = (name: string) => screen.getByText(name).closest('tr')!
const names = () =>
  screen
    .getAllByRole('row')
    .flatMap((row) => row.querySelector('.cookie-name-text')?.textContent ?? [])
const menu = () => screen.getAllByRole('menuitem').map((m) => m.textContent)
const EXPORTS = [
  'Chép JSON',
  'Chép cookies.txt',
  'Chép dạng header',
  'Lưu file JSON…',
  'Lưu file cookies.txt…',
]

describe('CookieTable', () => {
  beforeEach(() => localStorage.clear())

  it('has no action column and no button in its rows', async () => {
    await setup()
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      'Tên',
      'Giá trị',
      'Tên miền',
      'Đường dẫn',
      'Hết hạn',
      'Cờ',
    ])
    expect(within(rowOf('xs')).queryAllByRole('button')).toHaveLength(0)
    expect(rowOf('xs').textContent).toContain('2030')
    expect(rowOf('c_user').textContent).toContain('Phiên')
    expect(rowOf('c_user').textContent).toContain('Secure, HttpOnly')
    expect(rowOf('bad name').textContent).toContain('Tên không hợp lệ')
    expect(screen.getByRole('grid', { name: 'Danh sách cookie' })).toBeTruthy()
  })

  it('sorts by a column, and the keyboard follows the sorted order', async () => {
    const { user } = await setup()
    expect(names()).toEqual(['xs', 'c_user', 'bad name'])
    await user.click(screen.getByRole('button', { name: 'Tên' }))
    expect(names()).toEqual(['bad name', 'c_user', 'xs'])
    fireEvent.keyDown(screen.getByRole('grid'), { key: 'Home' })
    expect(rowOf('bad name').getAttribute('aria-selected')).toBe('true')
  })

  it('opens the edit form on double click, Enter and F2', async () => {
    const { user, onEdit } = await setup()
    await user.dblClick(screen.getByText('c_user'))
    expect(onEdit).toHaveBeenCalledTimes(1)
    expect(onEdit).toHaveBeenCalledWith(items[1])
    await user.keyboard('{Enter}')
    await user.keyboard('{F2}')
    expect(onEdit).toHaveBeenCalledTimes(3)
  })

  it('offers everything for one row on right click', async () => {
    const { user, onEdit, onCopyValue, onRemove } = await setup()
    const open = () => user.pointer({ keys: '[MouseRight]', target: screen.getByText('c_user') })
    await open()
    expect(menu()).toEqual(['SửaF2', 'Chép giá trị', ...EXPORTS, 'XóaDelete'])
    await user.click(screen.getByRole('menuitem', { name: 'Sửa' }))
    expect(onEdit).toHaveBeenCalledWith(items[1])
    await open()
    await user.click(screen.getByRole('menuitem', { name: 'Chép giá trị' }))
    expect(onCopyValue).toHaveBeenCalledWith(items[1])
    await open()
    await user.click(screen.getByRole('menuitem', { name: 'Xóa' }))
    expect(onRemove).toHaveBeenCalledWith([items[1]], 3)
  })

  it('acts on every selected row, in the shown order', async () => {
    const { user, onRemove, onExport } = await setup()
    await user.click(screen.getByText('bad name'))
    await user.keyboard('{Control>}')
    await user.click(screen.getByText('xs'))
    await user.keyboard('{/Control}')
    expect(rowOf('xs').querySelector('.cookie-name svg')).toBeTruthy()
    expect(rowOf('c_user').querySelector('.cookie-name svg')).toBeNull()
    await user.pointer({ keys: '[MouseRight]', target: screen.getByText('xs') })
    expect(menu()).toEqual([...EXPORTS, 'Xóa 2 cookieDelete'])
    await user.click(screen.getByRole('menuitem', { name: 'Lưu file cookies.txt…' }))
    expect(onExport).toHaveBeenCalledWith('file', 'netscape')
    await user.keyboard('{Delete}')
    expect(onRemove).toHaveBeenCalledWith([items[0], items[2]], 2)
  })

  it('only exports and copies when it is read only', async () => {
    const { user } = await setup(true)
    await user.dblClick(screen.getByText('c_user'))
    await user.keyboard('{Delete}{Enter}{F2}')
    await user.pointer({ keys: '[MouseRight]', target: screen.getByText('c_user') })
    expect(menu()).toEqual(['Chép giá trị', ...EXPORTS])
  })

  it('sorts by flags', async () => {
    const { user } = await setup()
    const header = screen.getByRole('columnheader', { name: /Cờ/ })
    await user.click(header)
    expect(header.getAttribute('aria-sort')).toBe('ascending')
    // Theo chữ đang hiện: "Secure" trước "Secure, HttpOnly".
    expect(names()).toEqual(['xs', 'bad name', 'c_user'])
    await user.click(header)
    expect(names()).toEqual(['c_user', 'xs', 'bad name'])
  })

  it('resizes every column by its edge and remembers it', async () => {
    await setup()
    expect(screen.getAllByRole('separator')).toHaveLength(6)
    const handle = screen.getByRole('separator', { name: 'Đổi độ rộng cột Tên' })
    fireEvent.pointerDown(handle, { clientX: 0, pointerId: 1 })
    fireEvent.pointerUp(window, { clientX: 300, pointerId: 1 })
    expect(rowOf('c_user').querySelector('td')!.style.width).toBe('300px')
    expect(localStorage.getItem('tabby.cookieColumnWidths.v1')).toBe('{"name":300}')
  })
})
