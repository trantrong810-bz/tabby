import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { CookieRecord } from '../../../shared/types'
import { initI18n } from '../i18n'
import { createMockApi } from '../test-api'
import { CookieDialog } from './CookieDialog'

// Hộp Cookie của một tài khoản (docs/plans/hop-cookie-chon-dong.md), cả hộp từ nguồn tới nút bấm.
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
const key = (name: string) => ({ name, domain: '.facebook.com', path: '/', secure: true })

const cookies = [
  rec({}),
  rec({ name: 'xs', value: 'secret-xs' }),
  rec({ name: 'sb', value: 'm', domain: '.messenger.com' }),
  rec({ name: 'NID', value: 'g', domain: '.google.com' }),
]
const pages = [
  { id: 1, title: 'Facebook', url: 'https://m.facebook.com/home' },
  { id: 2, title: 'Messenger', url: 'https://www.messenger.com/t/1' },
]

async function setup() {
  let stored = cookies
  window.api = createMockApi({
    listCookies: vi.fn(() => Promise.resolve(stored)),
    removeCookies: vi.fn((_id: number, keys: Array<{ name: string }>) => {
      stored = stored.filter((c) => !keys.some((k) => k.name === c.name))
      return Promise.resolve(keys.length)
    }),
    undoRemoveCookies: vi.fn(() => {
      const failed = 0
      const imported = cookies.length - stored.length
      stored = cookies
      return Promise.resolve({ imported, failed })
    }),
    importCookiesText: vi.fn().mockResolvedValue({ imported: 2, failed: 1 }),
    exportCookiesText: vi.fn().mockResolvedValue(2),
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

const box = () => screen.getByRole('searchbox', { name: 'Tìm cookie' })
const names = () =>
  screen
    .queryAllByRole('row')
    .flatMap((row) => row.querySelector('.cookie-name-text')?.textContent ?? [])
const footer = () =>
  screen
    .getByRole('dialog', { name: 'Cookie: #7 (Shop A)' })
    .querySelector<HTMLElement>('.dialog-footer')!
const footerButtons = () =>
  within(footer())
    .getAllByRole('button')
    .map((b) => b.textContent)
const bar = () => screen.getByRole('region', { name: 'Hàng đang chọn' })

describe('CookieDialog list', () => {
  it('shows the cookies of the page being viewed and the four buttons', async () => {
    await setup()
    expect(window.api.listCookies).toHaveBeenCalledWith(7)
    expect(document.activeElement).toBe(box())
    expect(names()).toEqual(['c_user', 'xs'])
    expect(footerButtons()).toEqual(['Thêm cookie', 'Nhập', 'Xuất', 'Đóng'])
    expect(bar().textContent).toContain('2 cookie')
  })

  it('exports the shown rows, or only the selected ones', async () => {
    const { user } = await setup()
    await user.click(within(footer()).getByRole('button', { name: 'Xuất' }))
    await user.click(screen.getByRole('menuitem', { name: 'Chép JSON' }))
    expect(window.api.exportCookiesText).toHaveBeenCalledWith(7, [key('c_user'), key('xs')], 'json')
    expect((await screen.findByRole('status')).textContent).toContain('Đã chép 2 cookie.')
    await user.click(screen.getByText('xs'))
    expect(footerButtons()).toContain('Xuất 1 cookie')
    await user.click(within(footer()).getByRole('button', { name: 'Xuất 1 cookie' }))
    await user.click(screen.getByRole('menuitem', { name: 'Lưu file cookies.txt…' }))
    expect(window.api.exportCookiesFile).toHaveBeenCalledWith(7, [key('xs')], 'netscape')
  })

  it('tells when the export fails', async () => {
    const { user } = await setup()
    vi.mocked(window.api.exportCookiesText).mockRejectedValueOnce(new Error('x'))
    await user.click(within(footer()).getByRole('button', { name: 'Xuất' }))
    await user.click(screen.getByRole('menuitem', { name: 'Chép dạng header' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Không xuất được cookie')
  })

  it('deletes the selected cookies at once, and undo brings them back', async () => {
    const { user } = await setup()
    await user.click(screen.getByText('c_user'))
    await user.keyboard('{Control>}a{/Control}{Delete}')
    expect(window.api.removeCookies).toHaveBeenCalledWith(7, [key('c_user'), key('xs')])
    expect(await screen.findByText('Đã xóa 2 cookie.')).toBeTruthy()
    expect(names()).toEqual([])
    expect(screen.queryByRole('region', { name: 'Hàng đang chọn' })).toBeNull()
    // Bảng không còn: bàn phím về ô tìm, không rơi ra ngoài hộp.
    expect(document.activeElement).toBe(box())
    await user.click(screen.getByRole('button', { name: 'Hoàn tác' }))
    expect(await screen.findByText('xs')).toBeTruthy()
    expect(screen.queryByText('Đã xóa 2 cookie.')).toBeNull()
    expect(document.activeElement).toBe(screen.getByRole('grid'))
  })

  it('tells when deleting fails and keeps the rows', async () => {
    const { user } = await setup()
    vi.mocked(window.api.removeCookies).mockRejectedValueOnce(new Error('x'))
    await user.click(screen.getByText('xs'))
    await user.keyboard('{Delete}')
    expect((await screen.findByRole('alert')).textContent).toContain('Không xóa được cookie')
    expect(names()).toEqual(['c_user', 'xs'])
  })

  it('drops selected rows that the search hides', async () => {
    const { user } = await setup()
    await user.click(screen.getByText('c_user'))
    await user.keyboard('{Control>}a{/Control}')
    expect(bar().textContent).toContain('Đã chọn 2')
    await user.type(box(), 'secret')
    expect(names()).toEqual(['xs'])
    expect(footerButtons()).toContain('Xuất 1 cookie')
    await user.clear(box())
    expect(bar().textContent).toContain('Đã chọn 1')
  })

  it('says when nothing matches and turns export off', async () => {
    const { user } = await setup()
    await user.type(box(), 'zzz')
    expect(screen.getByText('Không có cookie nào khớp.')).toBeTruthy()
    expect(within(footer()).getByRole('button', { name: 'Xuất' })).toHaveProperty('disabled', true)
    expect(screen.getAllByRole('button', { name: 'Xóa bộ lọc' }).length).toBeGreaterThan(0)
  })

  it('Esc clears the selection first, then closes', async () => {
    const { user, onClose } = await setup()
    const dialog = screen.getByRole('dialog', { name: 'Cookie: #7 (Shop A)' })
    await user.click(screen.getByText('xs'))
    act(() => void fireEvent(dialog, new Event('cancel', { cancelable: true })))
    expect(onClose).not.toHaveBeenCalled()
    expect(bar().textContent).toContain('2 cookie')
    act(() => void fireEvent(dialog, new Event('cancel', { cancelable: true })))
    expect(onClose).toHaveBeenCalledTimes(1)
  })

  it('has an empty state and an error state', async () => {
    window.api = createMockApi({ listCookies: vi.fn().mockResolvedValue([]) })
    const i18n = await initI18n()
    const view = (id: number) => (
      <I18nextProvider i18n={i18n}>
        <CookieDialog
          key={id}
          accountId={id}
          accountName="#1"
          pageUrl=""
          pages={[]}
          activePageId={0}
          onClose={vi.fn()}
        />
      </I18nextProvider>
    )
    const { rerender } = render(view(1))
    expect(await screen.findByText('Chưa có cookie nào')).toBeTruthy()
    vi.mocked(window.api.listCookies).mockRejectedValue(new Error('x'))
    rerender(view(2))
    expect((await screen.findByRole('alert')).textContent).toContain('Không đọc được cookie')
  })
})

describe('CookieDialog forms', () => {
  it('edits over the list, which keeps its search text', async () => {
    const { user, onClose } = await setup()
    await user.type(box(), 'xs')
    await user.dblClick(screen.getByText('xs'))
    const form = screen.getByRole('dialog', { name: 'Sửa cookie' })
    expect(form.parentElement!.closest('dialog')).toBeNull()
    const value = within(form).getByLabelText('Giá trị')
    await user.clear(value)
    await user.type(value, 'new')
    await user.click(within(form).getByRole('button', { name: 'Lưu' }))
    await waitFor(() =>
      expect(window.api.saveCookie).toHaveBeenCalledWith(
        7,
        expect.objectContaining({ name: 'xs', value: 'new', domain: '.facebook.com' }),
        key('xs'),
      ),
    )
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Sửa cookie' })).toBeNull())
    expect(screen.getByRole('status').textContent).toContain('Đã lưu cookie.')
    expect(vi.mocked(window.api.listCookies)).toHaveBeenCalledTimes(2)
    expect(box()).toHaveProperty('value', 'xs')
    expect(onClose).not.toHaveBeenCalled()
  })

  it('closes only the add form with its X button', async () => {
    const { user, onClose } = await setup()
    await user.click(screen.getByRole('button', { name: 'Thêm cookie' }))
    const form = screen.getByRole('dialog', { name: 'Thêm cookie' })
    expect(within(form).getByLabelText('Tên miền')).toHaveProperty('value', 'm.facebook.com')
    await user.click(within(form).getByRole('button', { name: 'Đóng' }))
    expect(screen.queryByRole('dialog', { name: 'Thêm cookie' })).toBeNull()
    expect(onClose).not.toHaveBeenCalled()
  })

  it('imports pasted cookies and tells how many went in', async () => {
    const { user } = await setup()
    await user.click(screen.getByRole('button', { name: 'Nhập' }))
    const form = screen.getByRole('dialog', { name: 'Nhập cookie' })
    await user.click(within(form).getByLabelText('Dán cookie (JSON hoặc cookies.txt)'))
    await user.paste('[]')
    await user.click(within(form).getByRole('button', { name: 'Nhập cookie' }))
    expect((await screen.findByRole('status')).textContent).toContain(
      'Đã nhập 2 cookie, 1 cookie lỗi.',
    )
    expect(screen.queryByRole('dialog', { name: 'Nhập cookie' })).toBeNull()
    expect(vi.mocked(window.api.listCookies)).toHaveBeenCalledTimes(2)
  })
})
