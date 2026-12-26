import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { AppBehavior, AppBehaviorPatch } from '../../../shared/types'
import { initI18n } from '../i18n'
import { createMockApi } from '../test-api'
import { BackgroundSetting } from './BackgroundSetting'

async function setup(start: AppBehavior, fail = false) {
  const i18n = await initI18n()
  let state = start
  const setAppBehavior = vi.fn((patch: AppBehaviorPatch) => {
    if (fail) return Promise.reject(new Error('x'))
    state = { ...state, ...patch }
    return Promise.resolve(state)
  })
  window.api = createMockApi({ getAppBehavior: () => Promise.resolve(start), setAppBehavior })
  render(
    <I18nextProvider i18n={i18n}>
      <BackgroundSetting />
    </I18nextProvider>,
  )
  const [tray, startup] = screen.getAllByRole<HTMLInputElement>('checkbox')
  return { setAppBehavior, tray: tray!, startup: startup! }
}

const described = (box: HTMLElement) =>
  document.getElementById(box.getAttribute('aria-describedby')!)!.textContent

describe('BackgroundSetting', () => {
  it('shows both choices and applies a click at once', async () => {
    const { tray, startup, setAppBehavior } = await setup({
      closeToTray: true,
      startWithWindows: false,
    })
    expect(tray.disabled && startup.disabled).toBe(true)
    await waitFor(() => expect(tray.checked).toBe(true))
    expect(startup.checked).toBe(false)
    expect(screen.getByLabelText('Bấm X thì thu xuống khay hệ thống')).toBe(tray)
    expect(screen.getByLabelText('Tự chạy cùng Windows')).toBe(startup)
    expect(described(tray)).toMatch(/vẫn nhận tin nhắn/)
    expect(described(startup)).toMatch(/không bật cửa sổ/)
    await userEvent.click(startup)
    expect(setAppBehavior).toHaveBeenLastCalledWith({ startWithWindows: true })
    await waitFor(() => expect(startup.checked).toBe(true))
    await userEvent.click(tray)
    expect(setAppBehavior).toHaveBeenLastCalledWith({ closeToTray: false })
    await waitFor(() => expect(tray.checked).toBe(false))
  })

  it('keeps the old choice and says so when saving fails', async () => {
    const { tray } = await setup({ closeToTray: true, startWithWindows: false }, true)
    await waitFor(() => expect(tray.checked).toBe(true))
    await userEvent.click(tray)
    expect((await screen.findByRole('alert')).textContent).toBe('Chưa lưu được cài đặt. Thử lại.')
    expect(tray.checked).toBe(true)
  })

  it('explains why starting with Windows is not available', async () => {
    const { tray, startup } = await setup({ closeToTray: true, startWithWindows: null })
    await waitFor(() => expect(tray.disabled).toBe(false))
    expect(startup.disabled).toBe(true)
    expect(startup.checked).toBe(false)
    expect(described(startup)).toBe('Chỉ dùng được ở bản đã cài đặt.')
  })
})
