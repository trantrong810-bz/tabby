import { describe, expect, it } from 'vitest'
import { ClosedPages, MAX_CLOSED_PAGES } from './closed-pages'

const page = (n: number) => ({ url: `https://x.vn/${n}`, title: `Page ${n}`, index: n })

describe('ClosedPages', () => {
  it('gives back the last closed page first', () => {
    const closed = new ClosedPages()
    closed.push(1, page(1))
    closed.push(1, page(2))
    expect(closed.pop(1)).toEqual(page(2))
    expect(closed.pop(1)).toEqual(page(1))
    expect(closed.pop(1)).toBeNull()
  })

  it('keeps browsers apart, blank ones (negative id) too', () => {
    const closed = new ClosedPages()
    closed.push(1, page(1))
    closed.push(-1, page(2))
    expect(closed.pop(2)).toBeNull()
    expect(closed.pop(-1)).toEqual(page(2))
    expect(closed.pop(1)).toEqual(page(1))
  })

  it('drops the oldest pages past the limit', () => {
    const closed = new ClosedPages()
    for (let n = 1; n <= MAX_CLOSED_PAGES + 2; n++) closed.push(1, page(n))
    const urls: string[] = []
    for (let p = closed.pop(1); p; p = closed.pop(1)) urls.push(p.url)
    expect(urls).toHaveLength(MAX_CLOSED_PAGES)
    expect(urls.at(-1)).toBe('https://x.vn/3')
  })

  it('forgets a closed browser', () => {
    const closed = new ClosedPages()
    closed.push(1, page(1))
    closed.push(2, page(2))
    closed.forget(1)
    expect(closed.pop(1)).toBeNull()
    expect(closed.pop(2)).toEqual(page(2))
  })
})
