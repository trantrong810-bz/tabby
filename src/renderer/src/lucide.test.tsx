import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { loadLucide, LucideSvg, searchLucide, toKebab, type LucideNode } from './lucide'

describe('toKebab', () => {
  it('turns Lucide export names into icon names', () => {
    expect(toKebab('Mail')).toBe('mail')
    expect(toKebab('ShoppingCart')).toBe('shopping-cart')
    expect(toKebab('Clock3')).toBe('clock-3')
    expect(toKebab('ALargeSmall')).toBe('a-large-small')
  })
})

describe('searchLucide', () => {
  const map = new Map<string, LucideNode>(
    ['mail', 'mail-open', 'mailbox', 'shopping-cart', 'shopping-bag', 'store', 'e-mail-x'].map(
      (n) => [n, []],
    ),
  )

  it('puts the exact name first, then names starting with the word', () => {
    expect(searchLucide(map, 'mail')).toEqual(['mail', 'mail-open', 'mailbox', 'e-mail-x'])
  })

  it('needs every word, ignores case and dashes, and limits the list', () => {
    expect(searchLucide(map, 'Shopping  CART')).toEqual(['shopping-cart'])
    expect(searchLucide(map, 'shopping-bag')).toEqual(['shopping-bag'])
    expect(searchLucide(map, 'shopping', 1)).toEqual(['shopping-bag'])
    expect(searchLucide(map, '   ')).toEqual([])
    expect(searchLucide(map, 'zzz')).toEqual([])
  })
})

describe('loadLucide', () => {
  it('loads the real library with kebab-case names', async () => {
    const map = await loadLucide()
    expect(map.size).toBeGreaterThan(1000)
    expect(map.get('mail')).toBeTruthy()
    expect(map.get('shopping-cart')).toBeTruthy()
  })
})

describe('LucideSvg', () => {
  it('draws only known shapes and attributes, hidden from screen readers', () => {
    const node = [
      ['path', { d: 'M1 1h2' }],
      ['circle', { cx: '12', cy: '12', r: '3', onclick: 'alert(1)' }],
      ['script', { src: 'x' }],
      ['foreignObject', {}],
    ] as LucideNode
    const { container } = render(<LucideSvg node={node} size={20} />)
    const svg = container.querySelector('svg')!
    expect(svg.getAttribute('aria-hidden')).toBe('true')
    expect(svg.getAttribute('width')).toBe('20')
    expect(svg.getAttribute('stroke')).toBe('currentColor')
    expect(svg.querySelector('path')!.getAttribute('d')).toBe('M1 1h2')
    expect(svg.querySelector('circle')!.getAttribute('onclick')).toBeNull()
    expect(svg.querySelector('script')).toBeNull()
    expect(svg.querySelector('foreignObject')).toBeNull()
  })
})
