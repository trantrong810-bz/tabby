import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AppApi } from '../../../shared/ipc-contract'
import type { AccountType, TabState } from '../../../shared/types'
import { initI18n } from '../i18n'
import { makeTab } from '../test-accounts'
import { createMockApi } from '../test-api'
import { SaveAccount } from './SaveAccount'

const type = (id: number, name: string, homeUrl: string): AccountType => ({
  id,
  name,
  homeUrl,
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
const types = [
  type(1, 'Facebook', 'https://www.facebook.com/'),
  type(2, 'Shop', 'https://www.facebook.com/shop'),
]
const page = (id: number, url: string, home = false) => ({
  id,
  home,
  url,
  title: `Tab ${id}`,
  loading: false,
})
const blankTab = (patch: Partial<TabState> = {}): TabState =>
  makeTab(-1, {
    blank: { typeId: 2, saved: { 1: null, 2: null, 3: 17 }, proxyId: null },
    pages: [
      page(1, 'https://www.facebook.com/', true),
      page(2, 'https://mail.test/inbox?x=1'),
      page(3, 'https://muse.ai/'),
    ],
    activePageId: 1,
    ...patch,
  })

async function setup(tab = blankTab(), api: Partial<AppApi> = {}) {
  const i18n = await initI18n()
  window.api = createMockApi(api)
  const onSaved = vi.fn()
  const onPopupChange = vi.fn()
  const ui = (next: TabState) => (
    <I18nextProvider i18n={i18n}>
      <SaveAccount tab={next} types={types} onSaved={onSaved} onPopupChange={onPopupChange} />
    </I18nextProvider>
  )
  const view = render(ui(tab))
  return {
    onSaved,
    onPopupChange,
    unmount: view.unmount,
    show: (next: TabState) => view.rerender(ui(next)),
    user: userEvent.setup(),
  }
}
const button = () => screen.getByRole('button', { name: 'Lưu tài khoản' })
const onMail = blankTab({ activePageId: 2 })

afterEach(() => vi.restoreAllMocks())

describe('SaveAccount', () => {
  it('saves the page on screen, preferring the type the browser belongs to', async () => {
    const { user, onSaved } = await setup()
    await user.click(button())
    expect(window.api.saveAccountFromPage).toHaveBeenCalledExactlyOnceWith(-1, 1, 2)
    expect(onSaved).toHaveBeenCalledExactlyOnceWith(17)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('shows the saved id instead of the button', async () => {
    const { show } = await setup(blankTab({ activePageId: 3 }))
    expect(screen.getByText('Đã lưu #17')).toBeTruthy()
    expect(screen.queryByRole('button')).toBeNull()
    show(blankTab())
    expect(button()).toBeTruthy()
  })

  it('cannot be pressed twice while saving', async () => {
    let finish: (id: number) => void = () => undefined
    const { user } = await setup(blankTab(), {
      saveAccountFromPage: vi.fn(() => new Promise<number>((r) => (finish = r))),
    })
    await user.click(button())
    expect(button().hasAttribute('disabled')).toBe(true)
    expect(button().getAttribute('aria-busy')).toBe('true')
    await act(() => Promise.resolve(finish(17)))
    expect(button().hasAttribute('disabled')).toBe(false)
  })

  it('says so when saving fails, until the next try or another tab', async () => {
    const { user, onSaved, show } = await setup(blankTab(), {
      saveAccountFromPage: vi.fn().mockRejectedValue(new Error('x')),
    })
    await user.click(button())
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Chưa lưu được tài khoản. Thử lại.',
    )
    expect(onSaved).not.toHaveBeenCalled()
    show(onMail)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('asks for the type when the address matches none, and hides the page meanwhile', async () => {
    const { user, onSaved, onPopupChange } = await setup(onMail)
    await user.click(button())
    const dialog = screen.getByRole('dialog', { name: 'Lưu thành tài khoản của loại nào?' })
    expect(window.api.saveAccountFromPage).not.toHaveBeenCalled()
    expect(onPopupChange).toHaveBeenLastCalledWith(true)
    await user.selectOptions(
      within(dialog).getByLabelText('Loại tài khoản'),
      within(dialog).getByRole('option', { name: 'Facebook' }),
    )
    await user.click(within(dialog).getByRole('button', { name: 'Lưu tài khoản' }))
    expect(window.api.saveAccountFromPage).toHaveBeenCalledExactlyOnceWith(-1, 2, 1)
    expect(window.api.createAccountType).not.toHaveBeenCalled()
    expect(onSaved).toHaveBeenCalledExactlyOnceWith(17)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(onPopupChange).toHaveBeenLastCalledWith(false)
  })

  it('creates the new type once even when saving has to be retried', async () => {
    const save = vi.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValue(21)
    const create = vi.fn().mockResolvedValue(type(9, 'mail.test', 'https://mail.test/'))
    const { user, onSaved } = await setup(onMail, {
      saveAccountFromPage: save,
      createAccountType: create,
    })
    await user.click(button())
    const submit = () =>
      user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Lưu tài khoản' }))
    await submit()
    expect(await screen.findByRole('alert')).toBeTruthy()
    await submit()
    expect(create).toHaveBeenCalledExactlyOnceWith({
      name: 'mail.test',
      homeUrl: 'https://mail.test/',
    })
    expect(save).toHaveBeenLastCalledWith(-1, 2, 9)
    expect(onSaved).toHaveBeenCalledExactlyOnceWith(21)
  })

  it('stops hiding the page when it goes away or another tab is shown', async () => {
    const { user, onPopupChange, show, unmount } = await setup(onMail)
    await user.click(button())
    show(blankTab())
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(onPopupChange).toHaveBeenLastCalledWith(false)
    show(onMail)
    await user.click(button())
    expect(onPopupChange).toHaveBeenLastCalledWith(true)
    unmount()
    expect(onPopupChange).toHaveBeenLastCalledWith(false)
  })
})
