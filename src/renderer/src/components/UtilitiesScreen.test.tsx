import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import { initI18n } from '../i18n'
import { UtilitiesScreen } from './UtilitiesScreen'

describe('UtilitiesScreen', () => {
  it('shows the open utilities as tabs above the one being used', async () => {
    const i18n = await initI18n()
    const onClose = vi.fn()
    render(
      <I18nextProvider i18n={i18n}>
        <UtilitiesScreen tabs={['video']} active="video" onSelect={vi.fn()} onClose={onClose}>
          nội dung
        </UtilitiesScreen>
      </I18nextProvider>,
    )
    expect(screen.getByRole('heading', { name: 'Tiện ích' })).toBeTruthy()
    const tab = screen.getByRole('tab', { name: 'Tải video' })
    expect(tab.getAttribute('aria-selected')).toBe('true')
    expect(screen.getByRole('tabpanel', { name: 'Tải video' }).textContent).toBe('nội dung')
    await userEvent.setup().click(screen.getByRole('button', { name: 'Đóng Tải video' }))
    expect(onClose).toHaveBeenCalledWith('video')
  })
})
