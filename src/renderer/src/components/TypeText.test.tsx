import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { TYPE_SLOT, TypeText } from './TypeText'

const type = { name: 'Facebook', icon: null, autoIcon: null }

describe('TypeText', () => {
  it('puts the icon right before the name, wherever it stands in the sentence', () => {
    const { container } = render(
      <p>
        <TypeText text={`Chưa đăng nhập ${TYPE_SLOT} nhé`} type={type} />
      </p>,
    )
    const name = container.querySelector('.type-text')!
    expect(name.firstElementChild?.className).toContain('type-icon')
    // "F" là icon chữ cái, ẩn với trình đọc màn hình.
    expect(name.textContent).toBe('FFacebook')
    expect(name.previousSibling?.textContent).toBe('Chưa đăng nhập ')
    expect(name.nextSibling?.textContent).toBe(' nhé')
  })

  it('handles every slot, and a sentence without one', () => {
    const { container, rerender } = render(
      <p>
        <TypeText text={`${TYPE_SLOT}, ${TYPE_SLOT}`} type={type} />
      </p>,
    )
    expect(container.querySelectorAll('.type-text')).toHaveLength(2)
    rerender(
      <p>
        <TypeText text="Không có tên" type={type} />
      </p>,
    )
    expect(container.textContent).toBe('Không có tên')
  })
})
