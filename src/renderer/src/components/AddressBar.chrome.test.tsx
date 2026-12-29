import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { AddressSuggestions, TabState } from '../../../shared/types'
import { initI18n } from '../i18n'
import { AddressBar, type AddressBarProps } from './AddressBar'

const base: TabState = {
  id: 1,
  url: 'https://www.facebook.com/groups/abc',
  title: 'Facebook',
  status: 'running' as const,
  loading: false,
  canGoBack: true,
  canGoForward: false,
  pages: [],
  activePageId: 0,
  slot: 1,
  blank: null,
  pageSaves: {},
  zoom: 1,
}

const suggestions: AddressSuggestions = {
  history: [{ url: 'https://shopee.vn/', title: 'Shopee' }],
  search: ['shopee sale', 'shop online'],
}

async function setup(props: Partial<AddressBarProps> = {}, tab: TabState = base) {
  const i18n = await initI18n()
  const handlers = {
    onBack: vi.fn(),
    onForward: vi.fn(),
    onReload: vi.fn(),
    onNavigate: vi.fn(),
    onOpenInNewPage: vi.fn(),
    onPasteAndGo: vi.fn(),
    suggest: vi.fn(() => Promise.resolve(suggestions)),
  }
  const view = render(
    <I18nextProvider i18n={i18n}>
      <AddressBar tab={tab} {...handlers} {...props} />
    </I18nextProvider>,
  )
  const rerender = (next: Partial<AddressBarProps>) =>
    view.rerender(
      <I18nextProvider i18n={i18n}>
        <AddressBar tab={tab} {...handlers} {...props} {...next} />
      </I18nextProvider>,
    )
  const input = screen.getByLabelText<HTMLInputElement>('Địa chỉ trang')
  return { ...handlers, rerender, input, user: userEvent.setup({ delay: null }) }
}

describe('AddressBar như Chrome', () => {
  it('C1: focusing selects the whole address; Escape puts the page address back', async () => {
    const { input, user } = await setup()
    await user.click(input)
    expect(input.selectionStart).toBe(0)
    expect(input.selectionEnd).toBe(input.value.length)
    await user.keyboard('abc')
    expect(input.value).toBe('abc')
    await user.keyboard('{Escape}')
    expect(input.value).toBe(base.url)
  })

  it('C1: a focus request (Ctrl+L, F6) focuses and selects the address', async () => {
    const { input, rerender } = await setup({ focusSignal: 0 })
    expect(document.activeElement).not.toBe(input)
    act(() => rerender({ focusSignal: 1 }))
    expect(document.activeElement).toBe(input)
    expect(input.selectionEnd).toBe(input.value.length)
  })

  it('C2/C3: typing shows page history and Google suggestions; Enter goes to the highlighted one', async () => {
    const { input, user, suggest, onNavigate } = await setup()
    await user.click(input)
    await user.keyboard('shop')
    expect(await screen.findByRole('option', { name: /Shopee/ })).toBeTruthy()
    expect(screen.getByRole('option', { name: /shopee sale/ })).toBeTruthy()
    expect(suggest).toHaveBeenLastCalledWith('shop')
    // Dòng đầu là chữ đã gõ; mũi tên xuống chọn trang lịch sử.
    await user.keyboard('{ArrowDown}')
    expect(input.value).toBe('https://shopee.vn/')
    await user.keyboard('{Enter}')
    expect(onNavigate).toHaveBeenCalledWith('https://shopee.vn/')
  })

  it('C3: clicking a search suggestion searches it', async () => {
    const { input, user, onNavigate } = await setup()
    await user.click(input)
    await user.keyboard('shop')
    await user.click(await screen.findByRole('option', { name: /shopee sale/ }))
    expect(onNavigate).toHaveBeenCalledWith('shopee sale')
  })

  it('Escape first closes the suggestions, then puts the address back', async () => {
    const { input, user } = await setup()
    await user.click(input)
    await user.keyboard('shop')
    await screen.findByRole('listbox')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(input.value).toBe('shop')
    await user.keyboard('{Escape}')
    expect(input.value).toBe(base.url)
  })

  it('C4: shows a padlock for https and "Không an toàn" for http, with the host emphasized', async () => {
    await setup()
    expect(screen.getByLabelText('Kết nối an toàn')).toBeTruthy()
    expect(document.querySelector('.address-host')?.textContent).toBe('www.facebook.com')
    document.body.innerHTML = ''
    await setup({}, { ...base, url: 'http://example.com/a' })
    expect(screen.getByText('Không an toàn')).toBeTruthy()
  })

  it('C5: Alt+Enter opens the typed text in a new page of the account', async () => {
    const { input, user, onOpenInNewPage, onNavigate } = await setup()
    await user.click(input)
    await user.keyboard('giá vàng{Alt>}{Enter}{/Alt}')
    expect(onOpenInNewPage).toHaveBeenCalledWith('giá vàng')
    expect(onNavigate).not.toHaveBeenCalled()
  })

  it('C5: right click offers "Dán và đi tới"', async () => {
    const { input, user, onPasteAndGo } = await setup()
    await user.pointer({ keys: '[MouseRight]', target: input })
    await user.click(screen.getByRole('menuitem', { name: 'Dán và đi tới' }))
    expect(onPasteAndGo).toHaveBeenCalledOnce()
  })

  it('right-click menu works by keyboard: first item focused, arrows move, Esc closes (UI đợt 3, mục 16)', async () => {
    const { input, user } = await setup()
    await user.pointer({ keys: '[MouseRight]', target: input })
    expect(document.activeElement?.textContent).toBe('Chép')
    await user.keyboard('{ArrowDown}')
    expect(document.activeElement?.textContent).toBe('Dán và đi tới')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('menu')).toBeNull()
    expect(document.activeElement).toBe(input)
  })

  it('home page: no suggestions, no paste and go, but padlock and select-all stay', async () => {
    const { input, user, suggest } = await setup({ readOnly: true })
    await user.click(input)
    expect(input.selectionEnd).toBe(input.value.length)
    await user.keyboard('shop')
    expect(suggest).not.toHaveBeenCalled()
    await user.pointer({ keys: '[MouseRight]', target: input })
    expect(screen.queryByRole('menuitem', { name: 'Dán và đi tới' })).toBeNull()
    expect(screen.getByRole('menuitem', { name: 'Chép' })).toBeTruthy()
    expect(screen.getByLabelText('Kết nối an toàn')).toBeTruthy()
  })
})
