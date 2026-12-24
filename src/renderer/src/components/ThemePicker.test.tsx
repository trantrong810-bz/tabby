import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { AppApi } from '../../../shared/ipc-contract'
import type { ThemeState } from '../../../shared/theme'
import { initI18n } from '../i18n'
import { createMockApi } from '../test-api'
import { ThemePicker } from './ThemePicker'

async function setup(overrides: Partial<AppApi> = {}) {
  window.api = createMockApi(overrides)
  const i18n = await initI18n()
  const view = render(
    <I18nextProvider i18n={i18n}>
      <ThemePicker />
    </I18nextProvider>,
  )
  await act(() => Promise.resolve())
  return view
}

const radio = (name: string) => screen.getByRole<HTMLInputElement>('radio', { name })
const checked = () =>
  screen
    .getAllByRole<HTMLInputElement>('radio')
    .filter((r) => r.checked)
    .map((r) => r.value)

describe('ThemePicker', () => {
  it('offers four themes with a hint and marks the current one', async () => {
    const { container } = await setup()
    expect(screen.getByRole('group', { name: 'Giao diện' }).className).toBe('theme-picker')
    expect(screen.getAllByRole<HTMLInputElement>('radio').map((r) => r.value)).toEqual([
      'modern',
      'light',
      'dark',
      'system',
    ])
    expect(checked()).toEqual(['modern'])
    expect(radio('Hiện đại').closest('label')!.className).toBe('theme-card selected')
    expect(radio('Tối').closest('label')!.className).toBe('theme-card')
    const hint = document.getElementById(radio('Tối').getAttribute('aria-describedby')!)
    expect(hint?.textContent).toBe('Trang web có chế độ tối cũng tối theo')
    expect(hint?.className).toBe('theme-card-hint')
    expect(container.querySelectorAll('.theme-card-name')).toHaveLength(4)
  })

  it('draws each preview with the real colours of its theme', async () => {
    const { container } = await setup()
    const previews = [...container.querySelectorAll('.theme-preview')]
    expect(previews.every((p) => p.getAttribute('aria-hidden') === 'true')).toBe(true)
    expect(
      previews.map((p) =>
        [...p.querySelectorAll<HTMLElement>('.theme-mini')].map((m) => m.dataset.theme),
      ),
    ).toEqual([['modern'], ['light'], ['dark'], ['light', 'dark']])
    const mini = previews[0]!.querySelector('.theme-mini')!
    expect([...mini.children].map((c) => c.className)).toEqual([
      'theme-mini-side',
      'theme-mini-page',
    ])
    expect([...mini.querySelectorAll('.theme-mini-row')].map((r) => r.className)).toEqual([
      'theme-mini-row on',
      'theme-mini-row',
      'theme-mini-row',
    ])
    expect([...mini.querySelectorAll('.theme-mini-line')].map((r) => r.className)).toEqual([
      'theme-mini-line strong',
      'theme-mini-line',
      'theme-mini-line',
    ])
  })

  it('changes the theme at once', async () => {
    await setup()
    fireEvent.click(radio('Tối'))
    expect(window.api.setTheme).toHaveBeenCalledWith('dark')
    await waitFor(() => expect(checked()).toEqual(['dark']))
  })

  it('follows a change made elsewhere and stops listening on unmount', async () => {
    let send: (state: ThemeState) => void = () => undefined
    const off = vi.fn()
    const { unmount } = await setup({
      onThemeChanged: vi.fn((listener: (state: ThemeState) => void) => {
        send = listener
        return off
      }),
    })
    act(() => send({ choice: 'system', theme: 'dark' }))
    expect(checked()).toEqual(['system'])
    unmount()
    expect(off).toHaveBeenCalledOnce()
  })

  it('selects nothing until the current theme is known', async () => {
    await setup({ getTheme: vi.fn(() => new Promise<ThemeState>(() => undefined)) })
    expect(checked()).toEqual([])
  })

  it('says so when the change fails and clears the message on the next try', async () => {
    const setTheme = vi
      .fn()
      .mockRejectedValueOnce(new Error('x'))
      .mockResolvedValue({ choice: 'light', theme: 'light' })
    await setup({ setTheme })
    fireEvent.click(radio('Tối'))
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Chưa đổi được giao diện. Hãy thử lại.',
    )
    expect(checked()).toEqual(['modern'])
    fireEvent.click(radio('Sáng'))
    await waitFor(() => expect(checked()).toEqual(['light']))
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
