import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import { initI18n } from '../i18n'
import { UtilityMenu } from './UtilityMenu'

async function setup() {
  const i18n = await initI18n()
  const onOpen = vi.fn()
  const onClose = vi.fn()
  render(
    <I18nextProvider i18n={i18n}>
      <button>ngoài</button>
      <UtilityMenu active={null} onOpen={onOpen} onClose={onClose} />
    </I18nextProvider>,
  )
  return { onOpen, onClose, user: userEvent.setup() }
}

describe('UtilityMenu', () => {
  it('lists the utilities by icon and name, and opens the one picked', async () => {
    const { onOpen, user } = await setup()
    expect(screen.getByRole('dialog', { name: 'Tiện ích' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Tải video' }))
    expect(onOpen).toHaveBeenCalledWith('video')
  })

  it('can be used from the keyboard right away', async () => {
    const { onOpen, user } = await setup()
    await user.keyboard('{Enter}')
    expect(onOpen).toHaveBeenCalledWith('video')
  })

  it('closes with Esc', async () => {
    const { onClose, user } = await setup()
    await user.keyboard('{Escape}')
    expect(onClose).toHaveBeenCalledWith(true)
  })

  it('closes when clicking elsewhere', async () => {
    const { onClose, user } = await setup()
    await user.click(screen.getByRole('button', { name: 'ngoài' }))
    expect(onClose).toHaveBeenCalledWith(false)
  })
})
