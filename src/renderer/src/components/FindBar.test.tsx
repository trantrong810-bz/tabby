import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { FindResult } from '../../../shared/types'
import { initI18n } from '../i18n'
import { FindBar } from './FindBar'

async function setup(result: FindResult | null = null) {
  const i18n = await initI18n()
  const onFind = vi.fn()
  const onClose = vi.fn()
  const ui = (r: FindResult | null, focusSignal: number) => (
    <I18nextProvider i18n={i18n}>
      <FindBar focusSignal={focusSignal} result={r} onFind={onFind} onClose={onClose} />
    </I18nextProvider>
  )
  const view = render(ui(result, 1))
  const update = (r: FindResult | null, focusSignal = 1): void => view.rerender(ui(r, focusSignal))
  const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'Tìm trong trang' })
  return { onFind, onClose, update, input, user: userEvent.setup() }
}

describe('FindBar', () => {
  it('takes the cursor when it opens and searches while typing', async () => {
    const { onFind, input, user } = await setup()
    expect(screen.getByRole('search')).toBeTruthy()
    expect(document.activeElement).toBe(input)
    await user.keyboard('an')
    expect(onFind.mock.calls).toEqual([
      ['a', true],
      ['an', true],
    ])
    await user.clear(input)
    expect(onFind).toHaveBeenLastCalledWith('', true)
  })

  it('goes to the next match with Enter and the previous one with Shift+Enter', async () => {
    const { onFind, input, user } = await setup()
    await user.keyboard('{Enter}')
    expect(onFind).not.toHaveBeenCalled()
    await user.keyboard('an')
    onFind.mockClear()
    await user.keyboard('{Enter}')
    expect(onFind).toHaveBeenLastCalledWith('an', true)
    await user.keyboard('{Shift>}{Enter}{/Shift}')
    expect(onFind).toHaveBeenLastCalledWith('an', false)
    onFind.mockClear()
    fireEvent.keyDown(input, { key: 'Enter', isComposing: true })
    expect(onFind).not.toHaveBeenCalled()
  })

  it('shows where it is among the matches', async () => {
    const { update, user } = await setup()
    const status = screen.getByRole('status')
    expect(status.textContent).toBe('')
    await user.keyboard('an')
    update({ matches: 12, active: 3 })
    expect(status.textContent).toBe('3/12')
    expect(status.className).toBe('find-count')
    update({ matches: 0, active: 0 })
    expect(status.textContent).toBe('Không thấy')
    expect(status.className).toBe('find-count none')
    update(null)
    expect(status.textContent).toBe('')
  })

  it('steps with the buttons and keeps the cursor in the box', async () => {
    const { onFind, update, input, user } = await setup()
    const next = screen.getByRole<HTMLButtonElement>('button', { name: 'Kết quả sau' })
    const previous = screen.getByRole<HTMLButtonElement>('button', { name: 'Kết quả trước' })
    expect(next.disabled && previous.disabled).toBe(true)
    await user.keyboard('an')
    update({ matches: 0, active: 0 })
    expect(next.disabled && previous.disabled).toBe(true)
    update({ matches: 2, active: 1 })
    await user.click(next)
    expect(onFind).toHaveBeenLastCalledWith('an', true)
    await user.click(previous)
    expect(onFind).toHaveBeenLastCalledWith('an', false)
    expect(document.activeElement).toBe(input)
  })

  it('selects the text again on another Ctrl+F', async () => {
    const { update, input, user } = await setup()
    await user.keyboard('an')
    input.blur()
    update(null, 2)
    expect(document.activeElement).toBe(input)
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, 2])
  })

  it('closes with Esc and the close button', async () => {
    const { onClose, user } = await setup()
    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledTimes(1)
    await user.click(screen.getByRole('button', { name: 'Đóng thanh tìm' }))
    expect(onClose).toHaveBeenCalledTimes(2)
  })
})
