import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { LockSnapshot } from '../../../shared/types'
import { LockBackdrop } from './LockBackdrop'

const shell = 'data:image/jpeg;base64,U0hFTEw='
const page = 'data:image/jpeg;base64,UEFHRQ=='

describe('LockBackdrop', () => {
  it('renders nothing without a snapshot', () => {
    const { container } = render(<LockBackdrop snapshot={null} />)
    expect(container.innerHTML).toBe('')
  })

  it('shows the shell image full size and the page image at its place, hidden from screen readers', () => {
    const snapshot: LockSnapshot = {
      shell,
      page,
      pageBounds: { x: 264, y: 44, width: 1016, height: 816 },
    }
    const { container } = render(<LockBackdrop snapshot={snapshot} />)
    const root = container.firstElementChild as HTMLElement
    expect(root.className).toBe('lock-backdrop')
    expect(root.getAttribute('aria-hidden')).toBe('true')
    expect(root.getAttribute('data-testid')).toBe('lock-backdrop')

    const imgs = root.querySelectorAll('img')
    expect(imgs).toHaveLength(2)
    const [shellImg, pageImg] = [imgs[0]!, imgs[1]!]
    expect(shellImg.getAttribute('src')).toBe(shell)
    expect(shellImg.className).toBe('lock-backdrop-img lock-backdrop-shell')
    expect(shellImg.getAttribute('alt')).toBe('')
    expect(pageImg.getAttribute('src')).toBe(page)
    expect(pageImg.className).toBe('lock-backdrop-img lock-backdrop-page')
    expect(pageImg.getAttribute('alt')).toBe('')
    expect(pageImg.style.left).toBe('264px')
    expect(pageImg.style.top).toBe('44px')
    expect(pageImg.style.width).toBe('1016px')
    expect(pageImg.style.height).toBe('816px')
  })

  it('shows only the shell when no page was on screen', () => {
    const { container } = render(
      <LockBackdrop snapshot={{ shell, page: null, pageBounds: null }} />,
    )
    const imgs = container.querySelectorAll('img')
    expect(imgs).toHaveLength(1)
    expect(imgs[0]!.getAttribute('src')).toBe(shell)
  })

  it('ignores a page image without bounds', () => {
    const { container } = render(<LockBackdrop snapshot={{ shell, page, pageBounds: null }} />)
    expect(container.querySelectorAll('img')).toHaveLength(1)
  })
})
