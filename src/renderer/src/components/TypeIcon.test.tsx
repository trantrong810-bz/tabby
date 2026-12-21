import { render, waitFor } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { TypeIcon } from './TypeIcon'

const png = 'data:image/png;base64,iVBORw0KGgo='
const auto = 'data:image/png;base64,QVVUTw=='

describe('TypeIcon', () => {
  it('shows the custom image first', () => {
    const { container } = render(<TypeIcon type={{ name: 'Shop', icon: png, autoIcon: auto }} />)
    const img = container.querySelector('img')!
    expect(img.getAttribute('src')).toBe(png)
    expect(img.className).toBe('type-icon type-icon-img')
    expect(img.getAttribute('alt')).toBe('')
    expect(img.getAttribute('width')).toBe('16')
    expect(img.getAttribute('height')).toBe('16')
  })

  it('draws a Lucide icon once the library has loaded', async () => {
    const { container } = render(
      <TypeIcon type={{ name: 'Shop', icon: 'lucide:shopping-cart', autoIcon: auto }} size={20} />,
    )
    await waitFor(() => expect(container.querySelector('svg')).toBeTruthy())
    const wrap = container.querySelector('.type-icon')!
    expect(wrap.className).toBe('type-icon type-icon-lucide')
    expect(wrap.getAttribute('aria-hidden')).toBe('true')
    expect(container.querySelector('svg')!.getAttribute('width')).toBe('20')
    expect(container.querySelector('img')).toBeNull()
  })

  it('puts a Lucide icon or the letter on the chosen background, never an image', async () => {
    const { container } = render(
      <TypeIcon
        type={{ name: 'Shop', icon: 'lucide:shopping-cart', autoIcon: null, iconBg: '#8250df' }}
      />,
    )
    await waitFor(() => expect(container.querySelector('svg')).toBeTruthy())
    const wrap = container.querySelector<HTMLElement>('.type-icon')!
    expect(wrap.className).toBe('type-icon type-icon-lucide type-icon-tile')
    expect(wrap.style.getPropertyValue('--tile-light-bg')).toBe('#dacbf5')
    expect(wrap.style.getPropertyValue('--tile-light-fg')).toBe('#412870')
    expect(container.querySelector('svg')!.getAttribute('width')).toBe('12')

    const letter = render(
      <TypeIcon type={{ name: 'zalo', icon: null, autoIcon: null, iconBg: '#0969da' }} />,
    )
    const tile = letter.container.querySelector<HTMLElement>('.type-icon')!
    expect(tile.className).toBe('type-icon type-icon-letter type-icon-tile')
    expect(tile.style.getPropertyValue('--tile-dark-bg')).not.toBe('')

    const img = render(
      <TypeIcon type={{ name: 'Shop', icon: png, autoIcon: null, iconBg: '#0969da' }} />,
    )
    expect(img.container.querySelector('img')!.getAttribute('style')).toBeNull()
  })

  it('uses the automatic favicon when there is no custom icon', () => {
    const { container } = render(<TypeIcon type={{ name: 'Shop', icon: null, autoIcon: auto }} />)
    expect(container.querySelector('img')!.getAttribute('src')).toBe(auto)
  })

  it('falls back to the first letter, upper-cased', () => {
    const { container } = render(<TypeIcon type={{ name: 'zalo', icon: null, autoIcon: null }} />)
    const letter = container.querySelector('.type-icon')!
    expect(letter.className).toBe('type-icon type-icon-letter')
    expect(letter.textContent).toBe('Z')
    expect(letter.getAttribute('aria-hidden')).toBe('true')
  })

  it('shows the letter for an unknown Lucide name, and "?" for an empty name', async () => {
    const { container, rerender } = render(
      <TypeIcon type={{ name: 'Muse', icon: 'lucide:no-such-icon-xyz', autoIcon: null }} />,
    )
    await new Promise((r) => setTimeout(r, 50))
    expect(container.querySelector('.type-icon')!.textContent).toBe('M')
    rerender(<TypeIcon type={{ name: '  ', icon: null, autoIcon: null }} />)
    expect(container.querySelector('.type-icon')!.textContent).toBe('?')
  })
})
