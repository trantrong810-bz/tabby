import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it } from 'vitest'
import { LANGUAGE_STORAGE_KEY, initI18n } from '../i18n'
import { LanguageSwitcher } from './LanguageSwitcher'

describe('LanguageSwitcher', () => {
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
