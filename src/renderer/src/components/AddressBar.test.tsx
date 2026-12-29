import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { TabState } from '../../../shared/types'
import { initI18n } from '../i18n'
import { AddressBar } from './AddressBar'

const base: TabState = {
  id: 1,
  url: 'https://www.facebook.com/',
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

async function setup(tab: TabState = base) {
  const i18n = await initI18n()
  const handlers = { onBack: vi.fn(), onForward: vi.fn(), onReload: vi.fn(), onNavigate: vi.fn() }
  const view = render(
    <I18nextProvider i18n={i18n}>
      <AddressBar tab={tab} {...handlers} />
    </I18nextProvider>,
  )
  const rerender = (next: TabState) =>
    view.rerender(
      <I18nextProvider i18n={i18n}>
        <AddressBar tab={next} {...handlers} />
      </I18nextProvider>,
    )
  return { ...handlers, rerender, user: userEvent.setup() }
}

describe('AddressBar', () => {
  it('shows the page URL and enables buttons from history state', async () => {
    await setup()
    expect(screen.getByLabelText<HTMLInputElement>('Địa chỉ trang').value).toBe(
      'https://www.facebook.com/',
    )
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Lùi' }).disabled).toBe(false)
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Tiến' }).disabled).toBe(true)
  })

  it('calls back, forward and reload', async () => {
    const { onBack, onReload, user } = await setup({ ...base, canGoForward: true })
    await user.click(screen.getByRole('button', { name: 'Lùi' }))
    await user.click(screen.getByRole('button', { name: 'Tải lại' }))
    expect(onBack).toHaveBeenCalledTimes(1)
    expect(onReload).toHaveBeenCalledTimes(1)
  })

  it('keeps what is being typed when the loading page changes its address', async () => {
    const { rerender, user } = await setup()
    const input = screen.getByLabelText<HTMLInputElement>('Địa chỉ trang')
    await user.click(input)
    // Chưa gõ gì: vẫn chọn hết địa chỉ mới, gõ là thay luôn.
    rerender({ ...base, url: 'https://www.facebook.com/home' })
    expect([input.selectionStart, input.selectionEnd]).toEqual([0, input.value.length])
    await user.keyboard('muse')
    expect(input.value).toBe('muse')
    rerender({ ...base, url: 'https://www.facebook.com/home?x=1' })
    expect(input.value).toBe('muse')
    // Sang trang khác thì hiện địa chỉ của trang đó.
    rerender({ ...base, url: 'https://a.vn/', activePageId: 9 })
    expect(input.value).toBe('https://a.vn/')
  })

  it('navigates to the typed address on Enter', async () => {
    const { onNavigate, user } = await setup()
    const input = screen.getByLabelText('Địa chỉ trang')
    await user.clear(input)
    await user.type(input, '  muse.ai  {Enter}')
    expect(onNavigate).toHaveBeenCalledWith('muse.ai')
  })

  it('navigates to an address typed without https:// (the browser must not block it)', async () => {
    const { onNavigate, user } = await setup()
    const input = screen.getByLabelText<HTMLInputElement>('Địa chỉ trang')
    expect(input.form?.noValidate).toBe(true)
    await user.clear(input)
    await user.type(input, 'google.com{Enter}')
    expect(onNavigate).toHaveBeenCalledWith('google.com')
  })

  it('does not navigate to an empty address', async () => {
    const { onNavigate, user } = await setup()
    const input = screen.getByLabelText('Địa chỉ trang')
    await user.clear(input)
    await user.type(input, '{Enter}')
    expect(onNavigate).not.toHaveBeenCalled()
  })

  it('follows the page URL when it changes', async () => {
    const { rerender } = await setup()
    rerender({ ...base, url: 'https://www.facebook.com/messages' })
    expect(screen.getByLabelText<HTMLInputElement>('Địa chỉ trang').value).toBe(
      'https://www.facebook.com/messages',
    )
  })
})

describe('AddressBar on the home page', () => {
  async function setupReadOnly() {
    const i18n = await initI18n()
    const onNavigate = vi.fn()
    render(
      <I18nextProvider i18n={i18n}>
        <AddressBar
          tab={base}
          readOnly
          onBack={vi.fn()}
          onForward={vi.fn()}
          onReload={vi.fn()}
          onNavigate={onNavigate}
        />
      </I18nextProvider>,
    )
    return { onNavigate, user: userEvent.setup() }
  }

  it('shows the address read-only, still selectable, and never navigates', async () => {
    const { onNavigate, user } = await setupReadOnly()
    const input = screen.getByLabelText<HTMLInputElement>('Địa chỉ trang')
    expect(input.readOnly).toBe(true)
    expect(input.value).toBe('https://www.facebook.com/')
    expect(input.title).toBe('Trang chủ: không đổi được địa chỉ')
    await user.type(input, 'x{Enter}')
    expect(input.value).toBe('https://www.facebook.com/')
    expect(onNavigate).not.toHaveBeenCalled()
  })

  it('keeps back, forward and reload working', async () => {
    await setupReadOnly()
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Lùi' }).disabled).toBe(false)
    expect(screen.getByRole('button', { name: 'Tải lại' })).toBeTruthy()
  })

  it('puts the account picker between reload and the address', async () => {
    const i18n = await initI18n()
    render(
      <I18nextProvider i18n={i18n}>
        <AddressBar
          tab={base}
          accountPicker={<button type="button">chọn</button>}
          onBack={vi.fn()}
          onForward={vi.fn()}
          onReload={vi.fn()}
          onNavigate={vi.fn()}
        />
      </I18nextProvider>,
    )
    const picker = screen.getByRole('button', { name: 'chọn' })
    expect(picker.previousElementSibling).toBe(screen.getByRole('button', { name: 'Tải lại' }))
    expect(picker.nextElementSibling!.contains(screen.getByLabelText('Địa chỉ trang'))).toBe(true)
  })
})

describe('AddressBar zoom', () => {
  it('shows no zoom button at 100%', async () => {
    await setup()
    expect(screen.queryByRole('button', { name: /100%/ })).toBeNull()
  })

  it('shows the zoom level and resets it when pressed', async () => {
    const i18n = await initI18n()
    const onResetZoom = vi.fn()
    render(
      <I18nextProvider i18n={i18n}>
        <AddressBar
          tab={{ ...base, zoom: 1.1 }}
          onBack={vi.fn()}
          onForward={vi.fn()}
          onReload={vi.fn()}
          onNavigate={vi.fn()}
          onResetZoom={onResetZoom}
        />
      </I18nextProvider>,
    )
    const button = screen.getByRole('button', { name: /110%/ })
    expect(button.textContent).toBe('110%')
    await userEvent.setup().click(button)
    expect(onResetZoom).toHaveBeenCalledTimes(1)
  })
})
