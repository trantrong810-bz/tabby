import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import { EMPTY_COOKIE_FILTER, type CookieFilter } from '../cookie-list'
import { initI18n } from '../i18n'
import { cookieItem } from '../test-cookies'
import { CookieToolbar, type CookieToolbarProps } from './CookieToolbar'

const items = [
  cookieItem(1),
  cookieItem(2, { session: false, expirationDate: 1.8e9 }),
  cookieItem(3, { domain: '.google.com', error: 'name: bad' }),
]
const pages = [
  { id: 10, title: 'Facebook', site: 'facebook.com' },
  { id: 11, title: '', site: 'google.com' },
]

/** Bộ lọc mới nhất mà thanh gửi ra. */
const onFilter = vi.fn<(next: CookieFilter) => void>()
const current = () => onFilter.mock.lastCall![0]
function Host(props: Partial<CookieToolbarProps>) {
  const [filter, setFilter] = useState<CookieFilter>({
    ...EMPTY_COOKIE_FILTER,
    pages: new Set(props.pages?.length === 0 ? [] : [10]),
  })
  return (
    <CookieToolbar
      items={items}
      filter={filter}
      onFilter={(next) => {
        onFilter(next)
        setFilter(next)
      }}
      pages={pages}
      {...props}
    />
  )
}

async function setup(props: Partial<CookieToolbarProps> = {}) {
  const i18n = await initI18n()
  render(
    <I18nextProvider i18n={i18n}>
      <Host {...props} />
    </I18nextProvider>,
  )
  return userEvent.setup()
}

const box = () => screen.getByRole('searchbox', { name: 'Tìm cookie' })
const button = () => screen.getByRole('button', { name: 'Lọc cookie' })
const panel = () => screen.getByRole('group', { name: 'Lọc cookie' })
const chips = (group: string) =>
  within(within(panel()).getByRole('group', { name: group }))
    .getAllByRole('button')
    .map((b) => b.textContent)

describe('CookieToolbar', () => {
  it('starts with the search box, and Esc clears the text before anything else', async () => {
    const user = await setup()
    expect(box().closest('.cookie-toolbar')!.firstElementChild).toBe(box())
    await user.type(box(), 'xs')
    expect(current().text).toBe('xs')
    const press = () => {
      const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })
      box().dispatchEvent(event)
      return event.defaultPrevented
    }
    expect(press()).toBe(true)
    await screen.findByDisplayValue('')
    expect(current().text).toBe('')
    expect(press()).toBe(false)
  })

  it('has chips with counts for pages, domains and expiry', async () => {
    const user = await setup()
    expect(button().getAttribute('aria-expanded')).toBe('false')
    await user.click(button())
    expect(chips('Trang đang mở')).toEqual(['Facebook 2', 'google.com 1'])
    expect(chips('Tên miền')).toEqual(['facebook.com 2', 'google.com 1'])
    expect(chips('Thời hạn')).toEqual(['Phiên 2', 'Có ngày hết hạn 1'])
    expect(within(panel()).queryByRole('group', { name: 'Kiểm tra' })).toBeNull()
    await user.click(within(panel()).getByRole('button', { name: 'Phiên 2' }))
    expect([...current().expiry]).toEqual(['session'])
  })

  it('has valid / error chips for a row being imported, and no page group without pages', async () => {
    const user = await setup({ pages: [], validity: true })
    expect(screen.queryByRole('list', { name: 'Bộ lọc đang dùng' })).toBeNull()
    await user.click(button())
    expect(within(panel()).queryByRole('group', { name: 'Trang đang mở' })).toBeNull()
    expect(chips('Kiểm tra')).toEqual(['Hợp lệ 2', 'Lỗi 1'])
  })

  it('shows picked chips under the search box, removes one or all, keeping the text', async () => {
    const user = await setup()
    await user.type(box(), 'c')
    await user.click(button())
    const domains = within(panel()).getByRole('group', { name: 'Tên miền' })
    await user.click(within(domains).getByRole('button', { name: 'google.com 1' }))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('group', { name: 'Lọc cookie' })).toBeNull()
    expect(screen.getByText('Trang: Facebook')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: /Trang: Facebook/ }))
    expect(current().pages.size).toBe(0)
    await user.click(screen.getByRole('button', { name: 'Xóa bộ lọc' }))
    expect(current()).toMatchObject({ text: 'c' })
    expect(current().pages.size + current().domains.size).toBe(0)
    expect(screen.queryByRole('button', { name: 'Xóa bộ lọc' })).toBeNull()
  })

  it('closes the panel on a click outside', async () => {
    const user = await setup()
    await user.click(button())
    await user.click(box())
    expect(screen.queryByRole('group', { name: 'Lọc cookie' })).toBeNull()
  })
})
