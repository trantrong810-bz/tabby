import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { InfoTip } from './InfoTip'

function setup() {
  const onOuterClick = vi.fn()
  const onOuterKey = vi.fn()
  render(
    <div onClick={onOuterClick} onKeyDown={onOuterKey}>
      <InfoTip label="Về cột này" text="AI không đọc được mật khẩu." />
    </div>,
  )
  return {
    onOuterClick,
    onOuterKey,
    user: userEvent.setup(),
    button: screen.getByRole('button', { name: 'Về cột này' }),
  }
}

describe('InfoTip', () => {
  it('shows the text on hover and hides it when the mouse leaves', async () => {
    const { user, button } = setup()
    expect(screen.queryByRole('tooltip')).toBeNull()
    await user.hover(button)
    const tip = screen.getByRole('tooltip')
    expect(tip.textContent).toBe('AI không đọc được mật khẩu.')
    expect(button.getAttribute('aria-describedby')).toBe(tip.id)
    await user.unhover(button)
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it('shows the text on keyboard focus; Escape hides it without reaching the screen', async () => {
    const { user, button, onOuterKey } = setup()
    await user.tab()
    expect(document.activeElement).toBe(button)
    expect(screen.getByRole('tooltip')).toBeTruthy()
    onOuterKey.mockClear()
    fireEvent.keyDown(button, { key: 'Escape' })
    expect(screen.queryByRole('tooltip')).toBeNull()
    expect(onOuterKey).not.toHaveBeenCalled()
    fireEvent.keyDown(button, { key: 'Escape' })
    expect(onOuterKey).toHaveBeenCalledTimes(1)
  })

  it('stays after a click until any key or a click elsewhere', async () => {
    const { user, button, onOuterKey } = setup()
    await user.click(button)
    await user.unhover(button)
    expect(screen.getByRole('tooltip')).toBeTruthy()
    fireEvent.keyDown(button, { key: 'a' })
    expect(screen.queryByRole('tooltip')).toBeNull()
    expect(onOuterKey).toHaveBeenCalledTimes(1)
    await user.click(button)
    fireEvent.mouseDown(document.body)
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it('does not pass clicks to the column header (which would sort)', async () => {
    const { user, button, onOuterClick } = setup()
    await user.click(button)
    expect(screen.getByRole('tooltip')).toBeTruthy()
    expect(onOuterClick).not.toHaveBeenCalled()
  })
})
