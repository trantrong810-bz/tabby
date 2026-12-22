import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { CookieRecord } from '../../../shared/types'
import { initI18n } from '../i18n'
import { createMockApi } from '../test-api'
import { CookieDialog } from './CookieDialog'

// Task 2 của docs/plans/loc-co-khong-tim-cookie.md: ô tìm trong hộp Cookie.
const rec = (patch: Partial<CookieRecord>): CookieRecord => ({
  name: 'c_user',
  value: '42',
  domain: '.facebook.com',
  hostOnly: false,
  path: '/',
  secure: true,
  httpOnly: true,
  sameSite: 'lax',
  session: true,
  ...patch,
})

async function setup() {
  window.api = createMockApi({
    listCookies: vi
      .fn()
      .mockResolvedValue([
        rec({}),
        rec({ name: 'xs', value: 'Secret-9' }),
        rec({ name: 'NID', value: 'secret-g', domain: '.google.com' }),
      ]),
    exportCookiesText: vi.fn().mockResolvedValue(1),
    exportCookiesFile: vi.fn().mockResolvedValue(1),
  })
  const i18n = await initI18n()
  const onClose = vi.fn()
  render(
    <I18nextProvider i18n={i18n}>
      <CookieDialog
        accountId={7}
        accountName="#7 (Shop A)"
        pageUrl="https://m.facebook.com/home"
        pages={[{ id: 1, title: 'Facebook', url: 'https://m.facebook.com/home' }]}
        activePageId={1}
        onClose={onClose}
      />
    </I18nextProvider>,
  )
  await screen.findByText('xs')
  return { onClose, user: userEvent.setup() }
}

const box = () => screen.getByRole('searchbox', { name: 'Tìm cookie' })
const names = () =>
  screen
    .queryAllByRole('row')
    .flatMap((row) => row.querySelector('.cookie-name')?.textContent ?? [])
const showAllCookies = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: /^Lọc theo trang/ }))
  await user.click(screen.getByRole('menuitemcheckbox', { name: /^Tất cả cookie/ }))
  await user.keyboard('{Escape}')
}

describe('CookieDialog search', () => {
  it('is the first control of the box and is focused when the box opens', async () => {
    await setup()
    const toolbar = box().closest('.cookie-toolbar')!
    expect(toolbar.firstElementChild).toBe(box())
    expect(document.activeElement).toBe(box())
  })

  it('filters while typing, by name, value and domain', async () => {
    const { user } = await setup()
    await user.type(box(), 'C_US')
    expect(names()).toEqual(['c_user'])
    expect(screen.getByText('1 cookie')).toBeTruthy()
    await user.clear(box())
    await user.type(box(), 'secret')
    expect(names()).toEqual(['xs'])
    await user.clear(box())
    await user.type(box(), 'facebook')
    expect(names()).toEqual(['c_user', 'xs'])
  })

  it('combines with the page filter', async () => {
    const { user } = await setup()
    await user.type(box(), 'secret')
    await showAllCookies(user)
    expect(names().sort()).toEqual(['NID', 'xs'])
  })

  it('exports exactly the pages and the text being filtered', async () => {
    const { user } = await setup()
    await user.type(box(), ' secret ')
    await user.click(screen.getByRole('button', { name: 'Xuất' }))
    await user.click(screen.getByRole('menuitem', { name: 'Chép JSON' }))
    expect(window.api.exportCookiesText).toHaveBeenCalledWith(
      7,
      ['facebook.com'],
      'json',
      ' secret ',
    )
    await screen.findByRole('status')
    await user.click(screen.getByRole('button', { name: 'Xuất' }))
    await user.click(screen.getByRole('menuitem', { name: 'Lưu file JSON…' }))
    expect(window.api.exportCookiesFile).toHaveBeenCalledWith(
      7,
      ['facebook.com'],
      'json',
      ' secret ',
    )
  })

  it('says when nothing matches and turns export off', async () => {
    const { user } = await setup()
    await user.type(box(), 'zzz')
    expect(names()).toEqual([])
    expect(screen.getByText('Không có cookie nào khớp.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Xuất' })).toHaveProperty('disabled', true)
  })

  it('clears the text with Esc first and keeps the box open', async () => {
    const { user, onClose } = await setup()
    await user.type(box(), 'xs')
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    box().dispatchEvent(event)
    expect(event.defaultPrevented).toBe(true)
    expect(await screen.findByText('c_user')).toBeTruthy()
    expect(box()).toHaveProperty('value', '')
    expect(onClose).not.toHaveBeenCalled()
    const second = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
    box().dispatchEvent(second)
    expect(second.defaultPrevented).toBe(false)
  })

  it('keeps the text after editing a cookie', async () => {
    const { user } = await setup()
    await user.type(box(), 'xs')
    await user.click(
      within(screen.getByText('xs').closest('tr')!).getByRole('button', { name: 'Sửa' }),
    )
    await user.click(screen.getByRole('button', { name: 'Hủy' }))
    expect(box()).toHaveProperty('value', 'xs')
    expect(names()).toEqual(['xs'])
  })
})
