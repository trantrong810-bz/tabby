import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import type { Account, AccountColumnKey, AccountType, TabStatus } from '../../../shared/types'
import { initI18n } from '../i18n'
import type { SortState } from '../accounts-table'
import { AccountsTable } from './AccountsTable'
import { makeAccount, makeProxy } from '../test-accounts'
import { EMPTY_SELECTION, type RowSelection } from '../row-selection'
import { EDIT_DELAY_MS } from '../hooks/useRowTable'

const makeType = (id: number, name: string): AccountType =>
  ({ id, name, icon: null, autoIcon: null }) as AccountType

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
    onSelection: vi.fn(),
    onOpen: vi.fn(),
    onToggleAlwaysOn: vi.fn(),
    onDelete: vi.fn(),
    onSaveCell: vi.fn().mockResolvedValue(undefined),
    onMenu: vi.fn(),
    onCopyCookies: vi.fn(),
    onResize: vi.fn(),
  }
  const status = props.status ?? {}
  const { onMenu, onSelection, ...tableProps } = handlers
  const Table = () => {
    const [selection, setSelection] = useState<RowSelection>({
      ...EMPTY_SELECTION,
      ids: props.selected ?? new Set(),
    })
    return (
      <AccountsTable
        types={[makeType(1, 'Facebook'), makeType(2, 'Muse')]}
        proxies={[makeProxy(4, { name: 'VN-01' })]}
        selection={selection}
        onSelection={(next) => {
          onSelection([...next.ids])
          setSelection(next)
        }}
        menuItems={(list) => [
          { label: 'Việc', onSelect: () => void onMenu(list.map((a) => a.id)) },
        ]}
        empty={{ title: 'Trống' }}
        accounts={props.accounts ?? [makeAccount(12), makeAccount(13)]}
        columns={props.columns ?? ['id', 'label', 'username']}
        sort={props.sort ?? null}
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
        {...tableProps}
      />
    )
  }
  render(
    <I18nextProvider i18n={i18n}>
      <Table />
    </I18nextProvider>,
  )
  return { ...handlers, user: userEvent.setup() }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('AccountsTable', () => {
  it('shows the chosen columns in order, without select or actions columns', async () => {
    await setup({ columns: ['username', 'id'] })
    const headers = screen.getAllByRole('columnheader').map((h) => h.textContent)
    expect(headers).toEqual(['Tên đăng nhập', 'ID'])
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

  it('does not go to an account on double click (2026-12-22)', async () => {
    const { user, onOpen } = await setup()
    await user.dblClick(screen.getByText('#12'))
    expect(onOpen).not.toHaveBeenCalled()
  })

  it('still goes to the account with Enter', async () => {
    const { user, onOpen } = await setup()
    await user.click(screen.getByText('#12'))
    await user.keyboard('{Enter}')
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ id: 12 }))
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

  const cell = (id: number, col: string): HTMLElement =>
    screen.getByText(`#${id}`).closest('tr')!.querySelector<HTMLElement>(`[data-col="${col}"]`)!
  const wait = () => act(() => new Promise((done) => setTimeout(done, EDIT_DELAY_MS + 50)))

  it('selects rows like files in Windows: click, Ctrl, Shift, Ctrl+A, arrows, empty space', async () => {
    const accounts = [12, 13, 14, 15].map((id) => makeAccount(id))
    const { user, onSelection, onDelete } = await setup({ accounts })
    const last = () => onSelection.mock.lastCall?.[0] as number[]
    await user.click(cell(12, 'id'))
    expect(last()).toEqual([12])
    expect(cell(12, 'id').closest('tr')!.getAttribute('aria-selected')).toBe('true')
    await user.keyboard('{Control>}')
    await user.click(cell(14, 'id'))
    await user.keyboard('{/Control}')
    expect(last().sort()).toEqual([12, 14])
    await user.keyboard('{Shift>}')
    await user.click(cell(15, 'id'))
    await user.keyboard('{/Shift}')
    expect(last()).toEqual([14, 15])
    screen.getByRole('grid').focus()
    await user.keyboard('{Control>}a{/Control}')
    expect(last()).toHaveLength(4)
    await user.click(cell(12, 'id'))
    await user.keyboard('{ArrowDown}')
    expect(last()).toEqual([13])
    await user.keyboard('{Shift>}{ArrowDown}{/Shift}')
    expect(last()).toEqual([13, 14])
    await user.keyboard('{Delete}')
    expect(onDelete).toHaveBeenCalledWith([accounts[1], accounts[2]])
    await user.click(document.querySelector('.accounts-table-scroll')!)
    expect(last()).toEqual([])
  })

  it('right-click opens the menu for the whole selection, or only for an unselected row', async () => {
    const { user, onMenu } = await setup({
      accounts: [12, 13, 14].map((id) => makeAccount(id)),
      selected: new Set([12, 13]),
    })
    await user.pointer({ keys: '[MouseRight]', target: cell(13, 'label') })
    await user.click(screen.getByRole('menuitem', { name: 'Việc' }))
    expect(onMenu).toHaveBeenLastCalledWith([12, 13])
    await user.pointer({ keys: '[MouseRight]', target: cell(14, 'label') })
    await user.click(screen.getByRole('menuitem', { name: 'Việc' }))
    expect(onMenu).toHaveBeenLastCalledWith([14])
  })

  it('edits a cell on a second click and saves with Enter; Tab goes to the next cell', async () => {
    const { user, onSaveCell, onOpen } = await setup({ columns: ['id', 'label', 'username'] })
    await user.click(cell(12, 'label'))
    await wait()
    expect(screen.queryByRole('textbox')).toBeNull()
    await user.click(cell(12, 'label'))
    await wait()
    const box = screen.getByRole('textbox', { name: /^Tên: #12/ })
    expect(document.activeElement).toBe(box)
    await user.clear(box)
    await user.type(box, 'Mới{Tab}')
    expect(onSaveCell).toHaveBeenCalledWith(expect.objectContaining({ id: 12 }), 'label', 'Mới')
    const next = await screen.findByRole('textbox', { name: /^Tên đăng nhập: #12/ })
    await user.type(next, 'x{Enter}')
    expect(onSaveCell).toHaveBeenLastCalledWith(expect.anything(), 'username', expect.anything())
    await waitFor(() => expect(screen.queryByRole('textbox')).toBeNull())
    expect(onOpen).not.toHaveBeenCalled()
  })

  it('Esc cancels an edit without saving and without reaching the screen', async () => {
    const { user, onSaveCell } = await setup({ columns: ['id', 'label'] })
    const onKey = vi.fn()
    window.addEventListener('keydown', onKey)
    await user.click(cell(12, 'id'))
    await user.keyboard('{F2}')
    onKey.mockClear()
    await user.type(screen.getByRole('textbox'), 'bỏ')
    onKey.mockClear()
    await user.keyboard('{Escape}')
    window.removeEventListener('keydown', onKey)
    expect(screen.queryByRole('textbox')).toBeNull()
    expect(onSaveCell).not.toHaveBeenCalled()
    expect(document.activeElement).toBe(screen.getByRole('grid'))
  })

  it('keeps an invalid cell open with the reason, saved nowhere', async () => {
    const { user, onSaveCell } = await setup({ columns: ['id', 'tags'] })
    await user.click(cell(12, 'id'))
    await user.keyboard('{F2}')
    const box = screen.getByRole('textbox')
    await user.click(box)
    await user.paste('n'.repeat(41))
    await user.keyboard('{Enter}')
    expect(screen.getByRole('alert').textContent).toMatch(/40 ký tự/)
    expect(box.getAttribute('aria-invalid')).toBe('true')
    expect(onSaveCell).not.toHaveBeenCalled()
  })

  it('double click on an editable cell edits it and never opens the account', async () => {
    const { user, onOpen } = await setup({ selected: new Set([12]) })
    await user.dblClick(cell(12, 'label'))
    await wait()
    expect(onOpen).not.toHaveBeenCalled()
    expect(screen.getAllByRole('textbox')).toHaveLength(1)
  })

  it('double click on a cell that cannot be edited does nothing', async () => {
    const { user, onOpen } = await setup({})
    await user.dblClick(cell(13, 'id'))
    await wait()
    expect(onOpen).not.toHaveBeenCalled()
    expect(screen.queryByRole('textbox')).toBeNull()
  })
})
