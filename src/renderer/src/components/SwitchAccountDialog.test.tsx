import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import { initI18n } from '../i18n'
import { loadSwitchWarning, saveSwitchWarning } from '../switch-warning'
import { makeAccount } from '../test-accounts'
import { LanguageSwitcher } from './LanguageSwitcher'
import { SwitchAccountDialog } from './SwitchAccountDialog'

async function setup(subTabs = 3) {
  const i18n = await initI18n()
  const onConfirm = vi.fn()
  const onCancel = vi.fn()
  render(
    <I18nextProvider i18n={i18n}>
      <SwitchAccountDialog
        account={makeAccount(3, { nickname: 'Shop C' })}
        subTabs={subTabs}
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    </I18nextProvider>,
  )
  return { onConfirm, onCancel, user: userEvent.setup() }
}

describe('SwitchAccountDialog', () => {
  it('names the account and only says how many tabs close', async () => {
    await setup()
    const dialog = screen.getByRole('dialog', { name: 'Đổi sang #3 (Shop C)?' })
    expect([...dialog.querySelectorAll('p')].map((p) => p.textContent)).toEqual([
      '3 tab phụ sẽ bị đóng lại.',
    ])
  })

  it('confirms and keeps asking by default', async () => {
    const { user, onConfirm, onCancel } = await setup()
    await user.click(screen.getByRole('button', { name: 'Đổi tài khoản' }))
    expect(onConfirm).toHaveBeenCalledTimes(1)
    expect(onCancel).not.toHaveBeenCalled()
    expect(loadSwitchWarning(localStorage)).toBe(true)
  })

  it('stops asking only when the box is ticked and the switch is confirmed', async () => {
    const { user, onCancel } = await setup()
    await user.click(screen.getByRole('checkbox', { name: 'Không nhắc lại lần sau' }))
    await user.click(screen.getByRole('button', { name: 'Hủy' }))
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(loadSwitchWarning(localStorage)).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Đổi tài khoản' }))
    expect(loadSwitchWarning(localStorage)).toBe(false)
  })
})

describe('switch warning setting', () => {
  it('survives broken storage', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => {
        throw new Error('blocked')
      },
    } as unknown as Storage
    expect(loadSwitchWarning(broken)).toBe(true)
    expect(() => saveSwitchWarning(broken, false)).not.toThrow()
  })

  it('is a check box in general settings, saved at once', async () => {
    window.api = {
      getAlertToasts: () => Promise.resolve(true),
      getAppBehavior: () =>
        Promise.resolve({
          closeToTray: true,
          startWithWindows: false,
          startupMode: 'continue' as const,
          startupAccounts: [],
        }),
    } as unknown as typeof window.api
    saveSwitchWarning(localStorage, false)
    const i18n = await initI18n()
    render(
      <I18nextProvider i18n={i18n}>
        <LanguageSwitcher />
      </I18nextProvider>,
    )
    const user = userEvent.setup()
    const box = screen.getByRole<HTMLInputElement>('checkbox', {
      name: 'Hỏi trước khi đổi tài khoản nếu có tab phụ đang mở',
    })
    expect(box.checked).toBe(false)
    await user.click(box)
    expect(loadSwitchWarning(localStorage)).toBe(true)
  })
})
