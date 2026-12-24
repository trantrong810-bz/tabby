import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { AiTabActivity } from '../../../shared/types'
import { initI18n } from '../i18n'
import { aiTab } from '../test-ai'
import { AiPill } from './AiPill'

async function setup(tab: AiTabActivity) {
  const i18n = await initI18n()
  const handlers = { onStop: vi.fn(), onResume: vi.fn() }
  const { container } = render(
    <I18nextProvider i18n={i18n}>
      <AiPill tab={tab} {...handlers} />
    </I18nextProvider>,
  )
  return { ...handlers, container, user: userEvent.setup() }
}

describe('AiPill', () => {
  it('says that the AI controls the page and what it does, and stops it', async () => {
    const { user, onStop, container } = await setup(aiTab())
    expect(container.querySelector('.ai-pill')!.classList.contains('control')).toBe(true)
    expect(screen.getByRole('status').textContent).toContain(
      'AI đang điều khiểnĐang gõ vào ô “Mô tả video”',
    )
    await user.click(screen.getByRole('button', { name: 'Dừng AI' }))
    expect(onStop).toHaveBeenCalledOnce()
  })

  it('tells reading apart', async () => {
    const { container } = await setup(aiTab({ kind: 'view', action: 'read' }))
    expect(container.querySelector('.ai-pill')!.classList.contains('view')).toBe(true)
    expect(screen.getByRole('status').textContent).toContain('AI đang xemĐang đọc nội dung trang')
  })

  it('offers to let the AI continue once stopped', async () => {
    const { user, onResume, container } = await setup(aiTab({ stopped: true }))
    expect(container.querySelector('.ai-pill-action')).toBeNull()
    expect(screen.getByText('Đã dừng AI ở tab này')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Cho AI tiếp tục' }))
    expect(onResume).toHaveBeenCalledOnce()
  })
})
