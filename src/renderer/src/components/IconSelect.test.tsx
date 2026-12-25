import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { IconSelect, type IconOption } from './IconSelect'

const icon = (name: string) => <img src={`data:image/png;base64,${name}`} alt="" />
const options: IconOption[] = [
  { value: 'new', label: 'Loại mới' },
  { value: '1', label: 'Facebook', icon: icon('Facebook'), hint: 'Hoạt động' },
  { value: '2', label: 'Muse', icon: icon('Muse') },
]

describe('IconSelect', () => {
  it('draws the icon before the name in the box and in every option', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    render(
      <IconSelect
        id="t"
        className="input"
        aria-label="Loại"
        value="2"
        options={options}
        onChange={() => undefined}
      />,
    )
    const select = screen.getByRole<HTMLSelectElement>('combobox', { name: 'Loại' })
    expect(select.className).toBe('input icon-select')
    expect(select.id).toBe('t')
    expect(select.value).toBe('2')
    const button = select.firstElementChild as HTMLElement
    expect(button.tagName).toBe('BUTTON')
    expect(button.getAttribute('type')).toBe('button')
    expect(button.firstElementChild?.getAttribute('src')).toContain('Muse')
    expect(button.textContent).toBe('Muse')
    expect([...select.options].map((o) => [o.value, o.textContent, o.title])).toEqual([
      ['new', 'Loại mới', ''],
      ['1', 'Facebook', 'Hoạt động'],
      ['2', 'Muse', ''],
    ])
    expect(select.options[0]?.querySelector('img')).toBeNull()
    expect(select.options[1]?.firstElementChild?.getAttribute('src')).toContain('Facebook')
    expect(error).not.toHaveBeenCalled()
    error.mockRestore()
  })

  it('reports the picked option', async () => {
    const onChange = vi.fn<(value: string) => void>()
    render(
      <IconSelect
        aria-label="Loại"
        value="1"
        options={options}
        onChange={(e) => onChange(e.target.value)}
      />,
    )
    const select = screen.getByRole('combobox')
    await userEvent.selectOptions(select, within(select).getByRole('option', { name: 'Muse' }))
    expect(onChange).toHaveBeenCalledWith('2')
  })
})
