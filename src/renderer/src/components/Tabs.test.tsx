import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import { Tabs } from './Tabs'

const items = [
  { id: 'a', label: 'Cài đặt' },
  { id: 'b', label: 'Tài khoản' },
  { id: 'c', label: 'Nhật ký' },
] as const

function Harness() {
  const [value, setValue] = useState<'a' | 'b' | 'c'>('a')
  return (
    <>
      <Tabs label="Mục" idPrefix="t" items={items} value={value} onChange={setValue} />
      <div role="tabpanel" id={`t-panel-${value}`} aria-labelledby={`t-tab-${value}`}>
        panel {value}
      </div>
    </>
  )
}

describe('Tabs', () => {
  it('marks the chosen tab and links it to its panel', () => {
    render(<Harness />)
    const tab = screen.getByRole('tab', { name: 'Cài đặt' })
    expect(tab.getAttribute('aria-selected')).toBe('true')
    expect(tab.getAttribute('aria-controls')).toBe('t-panel-a')
    expect(screen.getByRole('tabpanel', { name: 'Cài đặt' }).textContent).toBe('panel a')
    expect(screen.getByRole('tab', { name: 'Nhật ký' }).tabIndex).toBe(-1)
  })

  it('switches by click and with arrow keys, Home and End', async () => {
    const user = userEvent.setup()
    render(<Harness />)
    await user.click(screen.getByRole('tab', { name: 'Nhật ký' }))
    expect(screen.getByRole('tabpanel').textContent).toBe('panel c')
    await user.keyboard('{ArrowRight}')
    expect(document.activeElement).toBe(screen.getByRole('tab', { name: 'Cài đặt' }))
    expect(screen.getByRole('tabpanel').textContent).toBe('panel a')
    await user.keyboard('{ArrowLeft}')
    expect(screen.getByRole('tabpanel').textContent).toBe('panel c')
    await user.keyboard('{Home}')
    expect(screen.getByRole('tabpanel').textContent).toBe('panel a')
    await user.keyboard('{End}')
    expect(screen.getByRole('tabpanel').textContent).toBe('panel c')
  })
})
