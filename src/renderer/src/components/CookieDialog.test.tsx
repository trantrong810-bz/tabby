import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { CookieRecord } from '../../../shared/types'
import { initI18n } from '../i18n'
import { createMockApi } from '../test-api'
import { CookieDialog } from './CookieDialog'

const rec = (patch: Partial<CookieRecord>): CookieRecord => ({
  name: 'c_user',
  value: '42',
  domain: '.facebook.com',
  hostOnly: false,
  path: '/',
  secure: true,
  httpOnly: true,
  sameSite: 'no_restriction',
  session: false,
  expirationDate: 1800000000,
  ...patch,
})

const cookies = [
  rec({}),
  rec({ name: 'xs', value: 'secret-xs' }),
  rec({ name: 'sb', value: 'm', domain: '.messenger.com' }),
  rec({ name: 'NID', value: 'g', domain: '.google.com' }),
]

const pages = [
  { id: 1, title: 'Facebook', url: 'https://m.facebook.com/home' },
  { id: 2, title: 'Messenger', url: 'https://www.messenger.com/t/1' },
  { id: 3, title: 'Facebook 2', url: 'https://www.facebook.com/groups' },
]

async function setup() {
  window.api = createMockApi({
    listCookies: vi.fn().mockResolvedValue(cookies),
    importCookiesText: vi.fn().mockResolvedValue({ imported: 2, failed: 1 }),
    exportCookiesText: vi.fn().mockResolvedValue(2),
    exportCookiesFile: vi.fn().mockResolvedValue(2),
  })
  const i18n = await initI18n()
  const onClose = vi.fn()
  render(
    <I18nextProvider i18n={i18n}>
      <CookieDialog
        accountId={7}
        accountName="#7 (Shop A)"
        pageUrl="https://m.facebook.com/home"
        pages={pages}
        activePageId={1}
        onClose={onClose}
      />
    </I18nextProvider>,
  )
  await screen.findByText('xs')
  return { onClose, user: userEvent.setup() }
}

const picker = () => screen.getByRole('button', { name: /^Lọc theo trang/ })
const option = (name: string) =>
  screen.getByRole('menuitemcheckbox', {
    name: (n) => n.replace(/\s+/g, ' ').startsWith(name),
  })
const rowOf = (name: string) => screen.getByText(name).closest('tr')!

describe('CookieDialog', () => {
  it('shows the cookies of the page being viewed, with no domain text box', async () => {
    await setup()
    expect(window.api.listCookies).toHaveBeenCalledWith(7)
    expect(screen.queryByRole('searchbox')).toBeNull()
    expect(picker().textContent).toContain('Facebook - facebook.com')
    expect(screen.queryByText('NID')).toBeNull()
    expect(screen.queryByText('sb')).toBeNull()
    expect(within(rowOf('xs')).getByText('secret-xs')).toBeTruthy()
  })

  it('picks several pages from a list that floats over the table, each with its count', async () => {
    const { user } = await setup()
    await user.click(picker())
    const menu = screen.getByRole('menu', { name: 'Lọc theo trang' })
    expect(option('Tất cả cookie').textContent).toContain('4')
    expect(option('Facebook - facebook.com').getAttribute('aria-checked')).toBe('true')
    expect(option('Messenger').textContent).toContain('1')
    await user.click(option('Messenger'))
    expect(screen.getByText('sb')).toBeTruthy()
    expect(picker().textContent).toContain('+1 trang')
    expect(option('Tất cả trang đang mở').getAttribute('aria-checked')).toBe('mixed')
    await user.click(option('Tất cả trang đang mở'))
    expect(option('Facebook 2').getAttribute('aria-checked')).toBe('true')
    expect(screen.queryByText('NID')).toBeNull()
    await user.click(option('Tất cả cookie'))
    expect(screen.getByText('NID')).toBeTruthy()
    expect(picker().textContent).toContain('Tất cả cookie')
    expect(menu.classList.contains('cookie-picker-menu')).toBe(true)
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu', { name: 'Lọc theo trang' })).toBeNull()
    expect(screen.getByRole('dialog')).toBeTruthy()
  })

  it('edits a cookie and sends the old one so it can be replaced', async () => {
    const { user } = await setup()
    await user.click(within(rowOf('xs')).getByRole('button', { name: 'Sửa' }))
    const value = screen.getByLabelText('Giá trị')
    await user.clear(value)
    await user.type(value, 'new-value')
    await user.click(screen.getByRole('button', { name: 'Lưu' }))
    await waitFor(() =>
      expect(window.api.saveCookie).toHaveBeenCalledWith(
        7,
        expect.objectContaining({ name: 'xs', value: 'new-value', domain: '.facebook.com' }),
        { name: 'xs', domain: '.facebook.com', path: '/', secure: true },
      ),
    )
    expect(vi.mocked(window.api.listCookies).mock.calls.length).toBeGreaterThan(1)
  })

  it('adds a new cookie for the site being viewed', async () => {
    const { user } = await setup()
    await user.click(screen.getByRole('button', { name: 'Thêm cookie' }))
    expect(screen.getByLabelText('Tên miền')).toHaveProperty('value', 'm.facebook.com')
    await user.type(screen.getByLabelText('Tên'), 'lang')
    await user.type(screen.getByLabelText('Giá trị'), 'vi')
    await user.click(screen.getByRole('button', { name: 'Lưu' }))
    await waitFor(() =>
      expect(window.api.saveCookie).toHaveBeenCalledWith(
        7,
        expect.objectContaining({
          name: 'lang',
          value: 'vi',
          domain: 'm.facebook.com',
          session: true,
        }),
        null,
      ),
    )
  })

  it('tells when the cookie cannot be saved', async () => {
    const { user } = await setup()
    vi.mocked(window.api.saveCookie).mockRejectedValueOnce(new Error('name: bad'))
    await user.click(screen.getByRole('button', { name: 'Thêm cookie' }))
    await user.type(screen.getByLabelText('Tên'), 'x')
    await user.click(screen.getByRole('button', { name: 'Lưu' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Không lưu được cookie')
  })

  it('asks a second time before deleting a cookie', async () => {
    const { user } = await setup()
    await user.click(within(rowOf('xs')).getByRole('button', { name: 'Xóa' }))
    expect(window.api.removeCookie).not.toHaveBeenCalled()
    await user.click(within(rowOf('xs')).getByRole('button', { name: 'Xóa thật' }))
    await waitFor(() =>
      expect(window.api.removeCookie).toHaveBeenCalledWith(7, {
        name: 'xs',
        domain: '.facebook.com',
        path: '/',
        secure: true,
      }),
    )
  })

  it('imports pasted cookies and tells how many went in', async () => {
    const { user } = await setup()
    await user.click(screen.getByRole('button', { name: 'Nhập' }))
    await user.click(screen.getByLabelText('Dán cookie (JSON hoặc cookies.txt)'))
    await user.paste('[{"name":"a","value":"1","domain":"x.com"}]')
    await user.click(screen.getByRole('button', { name: 'Nhập cookie' }))
    await waitFor(() =>
      expect(window.api.importCookiesText).toHaveBeenCalledWith(
        7,
        '[{"name":"a","value":"1","domain":"x.com"}]',
      ),
    )
    expect((await screen.findByRole('status')).textContent).toBe('Đã nhập 2 cookie, 1 cookie lỗi.')
  })

  it('imports from a file', async () => {
    const { user } = await setup()
    await user.click(screen.getByRole('button', { name: 'Nhập' }))
    await user.click(screen.getByRole('button', { name: 'Chọn file…' }))
    expect(window.api.importCookiesFile).toHaveBeenCalledWith(7)
  })

  it('exports the filtered cookies to the clipboard or a file', async () => {
    const { user } = await setup()
    await user.click(screen.getByRole('button', { name: 'Xuất' }))
    await user.click(screen.getByRole('menuitem', { name: 'Chép JSON' }))
    expect(window.api.exportCookiesText).toHaveBeenCalledWith(7, ['facebook.com'], 'json')
    expect((await screen.findByRole('status')).textContent).toBe('Đã chép 2 cookie.')
    await user.click(screen.getByRole('button', { name: 'Xuất' }))
    await user.click(screen.getByRole('menuitem', { name: 'Lưu file cookies.txt…' }))
    expect(window.api.exportCookiesFile).toHaveBeenCalledWith(7, ['facebook.com'], 'netscape')
  })

  it('exports every cookie when "Tất cả cookie" is picked', async () => {
    const { user } = await setup()
    await user.click(picker())
    await user.click(option('Tất cả cookie'))
    await user.click(screen.getByRole('button', { name: 'Xuất' }))
    await user.click(screen.getByRole('menuitem', { name: 'Chép cookies.txt' }))
    expect(window.api.exportCookiesText).toHaveBeenCalledWith(7, null, 'netscape')
  })
})
