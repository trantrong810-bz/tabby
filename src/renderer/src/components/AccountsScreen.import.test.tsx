import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccountType, TabStatus } from '../../../shared/types'
import { initI18n } from '../i18n'
import { createMockApi } from '../test-api'
import { makeAccount } from '../test-accounts'
import { resetSessionSelection } from '../accounts-view-state'
import { AccountsScreen } from './AccountsScreen'
import type { CookieDialogProps } from './CookieDialog'

// Task 4 của docs/plans/nhap-tai-khoan.md: nút "Nhập tài khoản", lọc tài khoản vừa nhập, cột Cookie
// mở hộp Cookie đầy đủ. Hai hộp con được thay bằng bản giả để kiểm phần nối dây.
vi.mock('./AccountImportDialog', () => ({
  AccountImportDialog: (props: {
    onClose: () => void
    onOpenAccount: (id: number) => void
    onViewImported: (ids: number[]) => void
  }) => (
    <div role="dialog" aria-label="Nhập tài khoản">
      <button type="button" onClick={() => props.onViewImported([1, 3])}>
        fake-view
      </button>
      <button type="button" onClick={() => props.onOpenAccount(2)}>
        fake-open
      </button>
      <button type="button" onClick={props.onClose}>
        fake-close
      </button>
    </div>
  ),
}))

const cookieProps: CookieDialogProps[] = []
vi.mock('./CookieDialog', () => ({
  CookieDialog: (props: CookieDialogProps) => {
    cookieProps.push(props)
    return (
      <div role="dialog" aria-label={`cookie ${props.accountId}`}>
        {props.onReloadTab && (
          <button type="button" onClick={props.onReloadTab}>
            fake-reload
          </button>
        )}
        <button type="button" onClick={props.onClose}>
          fake-close
        </button>
      </div>
    )
  },
}))

const type = (id: number, name: string): AccountType => ({
  id,
  name,
  homeUrl: 'https://x.test/',
  color: null,
  icon: null,
  autoIcon: null,
  iconBg: null,
  sortOrder: id,
  mcpEnabled: false,
  mcpPageControl: false,
  aiNotes: '',
  identityCookie: '',
  updatedAt: '2026-12-22T00:00:00.000Z',
})

const accounts = [
  makeAccount(1, { typeId: 1, nickname: 'Lan' }),
  makeAccount(2, { typeId: 1, nickname: 'Minh' }),
  makeAccount(3, { typeId: 2, nickname: 'Muse 1' }),
]

async function setup(status: Record<number, TabStatus> = {}) {
  window.localStorage.clear()
  resetSessionSelection()
  cookieProps.length = 0
  window.api = createMockApi({
    getAccountColumns: vi.fn().mockResolvedValue(['id', 'nickname', 'cookies']),
    getCookieCounts: vi.fn((typeId: number) =>
      Promise.resolve<Record<number, number>>(typeId === 1 ? { 1: 5, 2: 0 } : { 3: 7 }),
    ),
    reload: vi.fn().mockResolvedValue(undefined),
  })
  const i18n = await initI18n()
  render(
    <I18nextProvider i18n={i18n}>
      <AccountsScreen
        types={[type(1, 'Facebook'), type(2, 'Muse')]}
        accounts={accounts}
        proxies={[]}
        initialProxyId={null}
        initialTypeId={null}
        statusFor={(id) => status[id] ?? null}
        memoryFor={() => null}
        onOpenAccount={vi.fn()}
        onEditAccount={vi.fn()}
        onDataChanged={vi.fn()}
        onTrashAccounts={vi.fn().mockResolvedValue(undefined)}
        onManageTypes={vi.fn()}
        onAddAccount={vi.fn()}
        onClose={vi.fn()}
      />
    </I18nextProvider>,
  )
  await screen.findByText('#1')
  return userEvent.setup()
}

const shownIds = (): string[] =>
  screen
    .getAllByRole('row')
    .slice(1)
    .map((r) => within(r).getAllByRole('cell')[0]!.textContent ?? '')

/** Nút Nhập/Xuất mở menu (gộp hai nút, 2026-12-25). */
const openImportDialog = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: 'Nhập/Xuất' }))
  await user.click(screen.getByRole('menuitem', { name: 'Nhập tài khoản' }))
}

describe('AccountsScreen: account import and cookie column', () => {
  beforeEach(() => vi.clearAllMocks())

  it('opens the import dialog from the toolbar and closes it', async () => {
    const user = await setup()
    await openImportDialog(user)
    expect(screen.getByRole('dialog', { name: 'Nhập tài khoản' })).toBeTruthy()
    const before = vi.mocked(window.api.getCookieCounts).mock.calls.length
    await user.click(screen.getByRole('button', { name: 'fake-close' }))
    expect(screen.queryByRole('dialog', { name: 'Nhập tài khoản' })).toBeNull()
    // Tài khoản vừa nhập có cookie: đếm lại mọi loại để cột Cookie có số.
    await waitFor(() =>
      expect(vi.mocked(window.api.getCookieCounts).mock.calls.length).toBe(before + 2),
    )
  })

  it('"Xem tài khoản vừa nhập" shows only those accounts until the chip is cleared', async () => {
    const user = await setup()
    await openImportDialog(user)
    await user.click(screen.getByRole('button', { name: 'fake-view' }))
    expect(screen.queryByRole('dialog', { name: 'Nhập tài khoản' })).toBeNull()
    expect(shownIds()).toEqual(['#1', '#3'])
    expect(screen.getByText('Vừa nhập: 2 tài khoản')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Bỏ lọc tài khoản vừa nhập' }))
    expect(shownIds()).toEqual(['#1', '#2', '#3'])
  })

  it('clicking an imported ID closes the dialog and selects that account', async () => {
    const user = await setup()
    await openImportDialog(user)
    await user.click(screen.getByRole('button', { name: 'fake-open' }))
    expect(screen.queryByRole('dialog', { name: 'Nhập tài khoản' })).toBeNull()
    expect(screen.getByText('#2').closest('tr')!.getAttribute('aria-selected')).toBe('true')
  })

  it('the cookie count opens the full cookie dialog and recounts after closing', async () => {
    const user = await setup()
    await user.click(await screen.findByRole('button', { name: /^Xem và sửa cookie của .*Lan/ }))
    expect(screen.getByRole('dialog', { name: 'cookie 1' })).toBeTruthy()
    expect(cookieProps.at(-1)).toMatchObject({ accountId: 1, pages: [] })
    expect(cookieProps.at(-1)!.onReloadTab).toBeUndefined()
    const before = vi.mocked(window.api.getCookieCounts).mock.calls.length
    await user.click(screen.getByRole('button', { name: 'fake-close' }))
    expect(screen.queryByRole('dialog', { name: 'cookie 1' })).toBeNull()
    await waitFor(() =>
      expect(vi.mocked(window.api.getCookieCounts).mock.calls.length).toBeGreaterThan(before),
    )
    expect(window.api.getCookieCounts).toHaveBeenLastCalledWith(1)
    // Chỉ đếm lại một loại, số của loại khác phải còn.
    expect(screen.getByRole('button', { name: /^Xem và sửa cookie của .*Muse 1/ })).toBeTruthy()
  })

  it('offers to reload the tab when the account is open', async () => {
    const user = await setup({ 1: 'running' })
    await user.click(await screen.findByRole('button', { name: /^Xem và sửa cookie của .*Lan/ }))
    await user.click(screen.getByRole('button', { name: 'fake-reload' }))
    expect(window.api.reload).toHaveBeenCalledWith(1)
  })

  it('a closed tab (unloaded) gets no reload button', async () => {
    const user = await setup({ 1: 'unloaded' })
    await user.click(await screen.findByRole('button', { name: /^Xem và sửa cookie của .*Lan/ }))
    expect(cookieProps.at(-1)!.onReloadTab).toBeUndefined()
  })
})
