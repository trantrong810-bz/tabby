import { EventEmitter } from 'node:events'
import { describe, expect, it, vi } from 'vitest'
import { PageFinder, type FindPage } from './page-find'

class FakePage extends EventEmitter {
  private request = 0
  destroyed = false
  findInPage = vi.fn<FindPage['findInPage']>(() => ++this.request)
  stopFindInPage = vi.fn()
  isDestroyed = () => this.destroyed
  found(requestId: number, matches: number, activeMatchOrdinal: number, finalUpdate = true) {
    this.emit('found-in-page', {}, { requestId, matches, activeMatchOrdinal, finalUpdate })
  }
}

function setup() {
  const publish = vi.fn()
  const finder = new PageFinder({ publish })
  const page = new FakePage()
  const find = (p: FakePage, text: string, forward = true): void =>
    finder.find(p as unknown as FindPage, text, forward)
  return { publish, finder, page, find }
}

describe('PageFinder', () => {
  it('starts a session for new text and steps through it for the same text', () => {
    const { page, find } = setup()
    find(page, 'an')
    expect(page.findInPage).toHaveBeenLastCalledWith('an', { forward: true, findNext: true })
    find(page, 'an')
    expect(page.findInPage).toHaveBeenLastCalledWith('an', { forward: true, findNext: false })
    find(page, 'an', false)
    expect(page.findInPage).toHaveBeenLastCalledWith('an', { forward: false, findNext: false })
    find(page, 'anh')
    expect(page.findInPage).toHaveBeenLastCalledWith('anh', { forward: true, findNext: true })
  })

  it('publishes only the final count of the latest request', () => {
    const { publish, page, find } = setup()
    find(page, 'a')
    find(page, 'an')
    page.found(1, 40, 1)
    page.found(2, 3, 1, false)
    expect(publish).not.toHaveBeenCalled()
    page.found(2, 5, 2)
    expect(publish).toHaveBeenCalledTimes(1)
    expect(publish).toHaveBeenLastCalledWith({ matches: 5, active: 2 })
  })

  it('listens to a page only once', () => {
    const { page, find } = setup()
    find(page, 'a')
    find(page, 'ab')
    find(page, 'ab')
    expect(page.listenerCount('found-in-page')).toBe(1)
    expect(page.listenerCount('did-navigate')).toBe(1)
  })

  it('starts over after the page goes to another address', () => {
    const { publish, page, find } = setup()
    find(page, 'an')
    page.emit('did-navigate')
    expect(publish).toHaveBeenLastCalledWith(null)
    publish.mockClear()
    page.found(1, 5, 1)
    expect(publish).not.toHaveBeenCalled()
    find(page, 'an')
    expect(page.findInPage).toHaveBeenLastCalledWith('an', { forward: true, findNext: true })
  })

  it('leaves the old page when searching another one', () => {
    const { publish, page, find } = setup()
    const other = new FakePage()
    find(page, 'an')
    find(other, 'an')
    expect(page.stopFindInPage).toHaveBeenCalledWith('clearSelection')
    expect(page.listenerCount('found-in-page')).toBe(0)
    expect(page.listenerCount('did-navigate')).toBe(0)
    expect(other.findInPage).toHaveBeenLastCalledWith('an', { forward: true, findNext: true })
    other.found(1, 2, 1)
    expect(publish).toHaveBeenLastCalledWith({ matches: 2, active: 1 })
  })

  it('stops on demand and when the text is emptied', () => {
    const { publish, finder, page, find } = setup()
    finder.stop()
    expect(publish).not.toHaveBeenCalled()
    find(page, 'an')
    finder.stop()
    expect(page.stopFindInPage).toHaveBeenCalledWith('keepSelection')
    expect(page.listenerCount('found-in-page')).toBe(0)
    expect(publish).toHaveBeenLastCalledWith(null)
    find(page, 'an')
    expect(page.findInPage).toHaveBeenLastCalledWith('an', { forward: true, findNext: true })
    find(page, '')
    expect(page.stopFindInPage).toHaveBeenCalledTimes(2)
    expect(page.findInPage).toHaveBeenCalledTimes(2)
  })

  it('does not touch a destroyed page', () => {
    const { finder, page, find } = setup()
    find(page, 'an')
    page.destroyed = true
    finder.stop()
    expect(page.stopFindInPage).not.toHaveBeenCalled()
    find(page, 'an')
    page.stopFindInPage.mockClear()
    find(new FakePage(), 'an')
    expect(page.stopFindInPage).not.toHaveBeenCalled()
  })
})
