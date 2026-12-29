import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type {
  Account,
  AccountType,
  AppBehavior,
  AppBehaviorPatch,
  TabState,
} from '../../../shared/types'
import { initI18n } from '../i18n'
import { createMockApi } from '../test-api'
import { StartupSetting } from './StartupSetting'

const types = [
  { id: 1, name: 'Facebook', icon: null, autoIcon: null },
  { id: 2, name: 'Muse', icon: null, autoIcon: null },
] as unknown as AccountType[]
const account = (id: number, typeId: number, nickname: string) =>
  ({ id, typeId, nickname, username: null, notes: '', tags: [] }) as unknown as Account
const accounts = [account(1, 1, 'Shop A'), account(4, 1, 'Cáo tuyết'), account(12, 2, 'Video 1')]

async function setup(patch: Partial<AppBehavior> = {}, fail = false) {
  const i18n = await initI18n()
  let state: AppBehavior = {
    closeToTray: true,
    startWithWindows: false,
    startupMode: 'continue',
    startupAccounts: [],
    ...patch,
  }
  const setAppBehavior = vi.fn((next: AppBehaviorPatch) => {
    if (fail) return Promise.reject(new Error('x'))
    state = { ...state, ...next }
    return Promise.resolve(state)
  })
  window.api = createMockApi({
    getAppBehavior: () => Promise.resolve(state),
    setAppBehavior,
    listAccountTypes: () => Promise.resolve(types),
    listAccounts: () => Promise.resolve(accounts),
    listTabs: () =>
      Promise.resolve({
        tabs: [
          { id: 12, slot: 3 },
          { id: -1, slot: 1 },
          { id: 1, slot: 2 },
        ] as TabState[],
        activeId: 1,
        pageOrder: [],
      }),
  })
  render(
    <I18nextProvider i18n={i18n}>
      <StartupSetting />
    </I18nextProvider>,
  )
  const radio = (name: string) => screen.getByRole<HTMLInputElement>('radio', { name })
  await waitFor(() => expect(radio('Mở màn chào').disabled).toBe(false))
  return { setAppBehavior, radio, user: userEvent.setup() }
}

const rows = async () =>
  within(await screen.findByRole('list', { name: 'Tài khoản mở khi khởi động' }))
    .getAllByRole('listitem')
    .map((row) => row.textContent)

describe('StartupSetting', () => {
  it('shows the choice in use and applies another one at once', async () => {
    const { radio, setAppBehavior, user } = await setup()
    expect(radio('Tiếp tục như lần trước').checked).toBe(true)
    expect(screen.queryByRole('button', { name: 'Thêm tài khoản' })).toBeNull()
    await user.click(radio('Mở màn chào'))
    expect(setAppBehavior).toHaveBeenLastCalledWith({ startupMode: 'welcome' })
    await waitFor(() => expect(radio('Mở màn chào').checked).toBe(true))
    await user.click(radio('Mở các tài khoản chọn sẵn'))
    expect(await screen.findByText(/Chưa chọn tài khoản nào/)).toBeTruthy()
  })

  it('adds, removes and takes the open accounts', async () => {
    const { setAppBehavior, user } = await setup({ startupMode: 'accounts', startupAccounts: [4] })
    await waitFor(async () => expect(await rows()).toEqual(['FFacebook#4 (Cáo tuyết)']))
    await user.click(screen.getByRole('button', { name: 'Thêm tài khoản' }))
    // Tài khoản đã có trong danh sách thì không chọn lại được.
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual([
      '#1(Shop A)',
      '#12(Video 1)',
    ])
    await user.click(screen.getByRole('option', { name: /Video 1/ }))
    expect(setAppBehavior).toHaveBeenLastCalledWith({ startupAccounts: [4, 12] })
    await user.click(await screen.findByRole('button', { name: /^Bỏ #4 / }))
    expect(setAppBehavior).toHaveBeenLastCalledWith({ startupAccounts: [12] })
    await user.click(screen.getByRole('button', { name: 'Dùng các tài khoản đang mở' }))
    await waitFor(() =>
      expect(setAppBehavior).toHaveBeenLastCalledWith({ startupAccounts: [1, 12] }),
    )
  })

  it('starts with Windows, only where that is possible', async () => {
    const { setAppBehavior, user } = await setup()
    await user.click(screen.getByLabelText('Tự chạy cùng Windows'))
    expect(setAppBehavior).toHaveBeenLastCalledWith({ startWithWindows: true })
  })

  it('explains why starting with Windows is not available', async () => {
    await setup({ startWithWindows: null })
    const box = screen.getByLabelText<HTMLInputElement>('Tự chạy cùng Windows')
    expect(box.disabled && !box.checked).toBe(true)
    expect(screen.getByText('Chỉ dùng được ở bản đã cài đặt.')).toBeTruthy()
  })

  it('keeps the old choice and says so when saving fails', async () => {
    const { radio, user } = await setup({}, true)
    await user.click(radio('Mở màn chào'))
    expect((await screen.findByRole('alert')).textContent).toBe('Chưa lưu được cài đặt. Thử lại.')
    expect(radio('Tiếp tục như lần trước').checked).toBe(true)
  })
})
