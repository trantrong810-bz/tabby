import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { AppBehavior, AppBehaviorPatch } from '../../../shared/types'
import { initI18n } from '../i18n'
import { createMockApi } from '../test-api'
import { BackgroundSetting } from './BackgroundSetting'

const start: AppBehavior = {
  closeToTray: true,
  startWithWindows: false,
  startupMode: 'continue',
  startupAccounts: [],
}

async function setup(fail = false) {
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
  return { setAppBehavior, tray: screen.getByRole<HTMLInputElement>('checkbox') }
}

const described = (box: HTMLElement) =>
  document.getElementById(box.getAttribute('aria-describedby')!)!.textContent

describe('BackgroundSetting', () => {
  it('shows the choice and applies a click at once', async () => {
    const { tray, setAppBehavior } = await setup()
    expect(tray.disabled).toBe(true)
    await waitFor(() => expect(tray.checked).toBe(true))
    expect(screen.getByLabelText('Bấm X thì thu xuống khay hệ thống')).toBe(tray)
    expect(described(tray)).toMatch(/vẫn nhận tin nhắn/)
    await userEvent.click(tray)
    expect(setAppBehavior).toHaveBeenLastCalledWith({ closeToTray: false })
    await waitFor(() => expect(tray.checked).toBe(false))
  })

  it('keeps the old choice and says so when saving fails', async () => {
    const { tray } = await setup(true)
    await waitFor(() => expect(tray.checked).toBe(true))
    await userEvent.click(tray)
    expect((await screen.findByRole('alert')).textContent).toBe('Chưa lưu được cài đặt. Thử lại.')
    expect(tray.checked).toBe(true)
  })
})
