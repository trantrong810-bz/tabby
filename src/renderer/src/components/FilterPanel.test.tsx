import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { FilterPanel } from './FilterPanel'

describe('FilterPanel', () => {
  it('shows each group with its title and a row of two-state chips', async () => {
    const onStatus = vi.fn()
    const onType = vi.fn()
    render(
      <FilterPanel
        label="Bộ lọc"
        groups={[
          {
            id: 'status',
            label: 'Trạng thái',
            options: [
              { key: 'open', label: 'Đang mở', selected: true },
              { key: 'sleeping', label: 'Đang ngủ', selected: false },
            ],
            onToggle: onStatus,
          },
          {
            id: 'type',
            label: 'Loại tài khoản',
            options: [{ key: '2', label: 'Muse', selected: false }],
            onToggle: onType,
          },
          { id: 'empty', label: 'Trống', options: [], onToggle: vi.fn() },
        ]}
      />,
    )
    const panel = screen.getByRole('group', { name: 'Bộ lọc' })
    const status = within(panel).getByRole('group', { name: 'Trạng thái' })
    const type = within(panel).getByRole('group', { name: 'Loại tài khoản' })
    expect(within(panel).queryByRole('group', { name: 'Trống' })).toBeNull()
    const open = within(status).getByRole('button', { name: 'Đang mở' })
    expect(open.getAttribute('aria-pressed')).toBe('true')
    expect(
      within(status).getByRole('button', { name: 'Đang ngủ' }).getAttribute('aria-pressed'),
    ).toBe('false')
    const user = userEvent.setup()
    await user.click(open)
    expect(onStatus).toHaveBeenCalledWith('open')
    await user.click(within(type).getByRole('button', { name: 'Muse' }))
    expect(onType).toHaveBeenCalledWith('2')
  })
})
