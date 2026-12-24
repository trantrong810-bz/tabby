import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { ThemeState } from '../../shared/theme'
import { createMockApi } from './test-api'
import { applyTheme, startTheme } from './theme'

const shown = (): string | undefined => document.documentElement.dataset.theme

beforeEach(() => {
  delete document.documentElement.dataset.theme
})

describe('theme', () => {
  it('puts the theme on the page', () => {
    applyTheme('dark')
    expect(shown()).toBe('dark')
  })

  it('applies the saved theme, then follows changes', async () => {
    let send: (state: ThemeState) => void = () => undefined
    window.api = createMockApi({
      getTheme: vi.fn().mockResolvedValue({ choice: 'system', theme: 'dark' }),
      onThemeChanged: vi.fn((listener: (state: ThemeState) => void) => {
        send = listener
        return () => undefined
      }),
    })
    await startTheme()
    expect(shown()).toBe('dark')
    send({ choice: 'light', theme: 'light' })
    expect(shown()).toBe('light')
  })

  it('keeps a change that arrives before the first answer', async () => {
    let send: (state: ThemeState) => void = () => undefined
    let answer: (state: ThemeState) => void = () => undefined
    window.api = createMockApi({
      getTheme: vi.fn(() => new Promise<ThemeState>((resolve) => (answer = resolve))),
      onThemeChanged: vi.fn((listener: (state: ThemeState) => void) => {
        send = listener
        return () => undefined
      }),
    })
    const started = startTheme()
    send({ choice: 'light', theme: 'light' })
    answer({ choice: 'dark', theme: 'dark' })
    await started
    expect(shown()).toBe('light')
  })

  it('falls back to modern when main does not answer', async () => {
    window.api = createMockApi({ getTheme: vi.fn().mockRejectedValue(new Error('x')) })
    await startTheme()
    expect(shown()).toBe('modern')
  })
})
