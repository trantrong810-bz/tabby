import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { AiTabActivity } from '../../../shared/types'
import { initI18n } from '../i18n'
import { aiTab } from '../test-ai'
import { AiPanel } from './AiPanel'

const waiting = aiTab({ browserId: 3, name: '#3 (Video 3)', action: 'waitVideo', target: null })

async function setup(tabs: AiTabActivity[]) {
  const i18n = await initI18n()
  const handlers = {
    onStop: vi.fn(),
    onResume: vi.fn(),
    onStopAll: vi.fn(),
    onResumeAll: vi.fn(),
    onOpen: vi.fn(),
    onMove: vi.fn(),
  }
  render(
    <I18nextProvider i18n={i18n}>
      <AiPanel tabs={tabs} {...handlers} />
    </I18nextProvider>,
  )
  return { ...handlers, user: userEvent.setup(), panel: screen.getByRole('region') }
}

describe('AiPanel', () => {
  it('lists every tab the AI uses, opens one and stops one or all', async () => {
    const { user, onOpen, onStop, onStopAll } = await setup([aiTab(), waiting])
    expect(screen.getByRole('status').textContent).toContain('AI đang dùng 2 tab')
    const rows = screen.getAllByRole('listitem')
    expect(rows).toHaveLength(2)
    expect(rows[0]!.textContent).toContain('#1 (Video 1)')
    expect(rows[0]!.textContent).toContain('Đang gõ')
    expect(rows[0]!.textContent).not.toContain('Mô tả video')
    expect(rows[1]!.textContent).toContain('Đang chờ video xong')
    await user.click(within(rows[1]!).getByText('#3 (Video 3)'))
    expect(onOpen).toHaveBeenCalledWith(3)
    await user.click(screen.getByRole('button', { name: 'Dừng AI ở #1 (Video 1)' }))
    expect(onStop).toHaveBeenCalledWith(1)
    await user.click(screen.getByRole('button', { name: 'Dừng AI ở mọi tab' }))
    expect(onStopAll).toHaveBeenCalledOnce()
  })

  it('counts only running tabs and lets a stopped one continue', async () => {
    const { user, onResume, panel } = await setup([aiTab({ stopped: true }), waiting])
    expect(screen.getByRole('status').textContent).toContain('AI đang dùng 1 tab')
    expect(panel.classList.contains('stopped')).toBe(false)
    expect(screen.getAllByRole('listitem')[0]!.textContent).toContain('Đã dừng')
    await user.click(screen.getByRole('button', { name: 'Cho AI tiếp tục ở #1 (Video 1)' }))
    expect(onResume).toHaveBeenCalledWith(1)
  })

  it('turns grey when every tab is stopped', async () => {
    const { user, onResumeAll, panel } = await setup([
      aiTab({ stopped: true }),
      { ...waiting, stopped: true },
    ])
    expect(panel.classList.contains('stopped')).toBe(true)
    expect(screen.getByRole('status').textContent).toContain('Đã dừng AI ở 2 tab')
    await user.click(screen.getByRole('button', { name: 'Cho AI tiếp tục ở mọi tab' }))
    expect(onResumeAll).toHaveBeenCalledOnce()
  })

  it('collapses to the header and back', async () => {
    const { user, panel } = await setup([aiTab()])
    await user.click(screen.getByRole('button', { name: 'Thu nhỏ' }))
    expect(panel.classList.contains('collapsed')).toBe(true)
    expect(screen.queryByRole('list')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Dừng AI ở mọi tab' })).toBeNull()
    expect(screen.getByRole('status').textContent).toContain('AI đang dùng 1 tab')
    await user.click(screen.getByRole('button', { name: 'Mở rộng' }))
    expect(screen.getByRole('list')).toBeTruthy()
  })

  it('drags by the header, not by its button', async () => {
    const { onMove, panel } = await setup([aiTab()])
    const head = panel.querySelector('.ai-panel-head')!
    const at = (x: number, y: number) => ({ button: 0, pointerId: 1, screenX: x, screenY: y })
    fireEvent.pointerMove(head, at(5, 5))
    fireEvent.pointerDown(head, at(100, 100))
    fireEvent.pointerMove(head, at(90, 104))
    fireEvent.pointerMove(head, at(70, 104))
    fireEvent.pointerUp(head, at(70, 104))
    fireEvent.pointerMove(head, at(0, 0))
    expect(onMove.mock.calls).toEqual([
      [-10, 4],
      [-20, 0],
    ])
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Thu nhỏ' }), at(100, 100))
    fireEvent.pointerMove(head, at(90, 100))
    expect(onMove).toHaveBeenCalledTimes(2)
  })
})
