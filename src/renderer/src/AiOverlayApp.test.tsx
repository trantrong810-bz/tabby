import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { AiActivitySnapshot, AiOverlayPart } from '../../shared/types'
import { AiOverlayApp } from './AiOverlayApp'
import { initI18n, LANGUAGE_STORAGE_KEY } from './i18n'
import { aiTab } from './test-ai'
import { createMockApi } from './test-api'

let measure: (() => void)[] = []

beforeEach(() => {
  measure = []
  vi.stubGlobal(
    'ResizeObserver',
    class {
      constructor(cb: () => void) {
        measure.push(cb)
      }
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
})
afterEach(() => vi.unstubAllGlobals())

async function setup(part: AiOverlayPart, first: AiActivitySnapshot) {
  let emit: (s: AiActivitySnapshot) => void = () => undefined
  const api = createMockApi({
    getAiActivity: vi.fn().mockResolvedValue(first),
    onAiActivity: vi.fn((listener: (s: AiActivitySnapshot) => void) => {
      emit = listener
      return () => undefined
    }),
  })
  window.api = api
  const i18n = await initI18n()
  const view = render(
    <I18nextProvider i18n={i18n}>
      <AiOverlayApp part={part} />
    </I18nextProvider>,
  )
  await act(async () => {
    await Promise.resolve()
  })
  return { api, user: userEvent.setup(), emit: (s: AiActivitySnapshot) => act(() => emit(s)), view }
}

const both: AiActivitySnapshot = {
  tabs: [aiTab(), aiTab({ browserId: 3, name: '#3' })],
  shownId: 3,
}

describe('AiOverlayApp', () => {
  it('panel: follows main and sends stop, resume and go to', async () => {
    const { api, user, emit, view } = await setup('panel', both)
    expect(document.documentElement.classList.contains('ai-overlay')).toBe(true)
    await user.click(screen.getByRole('button', { name: 'Dừng AI ở #3' }))
    expect(api.stopAi).toHaveBeenCalledWith([3])
    await user.click(screen.getByRole('button', { name: 'Dừng AI ở mọi tab' }))
    expect(api.stopAi).toHaveBeenCalledWith(null)
    await user.click(screen.getByText('#1 (Video 1)'))
    expect(api.goToAiTab).toHaveBeenCalledWith(1)
    emit({ tabs: [aiTab({ stopped: true })], shownId: null })
    await user.click(screen.getByRole('button', { name: 'Cho AI tiếp tục ở #1 (Video 1)' }))
    expect(api.resumeAi).toHaveBeenCalledWith([1])
    await user.click(screen.getByRole('button', { name: 'Cho AI tiếp tục ở mọi tab' }))
    expect(api.resumeAi).toHaveBeenCalledWith(null)
    emit({ tabs: [], shownId: null })
    expect(screen.queryByRole('region')).toBeNull()
    view.unmount()
    expect(document.documentElement.classList.contains('ai-overlay')).toBe(false)
  })

  it('pill: shows the tab in front, or nothing', async () => {
    const { api, user, emit } = await setup('pill', both)
    await user.click(screen.getByRole('button', { name: 'Dừng AI' }))
    expect(api.stopAi).toHaveBeenCalledWith([3])
    emit({ ...both, shownId: null })
    expect(screen.queryByRole('button')).toBeNull()
  })

  it('reports its size, rounded up, never zero', async () => {
    const { api, view } = await setup('pill', both)
    const box = view.container.querySelector('.ai-overlay-box')!
    expect(box.classList.contains('pill')).toBe(true)
    const size = vi.spyOn(box, 'getBoundingClientRect')
    size.mockReturnValue({ width: 0, height: 0 } as DOMRect)
    measure.forEach((cb) => cb())
    size.mockReturnValue({ width: 300.2, height: 40 } as DOMRect)
    measure.forEach((cb) => cb())
    expect(vi.mocked(api.setAiOverlaySize).mock.calls).toEqual([
      ['pill', { width: 301, height: 40 }],
    ])
  })

  it('follows the language chosen in the main window', async () => {
    await setup('panel', both)
    act(() => {
      window.dispatchEvent(
        new StorageEvent('storage', { key: LANGUAGE_STORAGE_KEY, newValue: 'en' }),
      )
    })
    expect(await screen.findByText('AI is using 2 tabs')).toBeTruthy()
  })
})
