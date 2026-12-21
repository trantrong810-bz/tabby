import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { Account, AccountColumnKey, TabStatus } from '../../../shared/types'
import { initI18n } from '../i18n'
import type { SortState } from '../accounts-table'
import { AccountsTable } from './AccountsTable'
import { makeAccount } from '../test-accounts'

async function setup(
  props: {
    accounts?: Account[]
    columns?: AccountColumnKey[]
    sort?: SortState
    selected?: Set<number>
    status?: Record<number, TabStatus>
    cookies?: Record<number, number>
    appliesTo?: (account: Account, key: AccountColumnKey) => boolean
    typeNames?: Record<number, string>
    initialScrollTop?: number
    onScrollChange?: (top: number) => void
    widths?: Partial<Record<AccountColumnKey, number>>
  } = {},
) {
  const i18n = await initI18n()
  const handlers = {
    onSort: vi.fn(),
    onToggle: vi.fn(),
    onToggleAll: vi.fn(),
    onOpen: vi.fn(),
    onTurnOn: vi.fn(),
    onEdit: vi.fn(),
    onCloseTab: vi.fn(),
    onToggleAlwaysOn: vi.fn(),
    onDelete: vi.fn(),
    onCopyCookies: vi.fn(),
    onResize: vi.fn(),
  }
  const status = props.status ?? {}
  render(
    <I18nextProvider i18n={i18n}>
      <AccountsTable
        accounts={props.accounts ?? [makeAccount(12), makeAccount(13)]}
        columns={props.columns ?? ['id', 'label', 'username']}
        sort={props.sort ?? null}
        selected={props.selected ?? new Set()}
        ctx={{
          statusFor: (id) => status[id] ?? null,
          memoryFor: () => null,
          cookiesFor: (id) => props.cookies?.[id] ?? null,
          typeNameFor: (id) => props.typeNames?.[id] ?? '',
          typeFor: (id) =>
            props.typeNames?.[id]
              ? { name: props.typeNames[id], icon: null, autoIcon: null }
              : undefined,
          appliesTo: props.appliesTo,
        }}
        initialScrollTop={props.initialScrollTop}
        onScrollChange={props.onScrollChange}
        widths={props.widths ?? {}}
        {...handlers}
      />
    </I18nextProvider>,
  )
  return { ...handlers, user: userEvent.setup() }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('AccountsTable', () => {
  it('shows the chosen columns in order, plus select and actions', async () => {
    await setup({ columns: ['username', 'id'] })
    const headers = screen.getAllByRole('columnheader').map((h) => h.textContent)
    expect(headers).toEqual(['', 'Tên đăng nhập', 'ID', 'Thao tác'])
    expect(screen.getByText('#12')).toBeTruthy()
  })

  it('sorts from the header and marks the sorted column', async () => {
    const { user, onSort } = await setup({ sort: { key: 'label', dir: 'asc' } })
    const header = screen
      .getAllByRole('columnheader')
      .find((h) => h.textContent?.startsWith('Tên ') || h.textContent === 'Tên')!
    expect(header.getAttribute('aria-sort')).toBe('ascending')
    await user.click(within(header).getByRole('button'))
    expect(onSort).toHaveBeenCalledWith('label')
  })

  it('passes shift when a row box is clicked with shift', async () => {
    const { user, onToggle } = await setup()
    await user.keyboard('{Shift>}')
    await user.click(screen.getByRole('checkbox', { name: 'Chọn #13 (Acc 13) - user13' }))
    await user.keyboard('{/Shift}')
    expect(onToggle).toHaveBeenCalledWith(13, true)
  })

  it('shows the header box as checked, partly checked or disabled', async () => {
    await setup({ selected: new Set([12, 13]) })
    expect(
      screen.getByRole<HTMLInputElement>('checkbox', { name: 'Chọn mọi dòng đang hiện' }).checked,
    ).toBe(true)
  })

  it('marks the header box partly checked', async () => {
    await setup({ selected: new Set([12]) })
    const box = screen.getByRole<HTMLInputElement>('checkbox', {
      name: 'Chọn mọi dòng đang hiện',
    })
    expect(box.checked).toBe(false)
    expect(box.indeterminate).toBe(true)
  })

  it('disables the header box when no row is shown', async () => {
    await setup({ accounts: [] })
    expect(
      screen.getByRole<HTMLInputElement>('checkbox', { name: 'Chọn mọi dòng đang hiện' }).disabled,
    ).toBe(true)
    expect(screen.getByText('Không có tài khoản nào khớp bộ lọc.')).toBeTruthy()
  })

  it('the actions column only has ⋯; its menu holds Bật, Đi tới, Sửa, Luôn chạy and Xóa', async () => {
    const { user, onOpen, onTurnOn, onEdit, onToggleAlwaysOn, onDelete } = await setup()
    expect(screen.queryByRole('button', { name: 'Bật' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Đi tới' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Sửa' })).toBeNull()
    const more = () => screen.getByRole('button', { name: /^Thao tác với #12/ })
    await user.click(more())
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual([
      'Bật',
      'Đi tới',
      'Sửa',
      'Bật luôn chạy',
      'Xóa',
    ])
    await user.click(screen.getByRole('menuitem', { name: 'Bật' }))
    expect(onTurnOn).toHaveBeenCalledWith(expect.objectContaining({ id: 12 }))
    expect(onOpen).not.toHaveBeenCalled()
    expect(screen.queryByRole('menu')).toBeNull()
    await user.click(more())
    await user.click(screen.getByRole('menuitem', { name: 'Đi tới' }))
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 12 }))
    await user.click(more())
    await user.click(screen.getByRole('menuitem', { name: 'Sửa' }))
    expect(onEdit).toHaveBeenCalledWith(expect.objectContaining({ id: 12 }))
    await user.click(more())
    await user.click(screen.getByRole('menuitem', { name: 'Bật luôn chạy' }))
    expect(onToggleAlwaysOn).toHaveBeenCalledWith(expect.objectContaining({ id: 12 }))
    await user.click(more())
    await user.click(screen.getByRole('menuitem', { name: 'Xóa' }))
    expect(onDelete).toHaveBeenCalledWith(expect.objectContaining({ id: 12 }))
  })

  it('always puts the select box and the ID column first, pinned to the left', async () => {
    await setup({ columns: ['id', 'label'] })
    const head = screen.getAllByRole('columnheader')
    expect(head[0]!.classList.contains('col-select')).toBe(true)
    expect(head[1]!.classList.contains('col-id')).toBe(true)
    expect(head[1]!.textContent).toBe('ID')
  })

  it('shows "Luôn chạy" as a box that toggles right in the table', async () => {
    const { user, onToggleAlwaysOn, onOpen } = await setup({
      columns: ['id', 'alwaysOn'],
      accounts: [makeAccount(12, { alwaysOn: true }), makeAccount(13)],
    })
    const on = screen.getByRole<HTMLInputElement>('checkbox', { name: /^Luôn chạy: #12/ })
    const off = screen.getByRole<HTMLInputElement>('checkbox', { name: /^Luôn chạy: #13/ })
    expect(on.checked).toBe(true)
    expect(off.checked).toBe(false)
    await user.click(off)
    expect(onToggleAlwaysOn).toHaveBeenCalledWith(expect.objectContaining({ id: 13 }))
    await user.dblClick(on)
    expect(onOpen).not.toHaveBeenCalled()
  })

  it('goes to an account on double click', async () => {
    const { user, onOpen } = await setup()
    await user.dblClick(screen.getByText('#12'))
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 12 }))
  })

  it('offers "Đóng tab" in the row menu only when the tab is open', async () => {
    const { user, onCloseTab } = await setup({ status: { 12: 'running' } })
    const buttons = screen.getAllByRole('button', { name: /^Thao tác với #/ })
    await user.click(buttons[1]!)
    expect(screen.queryByRole('menuitem', { name: 'Đóng tab' })).toBeNull()
    await user.click(buttons[1]!)
    await user.click(buttons[0]!)
    await user.click(screen.getByRole('menuitem', { name: 'Đóng tab' }))
    expect(onCloseTab).toHaveBeenCalledWith(expect.objectContaining({ id: 12 }))
  })

  it('draws only the rows in view for 1000 accounts', async () => {
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.classList.contains('accounts-table-scroll') ? 600 : 0
    })
    const many = Array.from({ length: 1000 }, (_, i) => makeAccount(i + 1))
    await setup({ accounts: many })
    expect(screen.getAllByRole('row').length).toBeLessThan(60)
  })

  it('shows cookie counts and copies in the chosen format', async () => {
    const { user, onCopyCookies } = await setup({
      columns: ['cookies'],
      cookies: { 12: 12, 13: 0 },
    })
    expect(screen.getByText('12 cookie')).toBeTruthy()
    expect(screen.getByText('Chưa có')).toBeTruthy()
    expect(
      screen.getByRole<HTMLButtonElement>('button', {
        name: 'Copy cookie của #13 (Acc 13) - user13',
      }).disabled,
    ).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Copy cookie của #12 (Acc 12) - user12' }))
    await user.click(screen.getByRole('menuitem', { name: 'Copy dạng Cookie:' }))
    expect(onCopyCookies).toHaveBeenCalledWith(expect.objectContaining({ id: 12 }), 'header')
  })

  it('shows the type name in the "Loại" column', async () => {
    await setup({
      accounts: [makeAccount(12, { typeId: 2 })],
      columns: ['id', 'type'],
      typeNames: { 2: 'Muse' },
    })
    expect(screen.getByRole('button', { name: 'Loại' })).toBeTruthy()
    expect(screen.getByRole('cell', { name: 'Muse' })).toBeTruthy()
  })

  it('shows "Không có" where the account type lacks the column', async () => {
    await setup({
      accounts: [makeAccount(12, { typeId: 1 }), makeAccount(13, { typeId: 2, username: 'u13' })],
      columns: ['id', 'username'],
      appliesTo: (a, key) => !(key === 'username' && a.typeId === 1),
    })
    const cells = screen.getAllByRole('cell')
    expect(cells.some((c) => c.textContent === 'Không có')).toBe(true)
    expect(screen.getAllByText('Không có')).toHaveLength(1)
    expect(screen.getByText('u13')).toBeTruthy()
  })

  it('scrolls to the saved position and reports scrolling', async () => {
    const onScrollChange = vi.fn()
    const many = Array.from({ length: 200 }, (_, i) => makeAccount(i + 1))
    await setup({ accounts: many, initialScrollTop: 720, onScrollChange })
    const scroller = document.querySelector('.accounts-table-scroll') as HTMLDivElement
    expect(scroller.scrollTop).toBe(720)
    scroller.scrollTop = 900
    scroller.dispatchEvent(new Event('scroll'))
    expect(onScrollChange).toHaveBeenLastCalledWith(900)
  })

  it('shows the type icon next to the type name', async () => {
    await setup({
      accounts: [makeAccount(12, { typeId: 2 })],
      columns: ['type'],
      typeNames: { 2: 'Muse' },
    })
    const cell = screen.getByRole('cell', { name: /Muse/ })
    expect(cell.querySelector('.type-icon')).not.toBeNull()
  })

  it('sorts when the header cell itself is clicked, once per click', async () => {
    const { onSort, user } = await setup({ columns: ['id', 'label'] })
    await user.click(screen.getByRole('button', { name: 'Tên' }).closest('th')!)
    expect(onSort).toHaveBeenCalledTimes(1)
    expect(onSort).toHaveBeenLastCalledWith('label')
    await user.click(screen.getByRole('button', { name: 'Tên' }))
    expect(onSort).toHaveBeenCalledTimes(2)
  })

  it('resizes a column by dragging its edge, and resets it on double click', async () => {
    const { onResize, onSort } = await setup({ columns: ['id', 'label'], widths: { id: 90 } })
    const idHeader = screen.getByRole('button', { name: 'ID' }).closest('th')!
    expect(idHeader.style.width).toBe('90px')
    const handle = screen.getByRole('separator', { name: 'Đổi độ rộng cột Tên' })
    fireEvent.pointerDown(handle, { clientX: 100, pointerId: 1 })
    fireEvent.pointerMove(window, { clientX: 180, pointerId: 1 })
    fireEvent.pointerUp(window, { clientX: 180, pointerId: 1 })
    expect(onResize).toHaveBeenCalledWith('label', 80)
    fireEvent.doubleClick(handle)
    expect(onResize).toHaveBeenLastCalledWith('label', null)
    expect(onSort).not.toHaveBeenCalled()
  })
})
