import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { ActivityItem } from '../../../shared/activity'
import { initI18n } from '../i18n'
import { createMockApi } from '../test-api'
import { NOTIFICATIONS_PAGE, NotificationsScreen } from './NotificationsScreen'

const item = (id: number, patch: Partial<ActivityItem> = {}): ActivityItem => ({
  id,
  at: '2026-12-24T10:00:00.000Z',
  actor: 'ai',
  kind: 'account',
  action: 'update',
  targetIds: [id],
  name: `Shop ${id}`,
  typeName: null,
  fields: ['notes'],
  amount: null,
  read: true,
  ...patch,
})
const LIST = [
  item(1, { read: false }),
  item(2, { actor: 'user', fields: ['password'] }),
  item(3, { kind: 'proxy', action: 'delete', fields: [], name: 'HN-09' }),
]

async function setup(items = LIST, account: { id: number; name: string } | null = null) {
  const i18n = await initI18n()
  const state = { items }
  let changed: () => void = () => undefined
  const getActivity = vi.fn(() => Promise.resolve({ items: state.items, unseen: 0 }))
  window.api = createMockApi({
    getActivity,
    onActivityChanged: vi.fn((listener: () => void) => {
      changed = listener
      return () => undefined
    }),
  })
  const props = {
    onClearAccount: vi.fn(),
    canOpen: (x: ActivityItem) => x.name !== 'HN-09',
    onOpen: vi.fn(),
    onSetRead: vi.fn(),
    onRemove: vi.fn(),
    onClose: vi.fn(),
  }
  render(
    <I18nextProvider i18n={i18n}>
      <NotificationsScreen account={account} {...props} />
    </I18nextProvider>,
  )
  if (items.length > 0) await screen.findAllByRole('row')
  else await screen.findByText('Chưa có thông báo nào')
  return { ...props, getActivity, state, notify: () => changed(), user: userEvent.setup() }
}
const bodyRows = () => screen.getAllByRole('row').slice(1)

describe('NotificationsScreen', () => {
  it('lists every column and the total', async () => {
    const { getActivity } = await setup()
    expect(getActivity).toHaveBeenCalledWith({ limit: 5000, accountId: null })
    expect(screen.getByRole('region', { name: 'Thông báo' })).toBeTruthy()
    expect(screen.getAllByRole('columnheader').map((h) => h.textContent)).toEqual([
      'Chưa đọc',
      'Lúc',
      'Ai làm',
      'Việc',
      'Tài khoản, proxy, video',
      'Chi tiết',
    ])
    const cells = within(bodyRows()[1]!)
      .getAllByRole('cell')
      .map((c) => c.textContent)
    expect(cells.slice(2)).toEqual(['Bạn', 'Sửa tài khoản', '#2 (Shop 2)', 'Mật khẩu'])
    expect(within(bodyRows()[0]!).getByText('Chưa đọc')).toBeTruthy()
    expect(within(bodyRows()[1]!).queryByText('Chưa đọc')).toBeNull()
    expect(screen.getByText('3 thông báo')).toBeTruthy()
    expect(screen.getByText('Giữ 90 ngày gần nhất.')).toBeTruthy()
  })

  it('links to what still exists only', async () => {
    const { user, onOpen } = await setup()
    await user.click(screen.getByRole('button', { name: '#2 (Shop 2)' }))
    expect(onOpen).toHaveBeenCalledWith(LIST[1])
    expect(screen.queryByRole('button', { name: 'HN-09' })).toBeNull()
    expect(screen.getByText('HN-09')).toBeTruthy()
  })

  it('searches and filters', async () => {
    const { user } = await setup()
    await user.type(screen.getByRole('searchbox', { name: 'Tìm thông báo' }), 'mat khau')
    expect(bodyRows()).toHaveLength(1)
    expect(screen.getByText('1 thông báo')).toBeTruthy()
    await user.clear(screen.getByRole('searchbox', { name: 'Tìm thông báo' }))
    await user.click(screen.getByRole('tab', { name: 'Chưa đọc' }))
    expect(bodyRows()).toHaveLength(1)
    await user.click(screen.getByRole('tab', { name: 'Tất cả' }))
    await user.click(screen.getByRole('button', { name: 'Lọc thông báo' }))
    const panel = screen.getByRole('group', { name: 'Lọc thông báo' })
    await user.click(within(panel).getByRole('button', { name: 'AI' }))
    expect(bodyRows()).toHaveLength(2)
    await user.click(within(panel).getByRole('button', { name: 'Xóa' }))
    expect(bodyRows()).toHaveLength(1)
    await user.click(within(panel).getByRole('button', { name: 'Tài khoản' }))
    expect(screen.getByText('Không có thông báo nào khớp')).toBeTruthy()
    await user.click(within(panel).getByRole('button', { name: 'Xóa bộ lọc' }))
    expect(bodyRows()).toHaveLength(3)
    await user.click(document.body)
    expect(screen.queryByRole('group', { name: 'Lọc thông báo' })).toBeNull()
  })

  it('marks all as read and offers the same right-click menu', async () => {
    const { user, onSetRead, onRemove } = await setup()
    await user.click(screen.getByRole('button', { name: 'Đánh dấu tất cả đã đọc' }))
    expect(onSetRead).toHaveBeenCalledWith(null, true)
    fireEvent.contextMenu(bodyRows()[0]!)
    await user.click(screen.getByRole('menuitem', { name: 'Đánh dấu đã đọc' }))
    expect(onSetRead).toHaveBeenLastCalledWith([1], true)
    fireEvent.contextMenu(bodyRows()[2]!)
    await user.click(screen.getByRole('menuitem', { name: 'Gỡ thông báo này' }))
    expect(onRemove).toHaveBeenCalledWith(3)
  })

  it('shows the history of one account and can go back to everything', async () => {
    const { user, getActivity, onClearAccount, onSetRead } = await setup(LIST.slice(0, 2), {
      id: 2,
      name: '#2 (Shop 2)',
    })
    expect(getActivity).toHaveBeenCalledWith({ limit: 5000, accountId: 2 })
    expect(screen.getByText('Lịch sử của #2 (Shop 2)')).toBeTruthy()
    // Chỉ đánh dấu các dòng của tài khoản này.
    await user.click(screen.getByRole('button', { name: 'Đánh dấu tất cả đã đọc' }))
    expect(onSetRead).toHaveBeenCalledWith([1], true)
    await user.click(screen.getByRole('button', { name: 'Bỏ lọc, xem mọi thông báo' }))
    expect(onClearAccount).toHaveBeenCalled()
  })

  it('disables "mark all" when everything is read', async () => {
    await setup([item(2)])
    const button = screen.getByRole<HTMLButtonElement>('button', { name: 'Đánh dấu tất cả đã đọc' })
    expect(button.disabled).toBe(true)
  })

  it('draws long lists in steps', async () => {
    const { user } = await setup(
      Array.from({ length: NOTIFICATIONS_PAGE + 5 }, (_, i) => item(i + 1)),
    )
    expect(bodyRows()).toHaveLength(NOTIFICATIONS_PAGE)
    await user.click(screen.getByRole('button', { name: 'Hiện thêm' }))
    expect(bodyRows()).toHaveLength(NOTIFICATIONS_PAGE + 5)
    expect(screen.queryByRole('button', { name: 'Hiện thêm' })).toBeNull()
  })

  it('sorts by any column: ascending, descending, then newest first again', async () => {
    const { user } = await setup([
      item(10, { at: '2026-12-24T10:00:00.000Z', name: '', fields: ['notes'] }),
      item(2, { at: '2026-12-23T10:00:00.000Z', name: '', actor: 'user', fields: ['password'] }),
      item(3, { at: '2026-12-22T10:00:00.000Z', name: '', action: 'restore', fields: [] }),
    ])
    const targets = () => bodyRows().map((row) => within(row).getAllByRole('cell')[4]!.textContent)
    const head = (name: string) => screen.getByRole('columnheader', { name })
    const press = (name: string) => user.click(within(head(name)).getByRole('button'))

    expect(targets()).toEqual(['#10', '#2', '#3'])
    await press('Lúc')
    expect(targets()).toEqual(['#3', '#2', '#10'])
    expect(head('Lúc').getAttribute('aria-sort')).toBe('ascending')
    await press('Lúc')
    expect(targets()).toEqual(['#10', '#2', '#3'])
    expect(head('Lúc').getAttribute('aria-sort')).toBe('descending')
    await press('Lúc')
    expect(head('Lúc').getAttribute('aria-sort')).toBe('none')

    // Số so theo số, không theo chữ.
    await press('Tài khoản, proxy, video')
    expect(targets()).toEqual(['#2', '#3', '#10'])
    // Bằng nhau thì mới nhất trước.
    await press('Ai làm')
    expect(targets()).toEqual(['#10', '#3', '#2'])
    await press('Việc')
    expect(targets()).toEqual(['#3', '#10', '#2'])
    // Ô trống ở cuối, cả hai chiều.
    await press('Chi tiết')
    expect(targets()).toEqual(['#10', '#2', '#3'])
    await press('Chi tiết')
    expect(targets().at(-1)).toBe('#3')
    expect(within(head('Chưa đọc')).queryByRole('button')).toBeNull()
  })

  it('sorts everything that matches, not only the rows drawn', async () => {
    const total = NOTIFICATIONS_PAGE + 5
    const { user } = await setup(
      Array.from({ length: total }, (_, i) =>
        item(total - i, { at: new Date(Date.UTC(2026, 11, 24) - i * 60_000).toISOString() }),
      ),
    )
    await user.click(screen.getByRole('button', { name: 'Hiện thêm' }))
    await user.click(screen.getByRole('button', { name: 'Lúc' }))
    expect(bodyRows()).toHaveLength(NOTIFICATIONS_PAGE)
    expect(within(bodyRows()[0]!).getByRole('button', { name: '#1 (Shop 1)' })).toBeTruthy()
  })

  it('reloads when something new happens', async () => {
    const { state, notify } = await setup()
    state.items = [item(9), ...LIST]
    act(notify)
    await waitFor(() => expect(bodyRows()).toHaveLength(4))
  })

  it('closes with the button', async () => {
    const { user, onClose } = await setup([])
    await user.click(screen.getByRole('button', { name: 'Đóng màn Thông báo' }))
    expect(onClose).toHaveBeenCalled()
  })
})
