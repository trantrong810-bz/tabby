import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import { initI18n } from './i18n'
import { LockOverlayApp } from './LockOverlayApp'
import { createMockApi, vaultStatus } from './test-api'

async function setup(state: 'pin' | 'unlocked' | 'locked') {
  window.api = createMockApi({
    getVaultStatus: vi.fn().mockResolvedValue(vaultStatus({ state })),
    unlockVault: vi.fn().mockResolvedValue(vaultStatus()),
  })
  const i18n = await initI18n()
  const view = render(
    <I18nextProvider i18n={i18n}>
      <LockOverlayApp />
    </I18nextProvider>,
  )
  return { ...view, user: userEvent.setup() }
}

describe('LockOverlayApp', () => {
  it('shows the PIN dialog over a light dim while temporarily locked, without blur', async () => {
    const { user } = await setup('pin')
    expect(await screen.findByRole('heading', { name: 'Nhập mã PIN' })).toBeTruthy()
    expect(screen.getByTestId('lock-dim')).toBeTruthy()
    expect(screen.queryByTestId('lock-backdrop')).toBeNull()
    expect(document.documentElement.classList.contains('lock-overlay')).toBe(true)
    await user.click(screen.getAllByLabelText(/^Mã PIN \d\/6$/)[0]!)
    await user.keyboard('123456')
    expect(window.api.unlockVault).toHaveBeenCalledWith('123456')
    await new Promise((r) => setTimeout(r, 400))
    expect(window.api.getLockSnapshot).not.toHaveBeenCalled()
  })

  it('draws nothing when not temporarily locked', async () => {
    const { container } = await setup('unlocked')
    await new Promise((r) => setTimeout(r, 20))
    expect(container.innerHTML).toBe('')
  })
})
