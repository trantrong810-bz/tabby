import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { Account } from '../../../shared/types'
import { initI18n } from '../i18n'
import { makeAccount } from '../test-accounts'
import { UnsavedTabsDialog } from './UnsavedTabsDialog'

const page = (id: number, title: string, url: string) => ({
  id,
  home: id === 1,
  url,
  title,
  loading: false,
})

async function setup(switchTo: Account | null = null) {
  const i18n = await initI18n()
  const onConfirm = vi.fn()
  const onCancel = vi.fn()
  render(
    <I18nextProvider i18n={i18n}>
      <UnsavedTabsDialog
        pages={[
          page(1, 'Facebook', 'https://www.facebook.com/me'),
          page(2, '  ', 'https://muse.ai/a?b=1'),
          page(3, 'Lạ', 'hỏng'),
        ]}
        switchTo={switchTo}
        onConfirm={onConfirm}
        onCancel={onCancel}
      />
    </I18nextProvider>,
  )
  return { onConfirm, onCancel, user: userEvent.setup() }
}

describe('UnsavedTabsDialog', () => {
  it('lists the tabs by title and site before closing', async () => {
    const { user, onConfirm, onCancel } = await setup()
    const dialog = screen.getByRole('dialog', { name: 'Đóng trình duyệt khi chưa lưu tài khoản?' })
    expect(dialog.textContent).toContain('Đăng nhập ở các tab này sẽ mất:')
    expect(
      within(dialog)
        .getAllByRole('listitem')
        .map((li) => li.textContent),
    ).toEqual(['Facebook (www.facebook.com)', 'muse.ai', 'Lạ'])
    await user.click(screen.getByRole('button', { name: 'Đóng, không lưu' }))
    expect(onConfirm).toHaveBeenCalledTimes(1)
    expect(onCancel).not.toHaveBeenCalled()
  })

  it('names the account when switching', async () => {
    await setup(makeAccount(3, { nickname: 'Shop C' }))
    expect(
      screen.getByRole('dialog', { name: 'Đổi sang #3 (Shop C) khi chưa lưu tài khoản?' }),
    ).toBeTruthy()
    expect(
      screen.getByRole('button', { name: 'Đổi, không lưu' }).classList.contains('btn-danger'),
    ).toBe(true)
  })

  it('starts on Cancel so that Enter does not lose anything', async () => {
    const { user, onConfirm, onCancel } = await setup()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Hủy' }))
    await user.keyboard('{Enter}')
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onConfirm).not.toHaveBeenCalled()
  })
})
