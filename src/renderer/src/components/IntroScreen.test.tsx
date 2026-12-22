import { render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it } from 'vitest'
import { initI18n } from '../i18n'
import { IntroScreen } from './IntroScreen'

async function show(backgroundCount: number) {
  const i18n = await initI18n()
  render(
    <I18nextProvider i18n={i18n}>
      <IntroScreen backgroundCount={backgroundCount} />
    </I18nextProvider>,
  )
}

describe('IntroScreen', () => {
  it('shows the welcome content and says no account is open', async () => {
    await show(0)
    expect(screen.getByRole('region', { name: 'Chào mừng đến với Tabby' })).toBeTruthy()
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
    const status = screen.getByText('Chưa mở tài khoản nào')
    expect(status.className).toBe('main-intro-status')
    expect(status.querySelector('.main-intro-dot')?.getAttribute('aria-hidden')).toBe('true')
  })

  it('says how many accounts run in the background', async () => {
    await show(3)
    const status = screen.getByText('Có 3 tài khoản đang chạy nền')
    expect(status.className).toBe('main-intro-status running')
    expect(screen.queryByText('Chưa mở tài khoản nào')).toBeNull()
    expect(screen.getByRole('heading', { name: 'Chào mừng đến với Tabby', level: 1 })).toBeTruthy()
  })
})
