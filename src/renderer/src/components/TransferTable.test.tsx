import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { initI18n } from '../i18n'
import { TransferTable, type TransferColumn } from './TransferTable'

interface Row {
  id: number
  name: string
  date: number
  busy: boolean
}
const row = (id: number, name: string, date: number, busy = false): Row => ({
  id,
  name,
  date,
  busy,
})
const ROWS = [row(3, 'Bánh chưng', 30), row(2, 'Canh măng', 10, true), row(1, 'An nhàn', 20)]
const COLUMNS: TransferColumn<Row>[] = [
  { key: 'name', label: 'Tên', value: (r) => r.name, cell: (r) => r.name },
  { key: 'date', label: 'Ngày', value: (r) => r.date, cell: (r) => `ngày ${r.date}` },
]

async function setup(rows = ROWS) {
  const i18n = await initI18n()
  const calls = {
    onOpen: vi.fn(),
    onRemove: vi.fn(),
    onClear: vi.fn(),
    pick: vi.fn<(ids: number[]) => void>(),
  }
  render(
    <I18nextProvider i18n={i18n}>
      <TransferTable<Row>
        label="Danh sách"
        rows={rows}
        columns={COLUMNS}
        defaultSort={{ key: 'date', dir: 'desc' }}
        storageKey="test.widths"
        searchPlaceholder="Tìm theo tên"
        searchText={(r) => r.name}
        filters={[
          {
            key: 'kind',
            label: 'Loại',
            value: (r) => r.name.split(' ')[0]!,
            name: (v) => `Món ${v}`,
          },
        ]}
        date={(r) => new Date(Date.now() - r.date * 86_400_000).toISOString()}
        noMatch="Không có gì khớp."
        total={(count) => `${count} mục`}
        busy={(r) => r.busy}
        menu={(picked) => [
          {
            label: `Làm với ${picked.length}`,
            onSelect: () => calls.pick(picked.map((r) => r.id)),
          },
        ]}
        clearLabel="Bỏ các mục đã xong"
        onOpen={calls.onOpen}
        onRemove={calls.onRemove}
        onClear={calls.onClear}
      />
    </I18nextProvider>,
  )
  return { ...calls, user: userEvent.setup() }
}
const names = () =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((r) => within(r).getAllByRole('gridcell')[0]!.textContent)
const rowOf = (name: string) => screen.getByText(name).closest('tr')!

beforeEach(() => window.localStorage.clear())

describe('TransferTable', () => {
  it('starts with the newest first and sorts by the header clicked', async () => {
    const { user } = await setup()
    expect(names()).toEqual(['Bánh chưng', 'An nhàn', 'Canh măng'])
    expect(screen.getByRole('columnheader', { name: 'Ngày' }).getAttribute('aria-sort')).toBe(
      'descending',
    )
    await user.click(screen.getByRole('button', { name: 'Tên' }))
    expect(names()).toEqual(['An nhàn', 'Bánh chưng', 'Canh măng'])
  })

  it('searches by name without accents, and says when nothing matches', async () => {
    const { user } = await setup()
    const box = screen.getByRole('searchbox', { name: 'Tìm theo tên' })
    await user.type(box, 'banh')
    expect(names()).toEqual(['Bánh chưng'])
    expect(screen.getByText('1 mục')).toBeTruthy()
    await user.type(box, 'zzz')
    expect(screen.getByText('Không có gì khớp.')).toBeTruthy()
  })

  it('opens on double click, and has a menu for the selected rows', async () => {
    const { user, onOpen, pick } = await setup()
    await user.dblClick(screen.getByText('An nhàn'))
    expect(onOpen).toHaveBeenCalledWith(ROWS[2])
    await user.keyboard('{Control>}')
    await user.click(screen.getByText('Bánh chưng'))
    await user.keyboard('{/Control}')
    await user.pointer({ keys: '[MouseRight]', target: screen.getByText('Bánh chưng') })
    await user.click(screen.getByRole('menuitem', { name: 'Làm với 2' }))
    expect(pick).toHaveBeenCalledWith([3, 1])
  })

  it('Delete leaves the running ones alone', async () => {
    const { user, onRemove } = await setup()
    await user.click(screen.getByText('Canh măng'))
    await user.keyboard('{Delete}')
    expect(onRemove).not.toHaveBeenCalled()
    await user.keyboard('{Control>}a{/Control}{Delete}')
    expect(onRemove).toHaveBeenCalledWith([ROWS[0], ROWS[2]])
  })

  it('a row hidden by the search is no longer selected', async () => {
    const { user } = await setup()
    await user.click(screen.getByText('Canh măng'))
    expect(rowOf('Canh măng').getAttribute('aria-selected')).toBe('true')
    const box = screen.getByRole('searchbox')
    await user.type(box, 'banh')
    await user.clear(box)
    expect(rowOf('Canh măng').getAttribute('aria-selected')).toBe('false')
  })

  it('offers to clear the finished ones only when there are some', async () => {
    const { user, onClear } = await setup()
    await user.click(screen.getByRole('button', { name: 'Bỏ các mục đã xong' }))
    expect(onClear).toHaveBeenCalled()
  })

  it('has nothing to clear while everything is running', async () => {
    await setup([ROWS[1]!])
    expect(screen.queryByRole('button', { name: 'Bỏ các mục đã xong' })).toBeNull()
  })

  it('filters by value and date, with a chip for each condition', async () => {
    const { user } = await setup()
    await user.click(screen.getByRole('button', { name: 'Bộ lọc' }))
    await user.click(screen.getByRole('button', { name: 'Món Bánh' }))
    await user.click(screen.getByRole('button', { name: 'Món An' }))
    expect(names()).toEqual(['Bánh chưng', 'An nhàn'])
    await user.click(screen.getByRole('button', { name: '30 ngày qua' }))
    await user.click(screen.getByRole('button', { name: 'Bỏ lọc Món Bánh' }))
    expect(names()).toEqual(['An nhàn'])
    await user.click(screen.getByRole('button', { name: 'Bộ lọc' }))
    await user.click(screen.getByRole('button', { name: '7 ngày qua' }))
    expect(screen.getByText('Không có gì khớp.')).toBeTruthy()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('group', { name: 'Bộ lọc' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Xóa bộ lọc' }))
    expect(names()).toHaveLength(3)
  })

  it('clears only the rows shown while searching or filtering', async () => {
    const { user, onClear, onRemove } = await setup()
    await user.type(screen.getByRole('searchbox'), 'an nhan')
    await user.click(screen.getByRole('button', { name: 'Bỏ các mục đã xong' }))
    expect(onClear).not.toHaveBeenCalled()
    expect(onRemove.mock.calls[0]![0]).toEqual([ROWS[2]])
  })
})
