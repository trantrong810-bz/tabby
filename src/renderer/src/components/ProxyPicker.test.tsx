import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { ProxyServer } from '../../../shared/types'
import { initI18n } from '../i18n'
import { makeProxy } from '../test-accounts'
import { ProxyPicker } from './ProxyPicker'
import { CoversProbe, pageCovers } from '../test-covers'

const list = [
  makeProxy(1, { name: 'Viettel 1', status: 'ok', latencyMs: 38 }),
  makeProxy(2, { name: 'Viettel 2', status: 'ok', latencyMs: 51 }),
  makeProxy(3, { name: 'Nhà mạng', host: '42.112.5.8', status: 'bad' }),
  makeProxy(4, { name: 'Mới' }),
]

async function setup(current: number | null = 2, proxies: ProxyServer[] = list) {
  const i18n = await initI18n()
  const onPick = vi.fn()
  const onManage = vi.fn()
  const view = render(
    <I18nextProvider i18n={i18n}>
      <CoversProbe>
        <ProxyPicker proxies={proxies} current={current} onPick={onPick} onManage={onManage} />
        <button type="button">ngoài</button>
      </CoversProbe>
    </I18nextProvider>,
  )
  const button = screen.getByRole('button', { name: /^Proxy của tab này/ })
  /** Gỡ ô chọn khỏi màn, phần đếm che trang vẫn còn. */
  const remove = () =>
    view.rerender(
      <I18nextProvider i18n={i18n}>
        <CoversProbe>{null}</CoversProbe>
      </I18nextProvider>,
    )
  return { ...view, remove, user: userEvent.setup(), button, onPick, onManage }
}

const options = () => screen.getAllByRole('option').map((o) => o.textContent)
const search = () => screen.getByRole('combobox', { name: 'Tìm proxy' })
const activeOption = () => document.getElementById(search().getAttribute('aria-activedescendant')!)

describe('ProxyPicker', () => {
  it('names the proxy in use, or says there is none', async () => {
    const { button, unmount } = await setup()
    expect(button.getAttribute('title')).toBe('Proxy của tab này: Viettel 2')
    expect(button.querySelector('.picker-name')!.textContent).toBe('Viettel 2')
    expect(button.querySelector('.proxy-dot.ok')).not.toBeNull()
    expect(button.getAttribute('aria-expanded')).toBe('false')
    unmount()
    const none = await setup(null)
    expect(none.button.querySelector('.picker-name')!.textContent).toBe('Không proxy')
    expect(none.button.querySelector('.proxy-dot')).toBeNull()
  })

  it('marks the button when the proxy in use has failed', async () => {
    const { button } = await setup(3)
    expect(button.querySelector('.proxy-dot.bad')).not.toBeNull()
    expect(button.getAttribute('title')).toBe('Proxy của tab này: Nhà mạng (lỗi)')
  })

  it('treats a proxy that no longer exists as none', async () => {
    const { button } = await setup(99)
    expect(button.querySelector('.picker-name')!.textContent).toBe('Không proxy')
  })

  it('lists no proxy first, then every proxy with its state, starting at the one in use', async () => {
    const { button, user } = await setup()
    await user.click(button)
    expect(pageCovers().dialogOpen).toBe(true)
    expect(document.activeElement).toBe(search())
    expect(screen.getByRole('listbox', { name: 'Chọn proxy cho tab này' })).toBeTruthy()
    expect(options()).toEqual([
      'Không dùng proxy',
      '#1Viettel 138 ms',
      '#2Viettel 2đang dùng',
      '#3Nhà mạnglỗi',
      '#4Mới',
    ])
    expect(activeOption()!.textContent).toContain('#2')
    expect(activeOption()!.getAttribute('aria-selected')).toBe('true')
    const dots = [...document.querySelectorAll('[role=option] .proxy-dot')].map((d) => d.className)
    expect(dots).toEqual(['proxy-dot ok', 'proxy-dot ok', 'proxy-dot bad', 'proxy-dot unknown'])
  })

  it('finds by id, name without accents or address; no proxy only shows without a search', async () => {
    const { button, user } = await setup()
    await user.click(button)
    await user.type(search(), 'nha mang')
    expect(options()).toEqual(['#3Nhà mạnglỗi'])
    await user.clear(search())
    await user.type(search(), '42.112')
    expect(options()).toHaveLength(1)
    await user.clear(search())
    await user.type(search(), '#4')
    expect(options()).toEqual(['#4Mới'])
    await user.clear(search())
    await user.type(search(), 'zzz')
    expect(screen.queryAllByRole('option')).toHaveLength(0)
    expect(screen.getByRole('status').textContent).toBe('Không có proxy nào khớp.')
    await user.keyboard('{Enter}')
    expect(screen.getByRole('listbox')).toBeTruthy()
  })

  it('picks with a click or the keyboard, closes, and gives the focus back', async () => {
    const { button, user, onPick } = await setup()
    await user.click(button)
    await user.click(screen.getByRole('option', { name: /Viettel 1/ }))
    expect(onPick).toHaveBeenLastCalledWith(1)
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(pageCovers().hidden).toBe(false)
    expect(document.activeElement).toBe(button)
    await user.keyboard('{Enter}')
    await user.keyboard('{ArrowUp}{ArrowUp}{Enter}')
    expect(onPick).toHaveBeenLastCalledWith(null)
    await user.keyboard('{Enter}')
    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowDown}{ArrowDown}{Enter}')
    expect(onPick).toHaveBeenLastCalledWith(1)
  })

  it('choosing the proxy in use only closes the list', async () => {
    const { button, user, onPick } = await setup()
    await user.click(button)
    await user.keyboard('{Enter}')
    expect(onPick).not.toHaveBeenCalled()
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('opens the proxy manager, also by keyboard, and says when there is no proxy yet', async () => {
    const { button, user, onManage } = await setup(null, [])
    await user.click(button)
    expect(options()).toEqual(['Không dùng proxy'])
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Quản lý proxy…' }))
    await user.keyboard('{Enter}')
    expect(onManage).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('closes with Esc (without reaching the window), a click outside or the button', async () => {
    const { button, user, onPick, remove } = await setup()
    const onWindowKey = vi.fn()
    window.addEventListener('keydown', onWindowKey)
    await user.click(button)
    onWindowKey.mockClear()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('listbox')).toBeNull()
    await user.click(button)
    await user.tab()
    onWindowKey.mockClear()
    await user.keyboard('{Escape}')
    window.removeEventListener('keydown', onWindowKey)
    expect(onWindowKey).not.toHaveBeenCalled()
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(document.activeElement).toBe(button)
    await user.click(button)
    fireEvent.pointerDown(screen.getByRole('button', { name: 'ngoài' }))
    expect(screen.queryByRole('listbox')).toBeNull()
    await user.click(button)
    await user.click(button)
    expect(screen.queryByRole('listbox')).toBeNull()
    await user.click(button)
    expect((search() as HTMLInputElement).value).toBe('')
    remove()
    expect(pageCovers().hidden).toBe(false)
    expect(onPick).not.toHaveBeenCalled()
  })
})
