import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { CookieRecord } from '../../../shared/types'
import { initI18n } from '../i18n'
import { createMockApi } from '../test-api'
import { CookieDialog } from './CookieDialog'

// Task 4 của docs/plans/nhap-tai-khoan.md: hộp Cookie mở từ bảng tài khoản (tab có thể chưa mở).
const cookie: CookieRecord = {
  name: 'c_user',
  value: '42',
  domain: '.facebook.com',
  hostOnly: false,
  path: '/',
  secure: true,
  httpOnly: true,
  sameSite: 'lax',
  session: true,
}

async function setup(onReloadTab?: () => void) {
  window.api = createMockApi({ listCookies: vi.fn().mockResolvedValue([cookie]) })
  const i18n = await initI18n()
  render(
    <I18nextProvider i18n={i18n}>
      <CookieDialog
        accountId={7}
        accountName="#7 (Shop A)"
        pageUrl=""
        pages={[]}
        activePageId={0}
        onClose={vi.fn()}
        {...(onReloadTab ? { onReloadTab } : {})}
      />
    </I18nextProvider>,
  )
  await screen.findByText('c_user')
  return userEvent.setup()
}

describe('CookieDialog opened from the accounts table', () => {
  it('shows every cookie when no page is open', async () => {
    await setup()
    expect(screen.getByText('42')).toBeTruthy()
  })

  it('offers "Tải lại tab" when the account tab is open', async () => {
    const onReloadTab = vi.fn()
    const user = await setup(onReloadTab)
    await user.click(screen.getByRole('button', { name: 'Tải lại tab' }))
    expect(onReloadTab).toHaveBeenCalled()
  })

  it('has no reload button when the tab is not open', async () => {
    await setup()
    expect(screen.queryByRole('button', { name: 'Tải lại tab' })).toBeNull()
  })
})
