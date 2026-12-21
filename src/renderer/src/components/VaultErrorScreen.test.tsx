import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import { initI18n } from '../i18n'
import { createMockApi, vaultStatus } from '../test-api'
import { VaultErrorScreen } from './VaultErrorScreen'

describe('VaultErrorScreen', () => {
  it('explains the problem and starts over only after confirming', async () => {
    const fresh = vaultStatus({ pinEnabled: false })
    window.api = createMockApi({ resetVault: vi.fn().mockResolvedValue(fresh) })
    const i18n = await initI18n()
    const onStatus = vi.fn()
    render(
      <I18nextProvider i18n={i18n}>
        <VaultErrorScreen onStatus={onStatus} />
      </I18nextProvider>,
    )
    const user = userEvent.setup()
    expect(screen.getByRole('heading', { name: 'Không mở được dữ liệu đã lưu' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Bắt đầu lại' }))
    expect(window.api.resetVault).not.toHaveBeenCalled()
    const dialog = screen.getByRole('dialog', { name: 'Xóa mật khẩu đã lưu?' })
    await user.click(within(dialog).getByRole('button', { name: 'Bắt đầu lại' }))
    expect(window.api.resetVault).toHaveBeenCalledOnce()
    expect(onStatus).toHaveBeenCalledWith(fresh)
  })
})
