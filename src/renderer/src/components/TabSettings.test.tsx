import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'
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

  it('saves when leaving a field, not on every digit', async () => {
    const user = await setup()
    const sleep = screen.getByLabelText('Tab ngủ sau (phút không dùng)')
    await user.clear(sleep)
    await user.type(sleep, '10')
    expect(window.api.setTabLifecycle).not.toHaveBeenCalled()
    expect(screen.queryByRole('button')).toBeNull()
    await user.tab()
    expect(window.api.setTabLifecycle).toHaveBeenCalledTimes(1)
    expect(window.api.setTabLifecycle).toHaveBeenCalledWith({
      sleepAfterMinutes: 10,
      closeAfterMinutes: 60,
      ramCapPercent: 50,
      rotationMinutes: 5,
    })
    expect((await screen.findByRole('status')).textContent).toBe('Đã lưu')
  })

  it('saves with Enter, once, and hides "Đã lưu" on the next change', async () => {
    const user = await setup()
    const rotation = screen.getByLabelText('Luân phiên mỗi (phút)')
    await user.clear(rotation)
    await user.type(rotation, '7{Enter}')
    expect(window.api.setTabLifecycle).toHaveBeenCalledWith(
      expect.objectContaining({ rotationMinutes: 7 }),
    )
    await screen.findByRole('status')
    await user.tab()
    expect(window.api.setTabLifecycle).toHaveBeenCalledTimes(1)
    await user.type(rotation, '1')
    expect(screen.queryByRole('status')).toBeNull()
  })

  it('does not call main when nothing changed', async () => {
    const user = await setup()
    await user.click(screen.getByLabelText('Trần RAM (% RAM của máy)'))
    await user.tab()
    expect(window.api.setTabLifecycle).not.toHaveBeenCalled()
  })

  it('keeps wrong values out but still saves the other fields', async () => {
    const user = await setup()
    const close = screen.getByLabelText('Đóng tab sau (phút không dùng)')
    await user.clear(close)
    await user.type(close, '20')
    await user.tab()
    expect(screen.getByRole('alert').textContent).toMatch(/lớn hơn số phút ngủ/)
    expect(close.getAttribute('aria-invalid')).toBe('true')
    expect(window.api.setTabLifecycle).not.toHaveBeenCalled()
    const cap = screen.getByLabelText('Trần RAM (% RAM của máy)')
    await user.clear(cap)
    await user.type(cap, '60')
    await user.tab()
    expect(window.api.setTabLifecycle).toHaveBeenLastCalledWith({
      sleepAfterMinutes: 20,
      closeAfterMinutes: 60,
      ramCapPercent: 60,
      rotationMinutes: 5,
    })
    await user.clear(cap)
    await user.type(cap, '95')
    await user.tab()
    expect(screen.getByText(/từ 10 đến 90/, { selector: '[role="alert"]' })).toBeTruthy()
    expect(window.api.setTabLifecycle).toHaveBeenCalledTimes(1)
  })

  it('saves sleep and close together once the pair is right', async () => {
    const user = await setup()
    const sleep = screen.getByLabelText('Tab ngủ sau (phút không dùng)')
    const close = screen.getByLabelText('Đóng tab sau (phút không dùng)')
    await user.clear(sleep)
    await user.type(sleep, '120')
    await user.click(close)
    expect(window.api.setTabLifecycle).not.toHaveBeenCalled()
    await user.clear(close)
    await user.type(close, '180')
    await user.tab()
    expect(window.api.setTabLifecycle).toHaveBeenCalledWith(
      expect.objectContaining({ sleepAfterMinutes: 120, closeAfterMinutes: 180 }),
    )
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('says when saving fails', async () => {
    vi.mocked(window.api.setTabLifecycle).mockRejectedValueOnce(new Error('x'))
    const user = await setup()
    const cap = screen.getByLabelText('Trần RAM (% RAM của máy)')
    await user.clear(cap)
    await user.type(cap, '60{Enter}')
    expect((await screen.findByRole('alert')).textContent).toMatch(/Không lưu được/)
    await user.tab()
    expect(window.api.setTabLifecycle).toHaveBeenCalledTimes(2)
  })

  it('Escape puts the saved value back without saving or closing Settings', async () => {
    const user = await setup()
    const onKey = vi.fn()
    document.addEventListener('keydown', onKey)
    const close = screen.getByLabelText<HTMLInputElement>('Đóng tab sau (phút không dùng)')
    await user.clear(close)
    await user.type(close, '20{Enter}')
    expect(screen.getByRole('alert')).toBeTruthy()
    onKey.mockClear()
    await user.keyboard('{Escape}')
    expect(onKey).not.toHaveBeenCalled()
    expect(close.value).toBe('60')
    expect(screen.queryByRole('alert')).toBeNull()
    expect(document.activeElement).toBe(close)
    await user.keyboard('{Escape}')
    expect((onKey.mock.calls[0]![0] as KeyboardEvent).defaultPrevented).toBe(false)
    await user.tab()
    expect(window.api.setTabLifecycle).not.toHaveBeenCalled()
    document.removeEventListener('keydown', onKey)
  })
})
