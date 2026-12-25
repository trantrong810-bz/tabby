import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { LANGUAGE_STORAGE_KEY, initI18n } from '../i18n'
import { LanguageSwitcher } from './LanguageSwitcher'

beforeEach(() => {
  window.api = {
    getAlertToasts: vi.fn(() => Promise.resolve(true)),
  } as unknown as typeof window.api
})

describe('LanguageSwitcher', () => {
  it('keeps both checkboxes under "Khác", apart from the language', async () => {
    const i18n = await initI18n()
    render(
      <I18nextProvider i18n={i18n}>
        <LanguageSwitcher />
      </I18nextProvider>,
    )
    const other = screen.getByRole('group', { name: 'Khác' })
    expect(within(other).getAllByRole('checkbox')).toHaveLength(2)
    expect(within(other).queryByLabelText('Ngôn ngữ')).toBeNull()
  })

  it('shows an accessible select with two options', async () => {
    const i18n = await initI18n()
    render(
      <I18nextProvider i18n={i18n}>
        <LanguageSwitcher />
      </I18nextProvider>,
    )
    const select = screen.getByLabelText<HTMLSelectElement>('Ngôn ngữ')
    expect(select.options).toHaveLength(2)
  })

  it('switches to english on "Lưu" and persists the choice', async () => {
    const i18n = await initI18n()
    const user = userEvent.setup()
    render(
      <I18nextProvider i18n={i18n}>
        <LanguageSwitcher />
      </I18nextProvider>,
    )
    const select = screen.getByLabelText<HTMLSelectElement>('Ngôn ngữ')
    await user.selectOptions(select, 'en')
    expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).not.toBe('en')
    await user.click(screen.getByRole('button', { name: 'Lưu' }))
    await waitFor(() => {
      expect(screen.getByLabelText('Language')).toBeTruthy()
      expect(localStorage.getItem(LANGUAGE_STORAGE_KEY)).toBe('en')
    })
  })
})
