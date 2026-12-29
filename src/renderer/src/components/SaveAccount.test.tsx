import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { AppApi } from '../../../shared/ipc-contract'
import type { AccountType, PageSave, SaveCheck, SaveResult, TabState } from '../../../shared/types'
import { initI18n } from '../i18n'
import { makeAccount, makeTab } from '../test-accounts'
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
  type(2, 'Muse', 'https://muse.ai/'),
  type(3, 'Muse phim', 'https://muse.ai/phim'),
]
const accounts = [makeAccount(17, { nickname: 'Shop A' })]
const page = (id: number, url: string, home = false) => ({
  id,
  home,
  url,
  title: `Tab ${id}`,
  loading: false,
})
const unsaved = (typeIds: number[]): PageSave => ({ kind: 'unsaved', typeIds, own: false })
/** Trình duyệt của #4: 1 Facebook, 2 trang lạ, 3 đã lưu, 4 hai loại cùng khớp, 5 trang đăng nhập Google. */
const tabOn = (activePageId: number): TabState =>
  makeTab(4, {
    pageSaves: {
      1: unsaved([1]),
      2: unsaved([]),
      3: { kind: 'account', accountId: 17 },
      4: unsaved([3, 2]),
      5: { kind: 'none' },
    },
    pages: [
      page(1, 'https://www.facebook.com/', true),
      page(2, 'https://mail.test/inbox?x=1'),
      page(3, 'https://www.facebook.com/x'),
      page(4, 'https://muse.ai/'),
      page(5, 'https://accounts.google.com/'),
    ],
    activePageId,
  })
const ready: SaveCheck = { signIn: 'in', existing: null, move: 'no' }
const result: SaveResult = { accountId: 21, moved: false }

async function setup(tab = tabOn(1), check: Partial<SaveCheck> = {}, api: Partial<AppApi> = {}) {
  const i18n = await initI18n()
  window.api = createMockApi({
    checkSaveAccount: vi.fn().mockResolvedValue({ ...ready, ...check }),
    saveAccountFromPage: vi.fn().mockResolvedValue(result),
    ...api,
  })
  const onSaved = vi.fn()
  const onPopupChange = vi.fn()
  const ui = (next: TabState) => (
    <I18nextProvider i18n={i18n}>
      <SaveAccount
        tab={next}
        types={types}
        accounts={accounts}
        onSaved={onSaved}
        onPopupChange={onPopupChange}
      />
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
const FACEBOOK = 'Lưu tài khoản Facebook'
const button = (name = FACEBOOK) => screen.getByRole('button', { name })
const inDialog = () => within(screen.getByRole('dialog'))
const save = () => window.api.saveAccountFromPage

afterEach(() => vi.restoreAllMocks())

describe('SaveAccount', () => {
  it('names the type of the page, with its icon in front', async () => {
    await setup()
    const face = button()
    expect(face.title).toBe(FACEBOOK)
    expect(face.firstElementChild?.className).toContain('type-icon')
    // Cửa sổ hẹp ẩn riêng phần tên loại bằng CSS.
    expect(face.querySelector('.save-account-type')?.textContent).toContain('Facebook')
  })

  it('names no type when none or several match', async () => {
    const { show } = await setup(tabOn(2))
    expect(button('Lưu tài khoản').querySelector('.type-icon')).toBeNull()
    show(tabOn(4))
    expect(button('Lưu tài khoản')).toBeTruthy()
  })

  it('is absent on pages that belong to an account or cannot be saved', async () => {
    const { show } = await setup(tabOn(3))
    expect(screen.queryByRole('button')).toBeNull()
    show(tabOn(5))
    expect(screen.queryByRole('button')).toBeNull()
    show({ ...tabOn(1), pageSaves: {} })
    expect(screen.queryByRole('button')).toBeNull()
    show(tabOn(1))
    expect(button()).toBeTruthy()
  })

  it('checks, then saves at once when there is nothing to ask', async () => {
    const { user, onSaved, onPopupChange } = await setup()
    await user.click(button())
    expect(window.api.checkSaveAccount).toHaveBeenCalledExactlyOnceWith(4, 1, { typeId: 1 })
    expect(save()).toHaveBeenCalledExactlyOnceWith(4, 1, { typeId: 1 }, {})
    expect(onSaved).toHaveBeenCalledExactlyOnceWith(result)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(onPopupChange).not.toHaveBeenCalledWith(true)
  })

  it('cannot be pressed twice while saving', async () => {
    let finish: (r: SaveResult) => void = () => undefined
    const { user } = await setup(
      tabOn(1),
      {},
      {
        saveAccountFromPage: vi.fn(() => new Promise<SaveResult>((r) => (finish = r))),
      },
    )
    await user.click(button())
    expect(button().hasAttribute('disabled')).toBe(true)
    expect(button().getAttribute('aria-busy')).toBe('true')
    await act(() => Promise.resolve(finish(result)))
    expect(button().hasAttribute('disabled')).toBe(false)
  })

  it('says so when saving fails, until the next try or another tab', async () => {
    const { user, onSaved, show } = await setup(
      tabOn(1),
      {},
      {
        checkSaveAccount: vi.fn().mockRejectedValue(new Error('x')),
      },
    )
    await user.click(button())
    expect((await screen.findByRole('alert')).textContent).toContain(
      'Chưa lưu được tài khoản. Thử lại.',
    )
    expect(onSaved).not.toHaveBeenCalled()
    show(tabOn(2))
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('stops when the page is signed out', async () => {
    const { user, onPopupChange } = await setup(tabOn(1), { signIn: 'out' })
    await user.click(button())
    expect(screen.getByRole('dialog', { name: 'Chưa đăng nhập Facebook' })).toBeTruthy()
    expect(onPopupChange).toHaveBeenLastCalledWith(true)
    await user.click(document.querySelector('.dialog-footer button')!)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(onPopupChange).toHaveBeenLastCalledWith(false)
    expect(save()).not.toHaveBeenCalled()
  })

  it('asks one question after another and sends every answer', async () => {
    const { user, onSaved } = await setup(tabOn(1), {
      signIn: 'maybeOut',
      existing: { accountId: 17, open: false },
      move: 'warn',
    })
    await user.click(button())
    await user.click(inDialog().getByRole('button', { name: 'Vẫn lưu' }))
    expect(screen.getByRole('dialog').textContent).toContain('#17 (Shop A)')
    await user.click(inDialog().getByRole('button', { name: 'Cập nhật #17' }))
    expect(save()).not.toHaveBeenCalled()
    await user.click(inDialog().getByRole('button', { name: 'Lưu và chuyển' }))
    expect(save()).toHaveBeenCalledExactlyOnceWith(
      4,
      1,
      { typeId: 1 },
      { signIn: true, account: 17, move: true },
    )
    expect(window.api.checkSaveAccount).toHaveBeenCalledTimes(1)
    expect(onSaved).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('forgets the answers when cancelled', async () => {
    const { user } = await setup(tabOn(1), { signIn: 'maybeOut', move: 'warn' })
    await user.click(button())
    await user.click(inDialog().getByRole('button', { name: 'Vẫn lưu' }))
    await user.click(inDialog().getByRole('button', { name: 'Hủy' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(save()).not.toHaveBeenCalled()
    await user.click(button())
    expect(screen.getByRole('dialog', { name: 'Có vẻ chưa đăng nhập' })).toBeTruthy()
  })

  it('keeps the question open and says so when saving fails after an answer', async () => {
    const save = vi.fn().mockRejectedValueOnce(new Error('x')).mockResolvedValue(result)
    const { user, onSaved } = await setup(tabOn(1), { move: 'warn' }, { saveAccountFromPage: save })
    await user.click(button())
    await user.click(inDialog().getByRole('button', { name: 'Lưu và chuyển' }))
    expect((await inDialog().findByRole('alert')).textContent).toContain('Chưa lưu được')
    await user.click(inDialog().getByRole('button', { name: 'Lưu và chuyển' }))
    expect(onSaved).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('asks which type when several share the site', async () => {
    const { user, onPopupChange } = await setup(tabOn(4))
    await user.click(button('Lưu tài khoản'))
    expect(window.api.checkSaveAccount).not.toHaveBeenCalled()
    expect(onPopupChange).toHaveBeenLastCalledWith(true)
    expect(inDialog().getAllByRole('option')).toHaveLength(2)
    await user.click(inDialog().getByRole('button', { name: 'Lưu tài khoản' }))
    // Loại đứng đầu là loại ưu tiên.
    expect(save()).toHaveBeenCalledExactlyOnceWith(4, 4, { typeId: 3 }, {})
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('asks for the type on an unknown site, then goes on with the other questions', async () => {
    const { user } = await setup(tabOn(2), { signIn: 'maybeOut' })
    await user.click(button('Lưu tài khoản'))
    const target = { name: 'mail.test', homeUrl: 'https://mail.test/' }
    await user.click(inDialog().getByRole('button', { name: 'Lưu tài khoản' }))
    expect(window.api.checkSaveAccount).toHaveBeenCalledExactlyOnceWith(4, 2, target)
    // Một hộp một lúc: hộp hỏi loại đã đóng.
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    await user.click(inDialog().getByRole('button', { name: 'Vẫn lưu' }))
    // Main tự tạo loại mới, giao diện không tạo trước.
    expect(window.api.createAccountType).not.toHaveBeenCalled()
    expect(save()).toHaveBeenCalledExactlyOnceWith(4, 2, target, { signIn: true })
  })

  it('stays in the type dialog when the check fails', async () => {
    const { user } = await setup(
      tabOn(2),
      {},
      {
        checkSaveAccount: vi.fn().mockRejectedValue(new Error('x')),
      },
    )
    await user.click(button('Lưu tài khoản'))
    await user.click(inDialog().getByRole('button', { name: 'Lưu tài khoản' }))
    expect((await inDialog().findByRole('alert')).textContent).toContain('Chưa lưu được')
  })

  it('stops hiding the page when it goes away or another tab is shown', async () => {
    const { user, onPopupChange, show, unmount } = await setup(tabOn(2))
    await user.click(button('Lưu tài khoản'))
    show(tabOn(1))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(onPopupChange).toHaveBeenLastCalledWith(false)
    show(tabOn(2))
    await user.click(button('Lưu tài khoản'))
    expect(onPopupChange).toHaveBeenLastCalledWith(true)
    unmount()
    expect(onPopupChange).toHaveBeenLastCalledWith(false)
  })
})
