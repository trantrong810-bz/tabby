import { describe, expect, it } from 'vitest'
import { ClosedPages, MAX_CLOSED_PAGES, type ClosedPage } from './closed-pages'

const page = (n: number, slot = 1, accountId = 1): ClosedPage => ({
  accountId,
  slot,
  url: `https://x.vn/${n}`,
  title: `Page ${n}`,
  index: n,
})
const at = (slot: number) => (p: ClosedPage) => p.slot === slot

describe('ClosedPages', () => {
  it('gives back the last closed page first', () => {
    const closed = new ClosedPages()
    closed.push(page(1))
    closed.push(page(2))
    expect(closed.pop(at(1))).toEqual(page(2))
    expect(closed.pop(at(1))).toEqual(page(1))
    expect(closed.pop(at(1))).toBeNull()
  })

  it('finds the last one of a browser, or of one account in it', () => {
    const closed = new ClosedPages()
    closed.push(page(1, 1, 7))
    closed.push(page(2, 1, -1))
    closed.push(page(3, 2, 8))
    expect(closed.pop(at(3))).toBeNull()
    expect(closed.pop((p) => p.accountId === 7)).toEqual(page(1, 1, 7))
    expect(closed.pop(at(1))).toEqual(page(2, 1, -1))
    expect(closed.pop(at(2))).toEqual(page(3, 2, 8))
  })

  it('drops the oldest pages of a browser past the limit', () => {
    const closed = new ClosedPages()
    closed.push(page(0, 2))
    for (let n = 1; n <= MAX_CLOSED_PAGES + 2; n++) closed.push(page(n))
    const urls: string[] = []
    for (let p = closed.pop(at(1)); p; p = closed.pop(at(1))) urls.push(p.url)
    expect(urls).toHaveLength(MAX_CLOSED_PAGES)
    expect(urls.at(-1)).toBe('https://x.vn/3')
    expect(closed.pop(at(2))).toEqual(page(0, 2))
  })

  it('forgets a closed browser', () => {
    const closed = new ClosedPages()
    closed.push(page(1))
    closed.push(page(2, 2))
    closed.forget(at(1))
    expect(closed.pop(at(1))).toBeNull()
    expect(closed.pop(at(2))).toEqual(page(2, 2))
  })
})
