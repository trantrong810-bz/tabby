import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it } from 'vitest'
import { initI18n } from '../i18n'
import { createMockApi } from '../test-api'
import { TabSettings } from './TabSettings'

async function setup() {
  const i18n = await initI18n()
  render(
    <I18nextProvider i18n={i18n}>
      <TabSettings totalSystemKB={16 * 1024 * 1024} />
    </I18nextProvider>,
  )
  await screen.findByLabelText('Tab ngủ sau (phút không dùng)')
  return userEvent.setup()
}

describe('TabSettings', () => {
  beforeEach(() => {
    window.api = createMockApi()
  })

  it('shows the current settings and the RAM limit in MB for this PC', async () => {
    await setup()
    expect(screen.getByLabelText<HTMLInputElement>('Tab ngủ sau (phút không dùng)').value).toBe(
      '20',
    )
    expect(screen.getByLabelText<HTMLInputElement>('Đóng tab sau (phút không dùng)').value).toBe(
      '60',
    )
    expect(screen.getByLabelText<HTMLInputElement>('Trần RAM (% RAM của máy)').value).toBe('50')
    expect(screen.getByText(/Máy này: 8[.,]?192/)).toBeTruthy()
  })

  it('saves valid settings', async () => {
    const user = await setup()
    const sleep = screen.getByLabelText('Tab ngủ sau (phút không dùng)')
    await user.clear(sleep)
    await user.type(sleep, '10')
    await user.click(screen.getByRole('button', { name: 'Lưu' }))
    expect(window.api.setTabLifecycle).toHaveBeenCalledWith({
      sleepAfterMinutes: 10,
      closeAfterMinutes: 60,
      ramCapPercent: 50,
      rotationMinutes: 5,
    })
    expect((await screen.findByRole('status')).textContent).toBe('Đã lưu')
  })

  it('refuses close minutes not greater than sleep minutes, and an out-of-range RAM limit', async () => {
    const user = await setup()
    const close = screen.getByLabelText('Đóng tab sau (phút không dùng)')
    await user.clear(close)
    await user.type(close, '20')
    await user.click(screen.getByRole('button', { name: 'Lưu' }))
    expect(screen.getByRole('alert').textContent).toMatch(/lớn hơn số phút ngủ/)
    expect(close.getAttribute('aria-invalid')).toBe('true')
    await user.clear(close)
    await user.type(close, '60')
    const cap = screen.getByLabelText('Trần RAM (% RAM của máy)')
    await user.clear(cap)
    await user.type(cap, '95')
    await user.click(screen.getByRole('button', { name: 'Lưu' }))
    expect(screen.getByRole('alert').textContent).toMatch(/từ 10 đến 90/)
    expect(window.api.setTabLifecycle).not.toHaveBeenCalled()
  })
})
