import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { AlertItem } from '../../../shared/alerts'
import type { ActivityItem } from '../../../shared/activity'
import { initI18n } from '../i18n'
import { NotificationPanel } from './NotificationPanel'

const item = (id: number, patch: Partial<ActivityItem> = {}): ActivityItem => ({
  id,
  at: new Date().toISOString(),
  actor: 'ai',
  kind: 'account',
  action: 'update',
  targetIds: [id],
  name: `Shop ${id}`,
  typeName: null,
  fields: ['notes'],
  amount: null,
  read: false,
  ...patch,
})

async function setup(items: ActivityItem[] | null, alerts: AlertItem[] = []) {
  const i18n = await initI18n()
  const props = {
    onOpen: vi.fn(),
    onOpenAlert: vi.fn(),
    onDismissAlert: vi.fn(),
    onSetRead: vi.fn(),
    onRemove: vi.fn(),
    onSeeAll: vi.fn(),
    onClose: vi.fn(),
  }
  const outside = vi.fn()
  render(
    <I18nextProvider i18n={i18n}>
      <div onKeyDown={outside}>
        <NotificationPanel items={items} alerts={alerts} {...props} />
      </div>
    </I18nextProvider>,
  )
  return { ...props, outside, user: userEvent.setup() }
}
const row = (name: RegExp) => screen.getByRole('button', { name })
const LIST = [item(1), item(2, { read: true, actor: 'user' }), item(3)]

describe('NotificationPanel', () => {
  it('is a labelled dialog with unread rows under "Mới", the rest under "Trước đó"', async () => {
    await setup(LIST)
    const dialog = screen.getByRole('dialog', { name: 'Thông báo' })
    const fresh = within(dialog).getByRole('group', { name: 'Mới' })
    const old = within(dialog).getByRole('group', { name: 'Trước đó' })
    expect(within(fresh).getAllByRole('button')).toHaveLength(2)
    expect(within(old).getAllByRole('button')).toHaveLength(1)
    expect(within(fresh).getAllByRole('button')[0]!.textContent).toContain(
      'AI đã sửa ghi chú của #1 (Shop 1)',
    )
    expect(within(fresh).getAllByRole('button')[0]!.textContent).toContain('Vừa xong')
    expect(within(fresh).getAllByText('Chưa đọc')).toHaveLength(2)
    expect(within(old).queryByText('Chưa đọc')).toBeNull()
  })

  it('pins the alerts on top in both tabs, also without any activity', async () => {
    const alert: AlertItem = {
      kind: 'proxyDown',
      targetId: 7,
      name: 'HN-02',
      typeName: null,
      since: new Date().toISOString(),
      accounts: 2,
      expiresOn: null,
    }
    const { user, onOpenAlert, onDismissAlert, onClose } = await setup([], [alert])
    expect(screen.getByRole('group', { name: 'Cần xử lý' })).toBeTruthy()
    await user.click(screen.getByRole('tab', { name: 'Chưa đọc' }))
    fireEvent.contextMenu(row(/HN-02\s*bị lỗi/))
    await user.click(screen.getByRole('menuitem', { name: 'Gỡ cảnh báo này' }))
    expect(onDismissAlert).toHaveBeenCalledWith(alert)
    expect(onClose).not.toHaveBeenCalled()
    await user.click(row(/HN-02\s*bị lỗi/))
    expect(onOpenAlert).toHaveBeenCalledWith(alert)
  })

  it('leaves out a group without rows', async () => {
    await setup([item(1)])
    expect(screen.queryByRole('group', { name: 'Trước đó' })).toBeNull()
  })

  it('opens a row on click', async () => {
    const { user, onOpen } = await setup(LIST)
    await user.click(row(/#3 \(Shop 3\)/))
    expect(onOpen).toHaveBeenCalledWith(LIST[2])
  })

  it('shows only unread rows in the second tab', async () => {
    const { user } = await setup(LIST)
    await user.click(screen.getByRole('tab', { name: 'Chưa đọc' }))
    expect(screen.queryByText(/Shop 2/)).toBeNull()
    expect(row(/Shop 1/)).toBeTruthy()
  })

  it('says why it is empty', async () => {
    const { user } = await setup([item(2, { read: true })])
    await user.click(screen.getByRole('tab', { name: 'Chưa đọc' }))
    expect(screen.getByText('Không có thông báo chưa đọc')).toBeTruthy()
    expect(screen.getByText('Việc AI làm sẽ hiện ở đây cho tới khi bạn bấm vào.')).toBeTruthy()
  })

  it('has an empty state, and none while loading', async () => {
    await setup([])
    expect(screen.getByText('Chưa có thông báo nào')).toBeTruthy()
  })

  it('shows no empty text while loading', async () => {
    await setup(null)
    expect(screen.getByRole('dialog', { name: 'Thông báo' })).toBeTruthy()
    expect(screen.queryByText('Chưa có thông báo nào')).toBeNull()
  })

  it('marks all as read from the menu', async () => {
    const { user, onSetRead } = await setup(LIST)
    await user.click(screen.getByRole('button', { name: 'Thêm lựa chọn' }))
    await user.click(screen.getByRole('menuitem', { name: 'Đánh dấu tất cả đã đọc' }))
    expect(onSetRead).toHaveBeenCalledWith(null, true)
  })

  it('right-click marks one read or unread, or removes it', async () => {
    const { user, onSetRead, onRemove, onOpen } = await setup(LIST)
    fireEvent.contextMenu(row(/Shop 1/))
    await user.click(screen.getByRole('menuitem', { name: 'Đánh dấu đã đọc' }))
    expect(onSetRead).toHaveBeenCalledWith([1], true)
    fireEvent.contextMenu(row(/Shop 2/))
    await user.click(screen.getByRole('menuitem', { name: 'Đánh dấu chưa đọc' }))
    expect(onSetRead).toHaveBeenLastCalledWith([2], false)
    fireEvent.contextMenu(row(/Shop 3/))
    await user.click(screen.getByRole('menuitem', { name: 'Gỡ thông báo này' }))
    expect(onRemove).toHaveBeenCalledWith(3)
    expect(onOpen).not.toHaveBeenCalled()
  })

  it('goes to the full screen', async () => {
    const { user, onSeeAll } = await setup(LIST)
    await user.click(screen.getByRole('button', { name: 'Xem tất cả thông báo' }))
    expect(onSeeAll).toHaveBeenCalled()
  })

  it('takes the focus and closes on Escape, not the menu and the panel at once', async () => {
    const { user, onClose } = await setup(LIST)
    const dialog = screen.getByRole('dialog', { name: 'Thông báo' })
    expect(dialog.contains(document.activeElement)).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Thêm lựa chọn' }))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
    fireEvent.keyDown(row(/Shop 1/), { key: 'Escape' })
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})
