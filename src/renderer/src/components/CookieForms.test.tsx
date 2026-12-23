import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import type { ReactElement } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { CookieRecord } from '../../../shared/types'
import { initI18n } from '../i18n'
import { cookieItem } from '../test-cookies'
import { CookieFormDialog } from './CookieFormDialog'
import { CookieImportDialog } from './CookieImportDialog'

async function show(element: ReactElement) {
  const i18n = await initI18n()
  render(<I18nextProvider i18n={i18n}>{element}</I18nextProvider>)
  return userEvent.setup()
}

describe('CookieFormDialog', () => {
  it('starts a new cookie with the domain of the page being viewed', async () => {
    const onSave = vi.fn<(cookie: CookieRecord) => Promise<void>>().mockResolvedValue(undefined)
    const user = await show(
      <CookieFormDialog
        item={null}
        pageUrl="https://m.facebook.com/home"
        onSave={onSave}
        onClose={vi.fn()}
      />,
    )
    expect(screen.getByRole('dialog', { name: 'Thêm cookie' })).toBeTruthy()
    expect(screen.getByLabelText('Tên miền')).toHaveProperty('value', 'm.facebook.com')
    await user.type(screen.getByLabelText('Tên'), 'lang')
    await user.type(screen.getByLabelText('Giá trị'), 'vi')
    await user.click(screen.getByRole('button', { name: 'Lưu' }))
    expect(onSave).toHaveBeenCalledWith({
      name: 'lang',
      value: 'vi',
      domain: 'm.facebook.com',
      hostOnly: true,
      path: '/',
      secure: true,
      httpOnly: false,
      sameSite: 'lax',
      session: true,
    })
  })

  it('edits every field and keeps the domain dot for subdomains', async () => {
    const onSave = vi.fn<(cookie: CookieRecord) => Promise<void>>().mockResolvedValue(undefined)
    const item = cookieItem(3, { name: 'xs', session: false, expirationDate: 1800000000 })
    const user = await show(
      <CookieFormDialog item={item} pageUrl="" onSave={onSave} onClose={vi.fn()} />,
    )
    expect(screen.getByRole('dialog', { name: 'Sửa cookie' })).toBeTruthy()
    expect(screen.getByLabelText('Tên miền')).toHaveProperty('value', 'facebook.com')
    expect(screen.getByLabelText('Hết hạn')).toBeTruthy()
    await user.clear(screen.getByLabelText('Giá trị'))
    await user.type(screen.getByLabelText('Giá trị'), 'new')
    await user.click(screen.getByLabelText(/^HttpOnly/))
    await user.click(screen.getByRole('button', { name: 'Lưu' }))
    const sent = onSave.mock.calls[0]![0]
    expect(sent).toMatchObject({
      name: 'xs',
      value: 'new',
      domain: '.facebook.com',
      hostOnly: false,
      httpOnly: true,
      expirationDate: 1800000000,
    })
    expect(sent).not.toHaveProperty('id')
  })

  it('shows why a cookie from the file is wrong', async () => {
    const item = cookieItem(3, { name: 'bad name', error: 'name: is not a valid cookie name' })
    await show(<CookieFormDialog item={item} pageUrl="" onSave={vi.fn()} onClose={vi.fn()} />)
    expect(screen.getByRole('alert').textContent).toContain('Tên không hợp lệ')
  })

  it('stays open and tells when saving fails, and Cancel closes', async () => {
    const onClose = vi.fn()
    const onSave = vi.fn(() => Promise.reject(new Error('name: bad')))
    const user = await show(
      <CookieFormDialog item={null} pageUrl="" onSave={onSave} onClose={onClose} />,
    )
    await user.click(screen.getByRole('button', { name: 'Lưu' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Không lưu được cookie')
    expect(onClose).not.toHaveBeenCalled()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Lưu' })).toHaveProperty('disabled', false),
    )
    await user.click(screen.getByRole('button', { name: 'Hủy' }))
    expect(onClose).toHaveBeenCalledTimes(1)
  })
})

describe('CookieImportDialog', () => {
  const setup = async () => {
    const props = {
      onText: vi.fn(() => Promise.resolve({ imported: 2, failed: 1 })),
      onFile: vi.fn(() => Promise.resolve<{ imported: number; failed: number } | null>(null)),
      onDone: vi.fn(),
      onClose: vi.fn(),
    }
    return { props, user: await show(<CookieImportDialog {...props} />) }
  }

  it('imports pasted text and hands back the result', async () => {
    const { props, user } = await setup()
    const button = screen.getByRole('button', { name: 'Nhập cookie' })
    expect(button).toHaveProperty('disabled', true)
    await user.click(screen.getByLabelText('Dán cookie (JSON hoặc cookies.txt)'))
    await user.paste('[{"name":"a"}]')
    await user.click(button)
    expect(props.onText).toHaveBeenCalledWith('[{"name":"a"}]')
    await waitFor(() => expect(props.onDone).toHaveBeenCalledWith({ imported: 2, failed: 1 }))
  })

  it('stays open when the file dialog is canceled, and tells when the text cannot be read', async () => {
    const { props, user } = await setup()
    await user.click(screen.getByRole('button', { name: 'Chọn file…' }))
    expect(props.onFile).toHaveBeenCalled()
    expect(props.onDone).not.toHaveBeenCalled()
    props.onText.mockRejectedValueOnce(new Error('text: bad'))
    await user.click(screen.getByLabelText('Dán cookie (JSON hoặc cookies.txt)'))
    await user.paste('garbage')
    await user.click(screen.getByRole('button', { name: 'Nhập cookie' }))
    expect((await screen.findByRole('alert')).textContent).toContain('Không nhập được')
    expect(screen.getByLabelText('Dán cookie (JSON hoặc cookies.txt)')).toHaveProperty(
      'value',
      'garbage',
    )
  })
})
