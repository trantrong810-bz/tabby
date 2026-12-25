import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { AccountType } from '../../../shared/types'
import { initI18n } from '../i18n'
import { createMockApi } from '../test-api'
import { makeAccount } from '../test-accounts'
import { resetSessionSelection } from '../accounts-view-state'
import { AccountsScreen } from './AccountsScreen'

// docs/plans/xuat-tai-khoan.md: nút "Xuất tài khoản" và mục menu chuột phải.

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

const SAVED = { status: 'saved', count: 2, droppedCookies: 0, skippedCookieRows: 0 } as const

async function setup(exportAccountsFile = vi.fn().mockResolvedValue(SAVED), pinEnabled = true) {
  window.localStorage.clear()
  resetSessionSelection()
  window.api = createMockApi({
    getAccountColumns: vi.fn().mockResolvedValue(['id', 'nickname']),
    exportAccountsFile,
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
        statusFor={() => null}
        memoryFor={() => null}
        onOpenAccount={vi.fn()}
        onEditAccount={vi.fn()}
        onDataChanged={vi.fn()}
        onTrashAccounts={vi.fn().mockResolvedValue(undefined)}
        onManageTypes={vi.fn()}
        onAddAccount={vi.fn()}
        onClose={vi.fn()}
        pinEnabled={pinEnabled}
      />
    </I18nextProvider>,
  )
  await screen.findByText('#1')
  return { user: userEvent.setup(), exportAccountsFile }
}

const pick = async (user: ReturnType<typeof userEvent.setup>, id: number) => {
  await user.keyboard('{Control>}')
  await user.click(screen.getByText(`#${id}`))
  await user.keyboard('{/Control}')
}

/** Nút Nhập/Xuất mở menu (gộp hai nút, 2026-12-25). */
const openExportDialog = async (user: ReturnType<typeof userEvent.setup>) => {
  await user.click(screen.getByRole('button', { name: 'Nhập/Xuất' }))
  await user.click(screen.getByRole('menuitem', { name: 'Xuất tài khoản' }))
}

describe('AccountsScreen: account export', () => {
  beforeEach(() => vi.clearAllMocks())

  it('exports every account shown when nothing is selected, after the PIN', async () => {
    const { user, exportAccountsFile } = await setup()
    await openExportDialog(user)
    const dialog = screen.getByRole('dialog', { name: 'Xuất tài khoản' })
    expect(within(dialog).getByText('Xuất 3 tài khoản đang hiện ra file CSV.')).toBeTruthy()
    expect(within(dialog).getByText(/mật khẩu ở dạng chữ thường/)).toBeTruthy()
    await user.keyboard('123456')
    expect(exportAccountsFile).toHaveBeenCalledWith([1, 2, 3], '123456')
    expect((await screen.findByRole('status')).textContent).toBe('Đã xuất 2 tài khoản.')
    expect(screen.queryByRole('dialog', { name: 'Xuất tài khoản' })).toBeNull()
  })

  it('exports only the selected rows and asks again on a wrong PIN', async () => {
    const exportAccountsFile = vi
      .fn()
      .mockResolvedValueOnce({ status: 'wrongPin', retryAfterMs: 3000 })
      .mockResolvedValueOnce(SAVED)
    const { user } = await setup(exportAccountsFile)
    await pick(user, 3)
    await pick(user, 1)
    await openExportDialog(user)
    const dialog = screen.getByRole('dialog', { name: 'Xuất tài khoản' })
    expect(within(dialog).getByText('Xuất 2 tài khoản đang chọn ra file CSV.')).toBeTruthy()
    await user.keyboard('111111')
    // Theo thứ tự đang hiện trên bảng, không theo thứ tự bấm.
    expect(exportAccountsFile).toHaveBeenCalledWith([1, 3], '111111')
    expect((await within(dialog).findByRole('alert')).textContent).toBe(
      'Mã PIN không đúng. Thử lại sau 3 giây.',
    )
    await user.keyboard('222222')
    expect(exportAccountsFile).toHaveBeenLastCalledWith([1, 3], '222222')
    expect((await screen.findByRole('status')).textContent).toBe('Đã xuất 2 tài khoản.')
  })

  it('without a PIN only asks to confirm, and reports cookies left out', async () => {
    const { user, exportAccountsFile } = await setup(
      vi.fn().mockResolvedValue({ ...SAVED, droppedCookies: 3, skippedCookieRows: 1 }),
      false,
    )
    await openExportDialog(user)
    const dialog = screen.getByRole('dialog', { name: 'Xuất tài khoản' })
    expect(within(dialog).queryByLabelText(/Mã PIN/)).toBeNull()
    await user.click(within(dialog).getByRole('button', { name: 'Chọn nơi lưu' }))
    expect(exportAccountsFile).toHaveBeenCalledWith([1, 2, 3], null)
    expect((await screen.findByRole('status')).textContent).toBe(
      'Đã xuất 2 tài khoản. Bỏ 3 cookie không đúng định dạng. 1 tài khoản có quá nhiều cookie nên không kèm cookie.',
    )
  })

  it('the right-click menu exports the rows it acts on', async () => {
    const { user, exportAccountsFile } = await setup(vi.fn().mockResolvedValue(SAVED), false)
    await user.pointer({ keys: '[MouseRight]', target: screen.getByText('#2') })
    await user.click(screen.getByRole('menuitem', { name: 'Hiện thêm lựa chọn' }))
    await user.click(screen.getByRole('menuitem', { name: 'Xuất 1 tài khoản ra CSV' }))
    const dialog = screen.getByRole('dialog', { name: 'Xuất tài khoản' })
    expect(within(dialog).getByText('Xuất 1 tài khoản đang chọn ra file CSV.')).toBeTruthy()
    await user.click(within(dialog).getByRole('button', { name: 'Chọn nơi lưu' }))
    expect(exportAccountsFile).toHaveBeenCalledWith([2], null)
  })

  it('a canceled save dialog closes quietly', async () => {
    const { user } = await setup(vi.fn().mockResolvedValue({ status: 'canceled' }), false)
    await openExportDialog(user)
    await user.click(screen.getByRole('button', { name: 'Chọn nơi lưu' }))
    expect(screen.queryByRole('dialog', { name: 'Xuất tài khoản' })).toBeNull()
    expect(screen.queryByRole('status')).toBeNull()
  })
})
