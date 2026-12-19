import type { TabStatus } from '../../../shared/types'
import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import { initI18n } from '../i18n'
import { TabBar } from './TabBar'

const tab = (id: number, title: string, loading = false, status: TabStatus = 'running') => ({
  id,
  status,
  url: `https://site/${id}`,
  title,
  loading,
  canGoBack: false,
  canGoForward: false,
  pages: [],
  activePageId: 0,
})

async function setup() {
  const i18n = await initI18n()
  const onActivate = vi.fn()
  const onClose = vi.fn()
  const labels: Record<number, string> = { 1: 'Tài khoản chính', 2: 'Bán hàng' }
  render(
    <I18nextProvider i18n={i18n}>
      <TabBar
        snapshot={{ tabs: [tab(1, 'Facebook'), tab(2, 'Muse', true)], activeId: 2 }}
        labelFor={(id) => labels[id] ?? ''}
        onActivate={onActivate}
        onClose={onClose}
      />
    </I18nextProvider>,
  )
  return { onActivate, onClose, user: userEvent.setup() }
}

describe('TabBar', () => {
  it('lists one tab per open account and marks the active one', async () => {
    await setup()
    const list = screen.getByRole('tablist', { name: 'Tab đang mở' })
    const tabs = within(list).getAllByRole('tab')
    expect(tabs.map((t) => t.textContent)).toEqual(['Tài khoản chính', 'Bán hàng'])
    expect(tabs[1]!.getAttribute('aria-selected')).toBe('true')
    expect(tabs[0]!.getAttribute('aria-selected')).toBe('false')
    expect(tabs[0]!.getAttribute('title')).toBe('Facebook')
  })

  it('activates a tab on click', async () => {
    const { onActivate, user } = await setup()
    await user.click(screen.getByRole('tab', { name: 'Tài khoản chính' }))
    expect(onActivate).toHaveBeenCalledWith(1)
  })

  it('closes a tab without activating it', async () => {
    const { onActivate, onClose, user } = await setup()
    await user.click(screen.getByRole('button', { name: 'Đóng tab Tài khoản chính' }))
    expect(onClose).toHaveBeenCalledWith(1)
    expect(onActivate).not.toHaveBeenCalled()
  })

  it('marks loading tabs', async () => {
    await setup()
    expect(screen.getByRole('tab', { name: 'Bán hàng' }).closest('.loading')).not.toBeNull()
  })

  it('shows asleep, closed, waiting and always-on tabs with words, not only colour', async () => {
    const i18n = await initI18n()
    render(
      <I18nextProvider i18n={i18n}>
        <TabBar
          snapshot={{
            tabs: [
              tab(1, 'A', false, 'sleeping'),
              tab(2, 'B', false, 'unloaded'),
              tab(3, 'C', false, 'unloaded'),
              tab(4, 'D', false, 'active'),
            ],
            activeId: 4,
          }}
          labelFor={(id) => `TK ${id}`}
          alwaysOnFor={(id) => id === 3 || id === 4}
          onActivate={vi.fn()}
          onClose={vi.fn()}
        />
      </I18nextProvider>,
    )
    const tabs = screen.getAllByRole('tab')
    expect(tabs.map((t) => t.textContent)).toEqual([
      'TK 1ngủ',
      'TK 2đã đóng',
      'TK 3chờ lượt',
      'TK 4',
    ])
    expect(tabs[0]!.className).toContain('sleeping')
    expect(tabs[3]!.className).not.toContain('sleeping')
    expect(within(tabs[2]!).getByRole('img', { name: 'Luôn chạy' })).toBeTruthy()
    expect(within(tabs[3]!).getByRole('img', { name: 'Luôn chạy' })).toBeTruthy()
    expect(within(tabs[0]!).queryByRole('img')).toBeNull()
  })
})
