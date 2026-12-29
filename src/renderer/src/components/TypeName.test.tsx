import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { makeType } from '../test-accounts'
import { Sentence, TypeName, TypesContext } from './TypeName'

const png = 'data:image/png;base64,iVBORw0KGgo='
const types = [makeType(1, { name: 'Facebook', icon: png })]

describe('TypeName', () => {
  it('puts the icon of the type before its name', () => {
    const { container } = render(
      <TypesContext.Provider value={types}>
        <TypeName name="Facebook" />
      </TypesContext.Provider>,
    )
    const label = container.querySelector('.type-text')!
    expect(label.firstElementChild?.getAttribute('src')).toBe(png)
    expect(label.textContent).toBe('Facebook')
  })

  it('uses the letter icon for a type that is gone', () => {
    const { container } = render(<TypeName name="Muse" />)
    const label = container.querySelector('.type-text')!
    expect(label.firstElementChild?.className).toContain('type-icon-letter')
    expect(label.lastChild?.textContent).toBe('Muse')
  })
})

describe('Sentence', () => {
  it('draws bold parts, plain parts and type names', () => {
    const { container } = render(
      <TypesContext.Provider value={types}>
        <Sentence
          parts={[
            { text: 'Facebook', bold: true, type: true },
            { text: ' #5', bold: true },
            { text: ' đã bị đăng xuất, xem ', bold: false },
            { text: 'Facebook', bold: false, type: true },
          ]}
        />
      </TypesContext.Provider>,
    )
    expect(container.textContent).toBe('Facebook #5 đã bị đăng xuất, xem Facebook')
    expect([...container.querySelectorAll('strong')].map((s) => s.textContent)).toEqual([
      'Facebook',
      ' #5',
    ])
    expect(container.querySelectorAll('.type-text .type-icon')).toHaveLength(2)
    expect(container.querySelector('strong .type-icon')).toBeTruthy()
  })
})
