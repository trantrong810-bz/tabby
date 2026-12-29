import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { SaveCheck } from '../../../shared/types'
import { initI18n } from '../i18n'
import { makeAccount } from '../test-accounts'
import { SaveQuestionDialog, type SaveQuestionDialogProps } from './SaveQuestionDialog'

const check: SaveCheck = { signIn: 'in', existing: null, move: 'no' }
const existing = (open: boolean): SaveCheck => ({ ...check, existing: { accountId: 1, open } })
const account = makeAccount(1, { nickname: 'Shop A' })

async function setup(props: Partial<SaveQuestionDialogProps>) {
  const i18n = await initI18n()
  const onAnswer = vi.fn()
  const onCancel = vi.fn()
  render(
    <I18nextProvider i18n={i18n}>
      <SaveQuestionDialog
        step="askSignIn"
        check={check}
        type={{ name: 'Facebook', icon: null, autoIcon: null }}
        account={null}
        busy={false}
        failed={false}
        onAnswer={onAnswer}
        onCancel={onCancel}
        {...props}
      />
    </I18nextProvider>,
  )
  return { onAnswer, onCancel, user: userEvent.setup() }
}
/** Nút ở chân hộp, theo thứ tự. */
const buttons = () =>
  [...document.querySelectorAll('.dialog-footer button')].map((b) => b.textContent)
const press = (name: string) => screen.getByRole('button', { name })

describe('SaveQuestionDialog', () => {
  it('says the page is signed out, with the type icon before its name, and only closes', async () => {
    const { user, onCancel, onAnswer } = await setup({ step: 'signedOut' })
    const dialog = screen.getByRole('dialog', { name: 'Chưa đăng nhập Facebook' })
    expect(dialog.querySelector('h2 .type-text .type-icon')).toBeTruthy()
    expect(dialog.textContent).toContain('Hãy đăng nhập ở trang này rồi bấm Lưu tài khoản.')
    expect(buttons()).toEqual(['Đóng'])
    await user.click(document.querySelector('.dialog-footer button')!)
    expect(onCancel).toHaveBeenCalledTimes(1)
    expect(onAnswer).not.toHaveBeenCalled()
  })

  it('asks whether to save a page that looks signed out', async () => {
    const { user, onAnswer, onCancel } = await setup({ step: 'askSignIn' })
    expect(screen.getByRole('dialog', { name: 'Có vẻ chưa đăng nhập' })).toBeTruthy()
    expect(buttons()).toEqual(['Hủy', 'Vẫn lưu'])
    await user.click(press('Vẫn lưu'))
    expect(onAnswer).toHaveBeenCalledExactlyOnceWith({ signIn: true })
    await user.click(press('Hủy'))
    expect(onCancel).toHaveBeenCalledTimes(1)
  })

  it('offers to update an account that is already saved', async () => {
    const { user, onAnswer } = await setup({ step: 'askExisting', check: existing(false), account })
    const dialog = screen.getByRole('dialog', { name: 'Tài khoản này đã có trong Tabby' })
    expect(dialog.textContent).toContain('Facebook này đã được lưu ở #1 (Shop A).')
    expect(dialog.querySelector('.type-text .type-icon')).toBeTruthy()
    expect(buttons()).toEqual(['Hủy', 'Lưu thành mới', 'Cập nhật #1'])
    await user.click(press('Cập nhật #1'))
    expect(onAnswer).toHaveBeenLastCalledWith({ account: 1 })
    await user.click(press('Lưu thành mới'))
    expect(onAnswer).toHaveBeenLastCalledWith({ account: 'new' })
  })

  it('says that updating an open account reloads its tabs', async () => {
    await setup({ step: 'askExisting', check: existing(true), account })
    expect(screen.getByRole('dialog').textContent).toContain(
      '#1 đang mở: cập nhật thì các tab của #1 sẽ tải lại.',
    )
    expect(buttons()).toEqual(['Hủy', 'Lưu thành mới', 'Cập nhật #1'])
  })

  it('says it goes to the open account when that is what was chosen', async () => {
    await setup({ step: 'askMove', check: existing(true), account, updating: true })
    expect(screen.getByRole('dialog').textContent).toContain('chuyển sang tab của #1 đang mở')
  })

  it('names the account by its number when it is not in the list yet', async () => {
    await setup({ step: 'askExisting', check: existing(false), account: null })
    expect(screen.getByRole('dialog').textContent).toContain('đã được lưu ở #1.')
  })

  it('warns before reopening the page as the account', async () => {
    const { user, onAnswer } = await setup({ step: 'askMove' })
    const dialog = screen.getByRole('dialog', { name: 'Lưu và mở lại trang này?' })
    expect(dialog.textContent).toContain('Tabby chỉ chép cookie')
    expect(buttons()).toEqual(['Hủy', 'Lưu và mở lại'])
    await user.click(press('Lưu và mở lại'))
    expect(onAnswer).toHaveBeenCalledExactlyOnceWith({ move: true })
  })

  it('locks the answers while saving and says when it failed', async () => {
    await setup({ step: 'askExisting', check: existing(false), account, busy: true, failed: true })
    expect(press('Cập nhật #1').hasAttribute('disabled')).toBe(true)
    expect(press('Cập nhật #1').getAttribute('aria-busy')).toBe('true')
    expect(press('Lưu thành mới').hasAttribute('disabled')).toBe(true)
    expect(press('Hủy').hasAttribute('disabled')).toBe(false)
    expect(screen.getByRole('alert').textContent).toContain('Chưa lưu được tài khoản. Thử lại.')
  })
})
