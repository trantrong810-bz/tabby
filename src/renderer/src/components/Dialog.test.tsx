import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import { initI18n } from '../i18n'
import { Dialog } from './Dialog'

async function renderDialog(props: Partial<Parameters<typeof Dialog>[0]> = {}) {
  const i18n = await initI18n()
  const onClose = vi.fn()
  render(
    <I18nextProvider i18n={i18n}>
      <Dialog
        title="Sửa tài khoản"
        onClose={onClose}
        footer={
          <>
            <button type="button">Hủy</button>
            <button type="submit">Lưu</button>
          </>
        }
        {...props}
      >
        <label>
          Tên
          <input />
        </label>
      </Dialog>
    </I18nextProvider>,
  )
  return { onClose }
}

describe('Dialog: header, body, footer', () => {
  it('header có tiêu đề và nút X đóng hộp thoại', async () => {
    const { onClose } = await renderDialog()
    const dialog = screen.getByRole('dialog', { hidden: true })
    const header = dialog.querySelector('.dialog-header')
    expect(header?.textContent).toContain('Sửa tài khoản')
    await userEvent.click(screen.getByRole('button', { name: 'Đóng', hidden: true }))
    expect(onClose).toHaveBeenCalledOnce()
  })

  it('nội dung nằm trong body, nút nằm trong footer, tách riêng nhau', async () => {
    await renderDialog()
    const dialog = screen.getByRole('dialog', { hidden: true })
    const body = dialog.querySelector('.dialog-body')
    const footer = dialog.querySelector('.dialog-footer')
    expect(body?.querySelector('input')).not.toBeNull()
    expect(footer?.textContent).toContain('Lưu')
    expect(body?.contains(footer ?? null)).toBe(false)
  })

  it('có onSubmit thì body và footer nằm trong một form, nút submit gửi form', async () => {
    const onSubmit = vi.fn((e: { preventDefault: () => void }) => e.preventDefault())
    await renderDialog({ onSubmit, bodyClassName: 'form' })
    const dialog = screen.getByRole('dialog', { hidden: true })
    const form = dialog.querySelector('form')
    expect(form?.querySelector('.dialog-body.form')).not.toBeNull()
    expect(form?.querySelector('.dialog-footer')).not.toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Lưu', hidden: true }))
    expect(onSubmit).toHaveBeenCalledOnce()
  })

  it('focus đầu tiên vào ô trong body, không vào nút X', async () => {
    await renderDialog()
    expect(document.activeElement?.tagName).toBe('INPUT')
  })

  it('không có ô nhập thì focus nút đầu tiên của footer', async () => {
    const i18n = await initI18n()
    render(
      <I18nextProvider i18n={i18n}>
        <Dialog title="Xóa?" onClose={() => undefined} footer={<button type="button">Hủy</button>}>
          <p>Chắc chưa?</p>
        </Dialog>
      </I18nextProvider>,
    )
    expect(document.activeElement?.textContent).toBe('Hủy')
  })

  it('không có footer thì không vẽ footer', async () => {
    await renderDialog({ footer: undefined })
    expect(document.querySelector('.dialog-footer')).toBeNull()
  })
})
