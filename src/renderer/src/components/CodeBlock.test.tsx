import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import { initI18n } from '../i18n'
import { CodeBlock } from './CodeBlock'

async function setup(props: Partial<Parameters<typeof CodeBlock>[0]> = {}) {
  const i18n = await initI18n()
  const onCopy = vi.fn(() => Promise.resolve())
  render(
    <I18nextProvider i18n={i18n}>
      <CodeBlock label="Claude Code" code="claude mcp add tabby" onCopy={onCopy} {...props} />
    </I18nextProvider>,
  )
  return { onCopy, user: userEvent.setup() }
}

describe('CodeBlock', () => {
  it('shows the code read-only with its label and a copy button inside the block', async () => {
    await setup()
    const block = screen.getByRole('figure', { name: 'Claude Code' })
    expect(block.querySelector('pre')?.textContent).toBe('claude mcp add tabby')
    expect(screen.queryByRole('textbox')).toBeNull()
    const copy = screen.getByRole('button', { name: 'Sao chép: Claude Code' })
    expect(block.contains(copy)).toBe(true)
  })

  it('copies the real text, says so, then goes back', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    try {
      const { onCopy, user } = await setup({ code: '••••', copyText: 'SECRET' })
      await user.click(screen.getByRole('button', { name: 'Sao chép: Claude Code' }))
      expect(onCopy).toHaveBeenCalledWith('SECRET')
      expect(screen.getByRole('status').textContent).toBe('Đã sao chép')
      expect(screen.getByRole('button', { name: 'Đã sao chép: Claude Code' })).toBeTruthy()
      await act(() => vi.advanceTimersByTimeAsync(2100))
      expect(screen.getByRole('button', { name: 'Sao chép: Claude Code' })).toBeTruthy()
      expect(screen.getByRole('status').textContent).toBe('')
    } finally {
      vi.useRealTimers()
    }
  })

  it('copies from the keyboard', async () => {
    const { onCopy, user } = await setup()
    await user.tab()
    await user.tab()
    expect(document.activeElement).toBe(
      screen.getByRole('button', { name: 'Sao chép: Claude Code' }),
    )
    await user.keyboard('{Enter}')
    expect(onCopy).toHaveBeenCalledWith('claude mcp add tabby')
  })
})
