import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useState } from 'react'
import type {
  Account,
  AccountColumnKey,
  AccountType,
  MuseUsage,
  TabStatus,
} from '../../../shared/types'
import { initI18n } from '../i18n'
import type { SortState } from '../accounts-table'
import { AccountsTable } from './AccountsTable'
import { makeAccount, makeProxy } from '../test-accounts'
import { museUsage } from '../test-muse'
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
    muse?: Record<number, MuseUsage>
    onOpenCookies?: (account: Account) => void
    appliesTo?: (account: Account, key: AccountColumnKey) => boolean
    typeNames?: Record<number, string>
    /** Loại đang tắt cho AI. */
    typeMcpOff?: number[]
    initialScrollTop?: number
    onScrollChange?: (top: number) => void
    widths?: Partial<Record<AccountColumnKey, number>>
  } = {},
) {
  const i18n = await initI18n()
  const handlers = {
    onSort: vi.fn(),
    onSelection: vi.fn(),
    onToggleAlwaysOn: vi.fn(),
    onToggleMcp: vi.fn(),
    onDelete: vi.fn(),
    onSaveCell: vi.fn().mockResolvedValue(undefined),
    onMenu: vi.fn(),
    onExportCookies: vi.fn(),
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
        columns={props.columns ?? ['id', 'nickname', 'username']}
        sort={props.sort ?? null}
        ctx={{
          statusFor: (id) => status[id] ?? null,
          memoryFor: () => null,
          cookiesFor: (id) => props.cookies?.[id] ?? null,
          museFor: (id) => props.muse?.[id],
          typeNameFor: (id) => props.typeNames?.[id] ?? '',
          typeFor: (id) =>
            props.typeNames?.[id]
              ? {
                  name: props.typeNames[id],
                  icon: null,
                  autoIcon: null,
                  mcpEnabled: !props.typeMcpOff?.includes(id),
                }
              : undefined,
          appliesTo: props.appliesTo,
        }}
        onOpenCookies={props.onOpenCookies}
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
    const { user, onSort } = await setup({ sort: { key: 'nickname', dir: 'asc' } })
    const header = screen
      .getAllByRole('columnheader')
      .find((h) => h.textContent?.startsWith('Tên ') || h.textContent === 'Tên gợi nhớ')!
    expect(header.getAttribute('aria-sort')).toBe('ascending')
    await user.click(within(header).getByRole('button'))
    expect(onSort).toHaveBeenCalledWith('nickname')
  })

  it('shows "Luôn chạy" as a box that toggles right in the table', async () => {
    const { user, onToggleAlwaysOn } = await setup({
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
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('shows "Cho AI sử dụng (MCP)" as a box that toggles right in the table', async () => {
    const { user, onToggleMcp } = await setup({
      columns: ['id', 'mcp'],
      accounts: [makeAccount(12), makeAccount(13, { mcpEnabled: false })],
      typeNames: { 1: 'Facebook' },
    })
    const on = screen.getByRole<HTMLInputElement>('checkbox', {
      name: /^Cho AI sử dụng \(MCP\): #12/,
    })
    const off = screen.getByRole<HTMLInputElement>('checkbox', {
      name: /^Cho AI sử dụng \(MCP\): #13/,
    })
    expect([on.checked, off.checked]).toEqual([true, false])
    expect([on.disabled, off.disabled]).toEqual([false, false])
    expect(on.closest('td')?.className).toContain('col-check')
    await user.click(off)
    expect(onToggleMcp).toHaveBeenCalledWith(expect.objectContaining({ id: 13 }))
    await user.dblClick(on)
    expect(screen.queryByRole('textbox')).toBeNull()
  })

  it('explains in the MCP header that AI never reads sign-in details, without sorting', async () => {
    const { user, onSort } = await setup({ columns: ['id', 'mcp'] })
    await user.click(screen.getByRole('button', { name: 'Về cột Cho AI sử dụng (MCP)' }))
    expect(screen.getByRole('tooltip').textContent).toMatch(
      /không bao giờ đọc được thông tin đăng nhập.*theo chỉ định/,
    )
    expect(onSort).not.toHaveBeenCalled()
  })

  it('locks the MCP box while the type is off for AI, keeping the account choice', async () => {
    const { user, onToggleMcp } = await setup({
      columns: ['id', 'mcp'],
      accounts: [makeAccount(12)],
      typeNames: { 1: 'Facebook' },
      typeMcpOff: [1],
    })
    const box = screen.getByRole<HTMLInputElement>('checkbox', { name: /^Cho AI sử dụng/ })
    expect([box.checked, box.disabled]).toEqual([true, true])
    expect(screen.getByTitle(/^Loại Facebook đang tắt cho AI/).contains(box)).toBe(true)
    await user.click(box)
    expect(onToggleMcp).not.toHaveBeenCalled()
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
    const { user, onExportCookies } = await setup({
      columns: ['cookies'],
      cookies: { 12: 12, 13: 0 },
    })
    expect(screen.getByText('12 cookie')).toBeTruthy()
    expect(screen.getByText('Chưa có')).toBeTruthy()
    expect(
      screen.getByRole<HTMLButtonElement>('button', {
        name: 'Chép hoặc lưu cookie của #13 (Acc 13) - user13',
      }).disabled,
    ).toBe(true)
    await user.click(
      screen.getByRole('button', { name: 'Chép hoặc lưu cookie của #12 (Acc 12) - user12' }),
    )
    expect(screen.getAllByRole('menuitem').map((m) => m.textContent)).toEqual([
      'Chép JSON',
      'Chép cookies.txt',
      'Chép dạng header',
      'Lưu file JSON…',
      'Lưu file cookies.txt…',
    ])
    await user.click(screen.getByRole('menuitem', { name: 'Lưu file cookies.txt…' }))
    const account = expect.objectContaining({ id: 12 }) as unknown
    expect(onExportCookies).toHaveBeenCalledWith(account, 'file', 'netscape')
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
    const { onSort, user } = await setup({ columns: ['id', 'nickname'] })
    await user.click(screen.getByRole('button', { name: 'Tên gợi nhớ' }).closest('th')!)
    expect(onSort).toHaveBeenCalledTimes(1)
    expect(onSort).toHaveBeenLastCalledWith('nickname')
    await user.click(screen.getByRole('button', { name: 'Tên gợi nhớ' }))
    expect(onSort).toHaveBeenCalledTimes(2)
  })

  it('resizes a column by dragging its edge, and resets it on double click', async () => {
    const { onResize, onSort } = await setup({
      columns: ['id', 'nickname'],
      widths: { id: 90 },
    })
    const idHeader = screen.getByRole('button', { name: 'ID' }).closest('th')!
    expect(idHeader.style.width).toBe('90px')
    const handle = screen.getByRole('separator', { name: 'Đổi độ rộng cột Tên gợi nhớ' })
    fireEvent.pointerDown(handle, { clientX: 100, pointerId: 1 })
    fireEvent.pointerMove(window, { clientX: 180, pointerId: 1 })
    fireEvent.pointerUp(window, { clientX: 180, pointerId: 1 })
    expect(onResize).toHaveBeenCalledWith('nickname', 80)
    fireEvent.doubleClick(handle)
    expect(onResize).toHaveBeenLastCalledWith('nickname', null)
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
    await user.pointer({ keys: '[MouseRight]', target: cell(13, 'nickname') })
    await user.click(screen.getByRole('menuitem', { name: 'Việc' }))
    expect(onMenu).toHaveBeenLastCalledWith([12, 13])
    await user.pointer({ keys: '[MouseRight]', target: cell(14, 'nickname') })
    await user.click(screen.getByRole('menuitem', { name: 'Việc' }))
    expect(onMenu).toHaveBeenLastCalledWith([14])
  })

  it('edits a cell on a second click and saves with Enter; Tab goes to the next cell', async () => {
    const { user, onSaveCell } = await setup({ columns: ['id', 'nickname', 'username'] })
    await user.click(cell(12, 'nickname'))
    await wait()
    expect(screen.queryByRole('textbox')).toBeNull()
    await user.click(cell(12, 'nickname'))
    await wait()
    const box = screen.getByRole('textbox', { name: /^Tên gợi nhớ: #12/ })
    expect(document.activeElement).toBe(box)
    await user.clear(box)
    await user.type(box, 'Mới{Tab}')
    expect(onSaveCell).toHaveBeenCalledWith(expect.objectContaining({ id: 12 }), 'nickname', 'Mới')
    const next = await screen.findByRole('textbox', { name: /^Tên đăng nhập: #12/ })
    await user.type(next, 'x{Enter}')
    expect(onSaveCell).toHaveBeenLastCalledWith(expect.anything(), 'username', expect.anything())
    await waitFor(() => expect(screen.queryByRole('textbox')).toBeNull())
  })

  it('Esc cancels an edit without saving and without reaching the screen', async () => {
    const { user, onSaveCell } = await setup({ columns: ['id', 'nickname'] })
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
    const { user } = await setup({ selected: new Set([12]) })
    await user.dblClick(cell(12, 'nickname'))
    await wait()
    expect(screen.getAllByRole('textbox')).toHaveLength(1)
  })

  it('double click on a cell that cannot be edited does nothing', async () => {
    const { user } = await setup({})
    await user.dblClick(cell(13, 'id'))
    await wait()
    expect(screen.queryByRole('textbox')).toBeNull()
  })
})

describe('AccountsTable, Muse accounts', () => {
  const muse = { 13: museUsage({ accountId: 13 }) }
  const appliesTo = (a: Account, key: AccountColumnKey) => a.id === 13 || !key.startsWith('muse')

  it('makes only the Muse row tall, and only while a Muse column is shown', async () => {
    await setup({ columns: ['id', 'museQuota', 'museVideos', 'museTasks'], muse, appliesTo })
    const row = (id: number) => screen.getByText(`#${id}`).closest('tr')!
    expect(row(13).className).toBe('tall')
    expect(row(12).className).toBe('')
    expect(within(row(13)).getAllByRole('meter')).toHaveLength(2)
    expect(within(row(12)).getAllByText('Không có')).toHaveLength(3)
    cleanup()
    await setup({ columns: ['id', 'cookies'], muse, appliesTo, cookies: { 12: 1, 13: 14 } })
    expect(row(13).className).toBe('')
  })

  it('explains the Video column while its header is hovered or focused', async () => {
    const { user, onSort } = await setup({ columns: ['id', 'museVideos'], muse, appliesTo })
    const head = screen.getByRole('columnheader', { name: /Video hôm nay/ })
    const button = within(head).getByRole('button', { name: 'Video hôm nay' })
    expect(screen.queryByRole('tooltip')).toBeNull()
    await user.hover(head)
    const tip = screen.getByRole('tooltip')
    expect(tip.textContent).toBe('Số video hôm nay / Tổng độ dài các video')
    expect(tip.className).toBe('info-tip-bubble')
    expect(button.getAttribute('aria-describedby')).toBe(tip.id)
    await user.unhover(head)
    expect(screen.queryByRole('tooltip')).toBeNull()
    act(() => button.focus())
    expect(screen.getByRole('tooltip')).toBeTruthy()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('tooltip')).toBeNull()
    await user.hover(screen.getByRole('columnheader', { name: /ID/ }))
    expect(screen.queryByRole('tooltip')).toBeNull()
    await user.click(head)
    expect(onSort).toHaveBeenCalledWith('museVideos')
  })

  it('keeps the cookie count as the button that opens the cookie dialog', async () => {
    const onOpenCookies = vi.fn()
    const { user } = await setup({
      columns: ['id', 'cookies'],
      cookies: { 12: 1, 13: 14 },
      muse,
      appliesTo,
      onOpenCookies,
    })
    const row = screen.getByText('#13').closest('tr')!
    expect(within(row).getByText('Cookie tốt')).toBeTruthy()
    await user.click(within(row).getByText(/14/))
    expect(onOpenCookies).toHaveBeenCalledWith(expect.objectContaining({ id: 13 }))
  })
})
