import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { AccountType } from '../../../shared/types'
import { initI18n } from '../i18n'
import { makeAccount } from '../test-accounts'
import { AccountPicker } from './AccountPicker'
import { CoversProbe, pageCovers } from '../test-covers'

const type = (id: number, name: string): AccountType => ({
  id,
  name,
  homeUrl: 'https://example.com/',
  color: null,
  icon: null,
  autoIcon: null,
  iconBg: null,
  sortOrder: id,
  mcpEnabled: false,
  mcpPageControl: false,
  aiNotes: '',
  identityCookie: '',
  updatedAt: '',
})

const types = [type(1, 'Facebook'), type(2, 'Muse')]
const accounts = [
  makeAccount(1, { nickname: 'Shop A' }),
  makeAccount(2, { nickname: 'Shop B' }),
  makeAccount(3, { nickname: '', username: 'c@x.vn' }),
  makeAccount(11, { nickname: 'Video', typeId: 2 }),
]
const slots: Record<number, number> = { 1: 1, 11: 3 }

async function setup() {
  const i18n = await initI18n()
  const onPick = vi.fn()
  const view = render(
    <I18nextProvider i18n={i18n}>
      <CoversProbe>
        <AccountPicker
          types={types}
          accounts={accounts}
          current={accounts[0]!}
          slotFor={(id) => slots[id] ?? null}
          onPick={onPick}
        />
        <button type="button">ngoài</button>
      </CoversProbe>
    </I18nextProvider>,
  )
  const user = userEvent.setup()
  const button = screen.getByRole('button', { name: 'Đổi tài khoản: #1 (Shop A)' })
  /** Gỡ ô chọn khỏi màn, phần đếm che trang vẫn còn. */
  const remove = () =>
    view.rerender(
      <I18nextProvider i18n={i18n}>
        <CoversProbe>{null}</CoversProbe>
      </I18nextProvider>,
    )
  return { ...view, remove, onPick, user, button }
}

const options = () => screen.getAllByRole('option').map((o) => o.textContent)
const search = () => screen.getByRole('combobox', { name: 'Tìm tài khoản' })
const activeOption = () => document.getElementById(search().getAttribute('aria-activedescendant')!)

describe('AccountPicker', () => {
  it('shows the id and the name of the current account apart, so only the name is cut', async () => {
    const { button } = await setup()
    expect(button.getAttribute('aria-expanded')).toBe('false')
    expect(button.getAttribute('title')).toBe('Đổi tài khoản: #1 (Shop A)')
    expect(button.querySelector('.picker-id')!.textContent).toBe('#1')
    expect(button.querySelector('.picker-name')!.textContent).toBe('(Shop A)')
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('opens a list of every type, says what is being viewed and where others are open', async () => {
    const { button, user } = await setup()
    await user.click(button)
    expect(button.getAttribute('aria-expanded')).toBe('true')
    expect(pageCovers().dialogOpen).toBe(true)
    expect(document.activeElement).toBe(search())
    const list = screen.getByRole('listbox', { name: 'Chọn tài khoản cho tab này' })
    const facebook = within(list).getByRole('group', { name: 'Facebook' })
    expect(within(facebook).getAllByRole('option')).toHaveLength(3)
    expect(
      within(within(list).getByRole('group', { name: 'Muse' })).getAllByRole('option'),
    ).toHaveLength(1)
    expect(options()).toEqual([
      '#1(Shop A)đang xem',
      '#2(Shop B)',
      '#3- c@x.vn',
      '#11(Video)mở ở số 3',
    ])
    expect(activeOption()!.textContent).toContain('#1')
    expect(activeOption()!.getAttribute('aria-selected')).toBe('true')
  })

  it('filters while typing and says when nothing matches', async () => {
    const { button, user } = await setup()
    await user.click(button)
    await user.type(search(), 'shop')
    expect(options()).toEqual(['#1(Shop A)đang xem', '#2(Shop B)'])
    await user.clear(search())
    await user.type(search(), 'zzz')
    expect(screen.queryAllByRole('option')).toHaveLength(0)
    expect(screen.getByRole('status').textContent).toBe('Không có tài khoản nào khớp.')
    await user.keyboard('{Enter}')
    expect(screen.getByRole('listbox')).toBeTruthy()
  })

  it('picks with a click, closes, and gives the focus back to the button', async () => {
    const { button, user, onPick } = await setup()
    await user.click(button)
    await user.click(screen.getByRole('option', { name: /Shop B/ }))
    expect(onPick).toHaveBeenCalledWith(accounts[1])
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(pageCovers().hidden).toBe(false)
    expect(document.activeElement).toBe(button)
  })

  it('works with the keyboard alone, wrapping across types', async () => {
    const { button, user, onPick } = await setup()
    button.focus()
    await user.keyboard('{Enter}')
    await user.keyboard('{ArrowUp}')
    expect(activeOption()!.textContent).toContain('#11')
    await user.keyboard('{ArrowDown}{ArrowDown}{Enter}')
    expect(onPick).toHaveBeenCalledWith(accounts[1])
    // Gõ chữ: mục đầu của kết quả được chọn sẵn.
    await user.keyboard('{Enter}')
    await user.type(search(), 'video')
    await user.keyboard('{Enter}')
    expect(onPick).toHaveBeenLastCalledWith(accounts[3])
  })

  it('choosing the account being viewed only closes the list', async () => {
    const { button, user, onPick } = await setup()
    await user.click(button)
    await user.keyboard('{Enter}')
    expect(onPick).not.toHaveBeenCalled()
    expect(screen.queryByRole('listbox')).toBeNull()
  })

  it('closes with Esc (without reaching the window), Tab, a click outside or the button', async () => {
    const { button, user, onPick } = await setup()
    const onWindowKey = vi.fn()
    window.addEventListener('keydown', onWindowKey)
    await user.click(button)
    onWindowKey.mockClear()
    await user.keyboard('{Escape}')
    window.removeEventListener('keydown', onWindowKey)
    expect(onWindowKey).not.toHaveBeenCalled()
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(document.activeElement).toBe(button)

    await user.click(button)
    await user.tab()
    expect(screen.queryByRole('listbox')).toBeNull()

    await user.click(button)
    fireEvent.pointerDown(screen.getByRole('button', { name: 'ngoài' }))
    expect(screen.queryByRole('listbox')).toBeNull()

    await user.click(button)
    await user.click(button)
    expect(screen.queryByRole('listbox')).toBeNull()
    expect(onPick).not.toHaveBeenCalled()
  })

  it('starts with an empty search every time and tells the app when it goes away while open', async () => {
    const { button, user, remove } = await setup()
    await user.click(button)
    await user.type(search(), 'shop')
    await user.keyboard('{Escape}')
    await user.click(button)
    expect((search() as HTMLInputElement).value).toBe('')
    remove()
    expect(pageCovers().hidden).toBe(false)
  })
})
