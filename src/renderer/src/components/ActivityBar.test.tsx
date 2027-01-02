import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import { initI18n } from '../i18n'
import {
  ActivityBar,
  BOTTOM_FEATURES,
  MAX_ICONS_PER_GROUP,
  TOP_FEATURES,
  type Feature,
} from './ActivityBar'

async function setup(
  active: Feature | null = null,
  activeDownloads = 0,
  showLock = true,
  unseen?: number,
) {
  const i18n = await initI18n()
  const onSelect = vi.fn()
  render(
    <I18nextProvider i18n={i18n}>
      <ActivityBar
        active={active}
        activeDownloads={activeDownloads}
        showLock={showLock}
        unseenNotifications={unseen}
        onSelect={onSelect}
      />
    </I18nextProvider>,
  )
  return { onSelect, user: userEvent.setup() }
}

describe('ActivityBar', () => {
  it('puts account management on top and the rest at the bottom, settings last', async () => {
    await setup()
    const [top, bottom] = within(
      screen.getByRole('navigation', { name: 'Tính năng' }),
    ).getAllByRole('group')
    expect(
      within(top!)
        .getAllByRole('button')
        .map((b) => b.getAttribute('aria-label')),
    ).toEqual(['Quản lý tài khoản', 'Quản lý proxy', 'Thông báo', 'Tiện ích'])
    expect(
      within(bottom!)
        .getAllByRole('button')
        .map((b) => b.getAttribute('aria-label')),
    ).toEqual(['Thùng rác', 'Khóa app', 'Tải về', 'Cài đặt'])
  })

  it('marks the open feature', async () => {
    await setup('accounts')
    expect(
      screen.getByRole('button', { name: 'Quản lý tài khoản' }).getAttribute('aria-current'),
    ).toBe('page')
    expect(screen.getByRole('button', { name: 'Cài đặt' }).getAttribute('aria-current')).toBeNull()
  })

  it('shows the number of downloads in progress', async () => {
    await setup(null, 3)
    expect(screen.getByRole('button', { name: 'Tải về (3 đang tải)' }).textContent).toBe('3')
  })

  it('hides the number when nothing downloads', async () => {
    await setup(null, 0)
    expect(screen.getByRole('button', { name: 'Tải về' }).textContent).toBe('')
  })

  it('tells which feature was clicked', async () => {
    const { user, onSelect } = await setup()
    await user.click(screen.getByRole('button', { name: 'Khóa app' }))
    expect(onSelect).toHaveBeenCalledWith('lock')
  })

  it('keeps each group at 5 icons or fewer', () => {
    expect(TOP_FEATURES.length).toBeLessThanOrEqual(MAX_ICONS_PER_GROUP)
    expect(BOTTOM_FEATURES.length).toBeLessThanOrEqual(MAX_ICONS_PER_GROUP)
  })

  it('shows how many things AI did since the bell was last opened', async () => {
    await setup(null, 0, true, 3)
    const bell = screen.getByRole('button', { name: 'Thông báo (3 mới)' })
    expect(bell.textContent).toBe('3')
    expect(bell.getAttribute('aria-expanded')).toBe('false')
  })

  it('caps the bell at 99+ and marks it open', async () => {
    await setup('notifications', 0, true, 120)
    const bell = screen.getByRole('button', { name: 'Thông báo (120 mới)' })
    expect(bell.textContent).toBe('99+')
    expect(bell.getAttribute('aria-expanded')).toBe('true')
    expect(screen.getByRole('button', { name: 'Tải về' }).getAttribute('aria-expanded')).toBeNull()
  })

  it('has no number on the bell when nothing is new', async () => {
    await setup()
    expect(screen.getByRole('button', { name: 'Thông báo' }).textContent).toBe('')
  })

  it('hides "Khóa app" when the PIN is off', async () => {
    await setup(null, 0, false)
    expect(screen.queryByRole('button', { name: 'Khóa app' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Cài đặt' })).toBeTruthy()
  })
})
