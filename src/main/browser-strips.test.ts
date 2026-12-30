import { describe, expect, it } from 'vitest'
import { BrowserStrips } from './browser-strips'
import type { TabEntry } from './tab-types'

/** Tài khoản `id` ở trình duyệt `slot`, có các trang `pageIds` (trang đầu là trang chủ). */
function setup(accounts: { id: number; slot: number; pageIds: number[] }[]) {
  const tabs = new Map<number, TabEntry>()
  const strips = new BrowserStrips(tabs)
  for (const { id, slot, pageIds } of accounts) {
    const pages = pageIds.map((pageId, i) => ({
      id: pageId,
      home: i === 0,
      view: null,
      url: `https://site.example/${pageId}`,
      title: `Page ${pageId}`,
    }))
    tabs.set(id, {
      slot,
      pages,
      activePageId: pageIds[0]!,
      sleeping: false,
      lastUsedAt: 0,
      loadedAt: 0,
    })
    strips.add(slot, pageIds)
  }
  return { tabs, strips }
}

describe('BrowserStrips', () => {
  it('gives the smallest free number', () => {
    const { strips } = setup([
      { id: 1, slot: 1, pageIds: [1] },
      { id: 2, slot: 3, pageIds: [2] },
    ])
    expect(strips.freeSlot()).toBe(2)
    strips.leave(1, [1])
    expect(strips.freeSlot()).toBe(1)
  })

  it('lists the tabs of a browser in order, with the account of each', () => {
    const { strips } = setup([
      { id: 1, slot: 1, pageIds: [1, 2] },
      { id: 5, slot: 1, pageIds: [3] },
      { id: 6, slot: 2, pageIds: [4] },
    ])
    strips.arrange([1, 3, 2])
    expect(strips.tabsOf(1).map((tab) => [tab.id, tab.page.id])).toEqual([
      [1, 1],
      [5, 3],
      [1, 2],
    ])
    expect(strips.pageOrder()).toEqual([1, 3, 2, 4])
  })

  it('puts new pages at a place, and pages missing from the saved order last', () => {
    const { strips } = setup([{ id: 1, slot: 1, pageIds: [1, 2, 3] }])
    strips.add(1, [9], 1)
    expect(strips.pageIds(1)).toEqual([1, 9, 2, 3])
    strips.arrange([3, 1])
    expect(strips.pageIds(1)).toEqual([3, 1, 9, 2])
  })

  it('picks the tab before, then after; or only tabs of other accounts', () => {
    const { tabs, strips } = setup([
      { id: 1, slot: 1, pageIds: [1, 2] },
      { id: 5, slot: 1, pageIds: [3] },
    ])
    const entry = tabs.get(1)!
    expect(strips.neighbor(entry, 2, false)).toEqual({ id: 1, pageId: 1 })
    expect(strips.neighbor(entry, 1, false)).toEqual({ id: 1, pageId: 2 })
    expect(strips.neighbor(entry, 2, true)).toEqual({ id: 5, pageId: 3 })
    expect(strips.neighbor(tabs.get(5)!, 3, true)).toEqual({ id: 1, pageId: 2 })
  })

  it('forgets the name and the closed pages of a browser with its last tab', () => {
    const { tabs, strips } = setup([{ id: 1, slot: 1, pageIds: [1, 2] }])
    const entry = tabs.get(1)!
    strips.rename(1, 'Bán hàng')
    strips.rememberClosed(strips.closedPage(1, entry, entry.pages[1]!))
    strips.leave(1, [2])
    expect(strips.browserNames()).toEqual({ 1: 'Bán hàng' })
    strips.leave(1, [1])
    expect(strips.has(1)).toBe(false)
    expect(strips.browserNames()).toBeUndefined()
    expect(strips.popClosed(() => true)).toBeNull()
  })

  it('remembers where a closed page was, but not pages that are not web pages', () => {
    const { tabs, strips } = setup([{ id: 1, slot: 1, pageIds: [1, 2] }])
    const entry = tabs.get(1)!
    strips.rememberClosed(strips.closedPage(1, entry, entry.pages[1]!))
    entry.pages[0]!.url = 'about:blank'
    expect(strips.closedPage(1, entry, entry.pages[0]!)).toBeNull()
    expect(strips.popClosed((page) => page.slot === 1)).toEqual({
      accountId: 1,
      slot: 1,
      url: 'https://site.example/2',
      title: 'Page 2',
      index: 1,
    })
  })
})
