import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { I18nextProvider } from 'react-i18next'
import type { i18n as I18n } from 'i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { initI18n } from '../i18n'
import { Field } from './Field'
import { PasswordInput, SAVED_DOTS } from './PasswordInput'

const changed = vi.fn()
let i18n: I18n

function Harness({
  initial,
  onReveal,
}: {
  initial: string | null
  onReveal?: () => Promise<string | null>
}) {
  const [value, setValue] = useState(initial)
  return (
    <I18nextProvider i18n={i18n}>
      <Field id="pw" label="Mật khẩu" error={null}>
        <PasswordInput
          value={value}
          maxLength={1000}
          onChange={(v) => {
            changed(v)
            setValue(v)
          }}
          {...(onReveal ? { onReveal } : {})}
        />
      </Field>
    </I18nextProvider>
  )
}

const input = () => screen.getByLabelText<HTMLInputElement>('Mật khẩu')
const eye = (name = 'Hiện mật khẩu') => screen.getByRole('button', { name })

describe('PasswordInput', () => {
  beforeEach(async () => {
    changed.mockClear()
    i18n = await initI18n()
  })

  it('masks what is typed; the eye shows and hides it', async () => {
    const user = userEvent.setup()
    render(<Harness initial="" />)
    await user.type(input(), 'p@ss')
    expect(input().type).toBe('password')
    expect(input().value).toBe('p@ss')
    await user.click(eye())
    expect(input().type).toBe('text')
    expect(eye('Ẩn mật khẩu').getAttribute('type')).toBe('button')
    await user.click(eye('Ẩn mật khẩu'))
    expect(input().type).toBe('password')
    expect(input().maxLength).toBe(1000)
    expect(input().className).toBe('input')
  })

  it('shows dots for a saved password and selects them on focus', async () => {
    const user = userEvent.setup()
    render(<Harness initial={null} />)
    expect(input().type).toBe('password')
    expect(input().value).toBe(SAVED_DOTS)
    await user.tab()
    expect(input().selectionStart).toBe(0)
    expect(input().selectionEnd).toBe(SAVED_DOTS.length)
    expect(changed).not.toHaveBeenCalled()
  })

  it('replaces the dots with what is typed', () => {
    render(<Harness initial={null} />)
    fireEvent.change(input(), { target: { value: `${SAVED_DOTS}mới` } })
    expect(changed).toHaveBeenCalledWith('mới')
    expect(input().value).toBe('mới')
  })

  it('clears the saved password when a dot is deleted', () => {
    render(<Harness initial={null} />)
    fireEvent.change(input(), { target: { value: SAVED_DOTS.slice(1) } })
    expect(changed).toHaveBeenCalledWith('')
    expect(input().value).toBe('')
  })

  it('fetches the saved password only when the eye is clicked, once', async () => {
    const user = userEvent.setup()
    const reveal = vi.fn().mockResolvedValue('đã lưu')
    render(<Harness initial={null} onReveal={reveal} />)
    expect(reveal).not.toHaveBeenCalled()
    await user.click(eye())
    expect(await screen.findByDisplayValue('đã lưu')).toBe(input())
    expect(input().type).toBe('text')
    // Chỉ xem thì không phải là sửa.
    expect(changed).not.toHaveBeenCalled()
    await user.click(eye('Ẩn mật khẩu'))
    expect(input().type).toBe('password')
    await user.click(eye())
    expect(input().value).toBe('đã lưu')
    expect(reveal).toHaveBeenCalledTimes(1)
    await user.type(input(), '!')
    expect(changed).toHaveBeenLastCalledWith('đã lưu!')
    expect(input().value).toBe('đã lưu!')
  })

  it('stays masked and says so when the password cannot be read', async () => {
    const user = userEvent.setup()
    render(<Harness initial={null} onReveal={() => Promise.reject(new Error('x'))} />)
    await user.click(eye())
    expect((await screen.findByRole('alert')).textContent).toMatch(/Không lấy được mật khẩu/)
    expect(input().type).toBe('password')
    expect(input().value).toBe(SAVED_DOTS)
  })

  it('ignores a late answer after the user typed a new password', async () => {
    let answer: (v: string) => void = () => undefined
    const user = userEvent.setup()
    render(<Harness initial={null} onReveal={() => new Promise((r) => (answer = r))} />)
    await user.click(eye())
    fireEvent.change(input(), { target: { value: `${SAVED_DOTS}a` } })
    await act(async () => {
      answer('cũ')
      await Promise.resolve()
    })
    expect(input().value).toBe('a')
    expect(input().type).toBe('password')
  })
})
