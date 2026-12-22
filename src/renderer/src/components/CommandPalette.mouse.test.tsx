import { createEvent, fireEvent, render, screen } from '@testing-library/react'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { initI18n } from '../i18n'
import { createMockApi } from '../test-api'
import { CommandPalette, type PaletteCommand } from './CommandPalette'

async function setup() {
  const i18n = await initI18n()
  const onOpenAccount = vi.fn()
  const onClose = vi.fn()
  const runs = [vi.fn(), vi.fn(), vi.fn()]
  const commands: PaletteCommand[] = runs.map((run, index) => ({
    id: `command-${index + 1}`,
    label: `Lệnh ${index + 1}`,
    run,
  }))
  render(
    <I18nextProvider i18n={i18n}>
      <CommandPalette
        types={[]}
        accounts={[]}
        openAccountIds={[]}
        commands={commands}
        onOpenAccount={onOpenAccount}
        onClose={onClose}
      />
    </I18nextProvider>,
  )
  return { runs, onOpenAccount, onClose }
}

function moveMouse(el: HTMLElement, movement: number): void {
  const e = createEvent.mouseMove(el)
  Object.defineProperty(e, 'movementX', { value: movement })
  Object.defineProperty(e, 'movementY', { value: movement })
  fireEvent(el, e)
}

describe('CommandPalette with a still mouse', () => {
  beforeEach(() => {
    window.api = createMockApi()
  })

  it('keeps the selection on movement 0 and runs the initially selected command with Enter', async () => {
    const { runs } = await setup()
    const options = screen.getAllByRole('option')
    const first = options[0]!
    const third = options[2]!
    expect(first.getAttribute('aria-selected')).toBe('true')

    moveMouse(third, 0)

    expect(first.getAttribute('aria-selected')).toBe('true')
    expect(third.getAttribute('aria-selected')).toBe('false')
    fireEvent.keyDown(screen.getByRole('combobox'), { key: 'Enter' })
    expect(runs[0]).toHaveBeenCalled()
    expect(runs[2]).not.toHaveBeenCalled()
  })

  it('selects the command under the mouse when it really moves', async () => {
    await setup()
    const options = screen.getAllByRole('option')
    const first = options[0]!
    const third = options[2]!

    moveMouse(third, 3)

    expect(third.getAttribute('aria-selected')).toBe('true')
    expect(first.getAttribute('aria-selected')).toBe('false')
  })
})
