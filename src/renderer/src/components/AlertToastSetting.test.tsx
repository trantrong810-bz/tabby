import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import { initI18n } from '../i18n'
import { AlertToastSetting } from './AlertToastSetting'

async function setup(api: { get?: () => Promise<boolean>; set?: () => Promise<boolean> } = {}) {
  const i18n = await initI18n()
  const setAlertToasts = vi.fn(api.set ?? ((enabled?: boolean) => Promise.resolve(enabled!)))
  window.api = {
    getAlertToasts: api.get ?? (() => Promise.resolve(true)),
    setAlertToasts,
  } as unknown as typeof window.api
  render(
    <I18nextProvider i18n={i18n}>
      <AlertToastSetting />
    </I18nextProvider>,
  )
  return { setAlertToasts, box: screen.getByRole<HTMLInputElement>('checkbox') }
}

describe('AlertToastSetting', () => {
  it('shows the saved choice and applies a click at once', async () => {
    const { box, setAlertToasts } = await setup()
    expect(box.disabled).toBe(true)
    await waitFor(() => expect(box.checked).toBe(true))
    expect(box.disabled).toBe(false)
    expect(screen.getByText('Hiện thông báo Windows')).toBeTruthy()
    expect(box.getAttribute('aria-describedby')).toBe(
      screen.getByText(/Khi proxy lỗi/).getAttribute('id'),
    )
    await userEvent.click(box)
    expect(setAlertToasts).toHaveBeenCalledWith(false)
    await waitFor(() => expect(box.checked).toBe(false))
  })

  it('keeps the old choice and says so when saving fails', async () => {
    const { box } = await setup({ set: () => Promise.reject(new Error('x')) })
    await waitFor(() => expect(box.checked).toBe(true))
    await userEvent.click(box)
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Chưa lưu được cài đặt thông báo. Thử lại.',
    )
    expect(box.checked).toBe(true)
  })
})
