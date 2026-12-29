import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { AiTabActivity, PageState, TabState } from '../../../shared/types'
import { initI18n } from '../i18n'
import { aiTab } from '../test-ai'
import type { StripTab } from '../browser-list'
import { makeAccount, makeTab, makeType } from '../test-accounts'
import { PageStrip } from './PageStrip'

const page = (id: number, title: string, home = false, loading = false): PageState => ({
  id,
  home,
  url: `https://www.facebook.com/${id}`,
  title,
  loading,
})

const tab = (pages: PageState[], activePageId: number): TabState => ({
  slot: 1,
  blank: null,
  pageSaves: {},
  id: 12,
  status: 'active',
  url: '',
  title: '',
  loading: false,
  canGoBack: false,
  canGoForward: false,
  pages,
  activePageId,
  zoom: 1,
})

const strip = (...tabs: TabState[]): StripTab[] =>
  tabs.flatMap((t) => t.pages.map((p) => ({ tab: t, page: p })))

async function setup(t: TabState, ai?: AiTabActivity, others: TabState[] = []) {
  const i18n = await initI18n()
  const handlers = { onActivate: vi.fn(), onClose: vi.fn(), onNewPage: vi.fn() }
  render(
    <I18nextProvider i18n={i18n}>
      <PageStrip
        tab={t}
        strip={strip(t, ...others)}
        types={[makeType(1, { name: 'Facebook' }), makeType(2, { name: 'Muse' })]}
        accounts={[makeAccount(12), makeAccount(4, { typeId: 2, nickname: 'Video 1' })]}
        aiFor={(id) => (id === t.id ? (ai ?? null) : null)}
        {...handlers}
      />
    </I18nextProvider>,
  )
  return { ...handlers, user: userEvent.setup() }
}

describe('PageStrip', () => {
  it('lists the pages of the account as horizontal tabs and marks the active one', async () => {
    await setup(tab([page(1, 'Facebook', true), page(2, 'Nhóm bán hàng')], 2))
    const list = screen.getByRole('tablist', { name: 'Các tab trong trình duyệt' })
    expect(list.getAttribute('aria-orientation')).toBe('horizontal')
    const tabs = within(list).getAllByRole('tab')
    expect(tabs.map((t) => t.textContent)).toEqual(['Facebook', 'Nhóm bán hàng'])
    expect(tabs.map((t) => t.getAttribute('aria-selected'))).toEqual(['false', 'true'])
    expect(tabs[1]!.title).toBe('Nhóm bán hàng')
  })

  it('names a page without a title "Tab mới", and the home page without a title "Trang chủ"', async () => {
    await setup(tab([page(1, '', true), page(2, '')], 1))
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual(['Trang chủ', 'Tab mới'])
  })

  it('has no close button on the home page; other pages close without switching', async () => {
    const { onClose, onActivate, user } = await setup(
      tab([page(1, 'Facebook', true), page(2, 'Bài viết')], 1),
    )
    expect(screen.queryByRole('button', { name: 'Đóng tab Facebook' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Đóng tab Bài viết' }))
    expect(onClose).toHaveBeenCalledWith(12, 2)
    expect(onActivate).not.toHaveBeenCalled()
  })

  it('switches page on click', async () => {
    const { onActivate, user } = await setup(
      tab([page(1, 'Facebook', true), page(2, 'Bài viết')], 1),
    )
    await user.click(screen.getByRole('tab', { name: 'Bài viết' }))
    expect(onActivate).toHaveBeenCalledWith(12, 2)
  })

  it('opens the home page in a new tab with the + button', async () => {
    const { onNewPage, user } = await setup(tab([page(1, 'Facebook', true)], 1))
    await user.click(screen.getByRole('button', { name: 'Mở tab mới cùng tài khoản' }))
    expect(onNewPage).toHaveBeenCalledTimes(1)
  })

  it('marks loading pages', async () => {
    await setup(tab([page(1, 'Facebook', true), page(2, 'Bài viết', false, true)], 1))
    const tabs = screen.getAllByRole('tab')
    expect(tabs[1]!.closest('.page-tab')!.classList.contains('loading')).toBe(true)
    expect(tabs[0]!.closest('.page-tab')!.classList.contains('loading')).toBe(false)
  })

  it('closes a sub-page with the middle mouse button, but never the home page', async () => {
    const { onClose, onActivate } = await setup(
      tab([page(1, 'Facebook', true), page(2, 'Bài viết')], 1),
    )
    const sub = screen.getByRole('tab', { name: 'Bài viết' })
    const down = fireEvent.mouseDown(sub, { button: 1 })
    expect(down).toBe(false)
    fireEvent(sub, new MouseEvent('auxclick', { bubbles: true, cancelable: true, button: 1 }))
    expect(onClose).toHaveBeenCalledWith(12, 2)
    fireEvent(
      screen.getByRole('tab', { name: 'Facebook' }),
      new MouseEvent('auxclick', { bubbles: true, cancelable: true, button: 1 }),
    )
    expect(onClose).toHaveBeenCalledTimes(1)
    fireEvent(sub, new MouseEvent('auxclick', { bubbles: true, cancelable: true, button: 2 }))
    expect(onClose).toHaveBeenCalledTimes(1)
    expect(onActivate).not.toHaveBeenCalled()
  })

  it('scrolls the strip sideways with the mouse wheel, with or without Shift, not with Ctrl', async () => {
    await setup(tab([page(1, 'Facebook', true), page(2, 'A'), page(3, 'B')], 1))
    const list = screen.getByRole('tablist')
    list.scrollLeft = 0
    const down = fireEvent.wheel(list, { deltaY: 120 })
    expect(down).toBe(false)
    expect(list.scrollLeft).toBe(120)
    fireEvent.wheel(list, { deltaY: -40, shiftKey: true })
    expect(list.scrollLeft).toBe(80)
    fireEvent.wheel(list, { deltaX: 30, deltaY: 0, shiftKey: true })
    expect(list.scrollLeft).toBe(110)
    expect(fireEvent.wheel(list, { deltaY: 100, ctrlKey: true })).toBe(true)
    expect(list.scrollLeft).toBe(110)
  })
})

describe('PageStrip, tab the AI uses', () => {
  const two = tab([page(1, 'Tạo video', true), page(2, 'Thư viện')], 2)
  const box = (name: string) => screen.getByRole('tab', { name }).closest('.page-tab')!

  it('frames the page the AI controls, also while another page is in front', async () => {
    await setup(two, aiTab({ browserId: 12, pageId: 1 }))
    expect(box('Tạo video').classList.contains('ai-control')).toBe(true)
    const marked = within(box('Tạo video') as HTMLElement)
    expect(marked.getByRole('img', { name: 'AI đang điều khiển' })).toBeTruthy()
    expect(box('Thư viện').className).not.toMatch(/ai-/)
    expect(box('Thư viện').querySelector('.ai-mark')).toBeNull()
  })

  it('tells viewing apart, and shows no frame once stopped', async () => {
    await setup(two, aiTab({ pageId: 2, kind: 'view' }))
    expect(box('Thư viện').className).toMatch(/active.*ai-view/)
  })

  it('no frame once stopped', async () => {
    await setup(two, aiTab({ pageId: 2, stopped: true }))
    expect(document.querySelector('.ai-mark, .ai-control, .ai-view')).toBeNull()
  })
})

describe('PageStrip, several accounts in one browser', () => {
  const mine = tab([page(1, 'Facebook', true), page(2, 'Messenger')], 2)
  const muse = makeTab(4, {
    pageSaves: { 9: { kind: 'account', accountId: 4 } },
    pages: [page(9, 'Muse', true)],
    activePageId: 9,
  })
  const blank = makeTab(-1, {
    blank: { typeId: 1, proxyId: null },
    pageSaves: {},
    pages: [page(7, 'Mới', true)],
    activePageId: 7,
  })

  it('marks every tab with the type icon and ID of its account', async () => {
    await setup(mine, undefined, [muse, blank])
    const tabs = screen.getAllByRole('tab')
    expect(tabs.map((t) => t.textContent)).toEqual([
      'Facebook · #12 (Acc 12) - user12',
      'Messenger · #12 (Acc 12) - user12',
      'Muse · #4 (Video 1) - user4',
      'Mới · Trống',
    ])
    const boxes = tabs.map((t) => t.closest('.page-tab')!)
    expect(boxes.map((b) => b.querySelector('.page-tab-owner')?.textContent)).toEqual([
      '#12',
      '#12',
      '#4',
      undefined,
    ])
    expect(boxes.every((b) => b.querySelector('.type-icon'))).toBe(true)
    // Trang đang xem của tài khoản khác không phải là tab đang xem.
    expect(tabs.map((t) => t.getAttribute('aria-selected'))).toEqual([
      'false',
      'true',
      'false',
      'false',
    ])
  })

  it('looks as before with one account', async () => {
    await setup(mine)
    expect(document.querySelector('.page-tab-owner, .page-tab .type-icon')).toBeNull()
  })

  it('switches to and closes tabs of other accounts, a main tab only when it is the last', async () => {
    const { onActivate, onClose, user } = await setup(mine, undefined, [muse])
    await user.click(screen.getByRole('tab', { name: /^Muse/ }))
    expect(onActivate).toHaveBeenCalledWith(4, 9)
    await user.click(screen.getByRole('button', { name: 'Đóng tab Muse' }))
    expect(onClose).toHaveBeenCalledWith(4, 9)
    expect(screen.queryByRole('button', { name: 'Đóng tab Facebook' })).toBeNull()
  })
})
