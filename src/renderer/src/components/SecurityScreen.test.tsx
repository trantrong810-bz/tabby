import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { VaultStatus } from '../../../shared/types'
import { initI18n } from '../i18n'
import { createMockApi, vaultStatus } from '../test-api'
import { SecurityScreen } from './SecurityScreen'

const status: VaultStatus = vaultStatus()

async function setup(s: VaultStatus = status) {
  const i18n = await initI18n()
  const onStatus = vi.fn()
  render(
    <I18nextProvider i18n={i18n}>
      <SecurityScreen status={s} onStatus={onStatus} />
    </I18nextProvider>,
  )
  return { onStatus, user: userEvent.setup() }
}

describe('SecurityScreen', () => {
  beforeEach(() => {
    window.api = createMockApi({
      setAutoLockMinutes: vi.fn().mockResolvedValue({ ...status, autoLockMinutes: 5 }),
    })
  })

  const boxesIn = (scope: HTMLElement, label: string) =>
    within(scope).getAllByLabelText<HTMLInputElement>(new RegExp(`^${label} \\d/6$`))

  it('shows only buttons on the page, no PIN boxes', async () => {
    await setup()
    expect(screen.getByRole('heading', { name: 'Bảo mật' })).toBeTruthy()
    expect(screen.queryByText(/mật khẩu chính/i)).toBeNull()
    expect(screen.getByText('Đang dùng mã PIN.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Đổi mã PIN' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Tắt mã PIN' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Bật mã PIN' })).toBeNull()
    expect(screen.queryAllByLabelText(/\d\/6$/)).toHaveLength(0)
    expect(screen.getByLabelText(/Tự khóa/)).toBeTruthy()
    expect(screen.getByRole('checkbox', { name: /3 tên đăng nhập/ })).toBeTruthy()
  })

  it('changes the PIN in 3 steps inside its own dialog', async () => {
    const after = vaultStatus()
    window.api = createMockApi({ getVaultStatus: vi.fn().mockResolvedValue(after) })
    const { user, onStatus } = await setup()
    await user.click(screen.getByRole('button', { name: 'Đổi mã PIN' }))
    const dialog = screen.getByRole('dialog', { name: 'Đổi mã PIN' })
    const d = within(dialog)
    const type = async (label: string, pin: string) => {
      await user.click(boxesIn(dialog, label)[0]!)
      await user.keyboard(pin)
    }
    expect(boxesIn(dialog, 'Nhập mã PIN hiện tại')).toHaveLength(6)
    expect(d.queryByRole('button', { name: 'Hủy' })).toBeNull()
    expect(d.getByRole<HTMLButtonElement>('button', { name: 'Tiếp tục' }).disabled).toBe(true)
    await type('Nhập mã PIN hiện tại', '111111')
    await user.click(d.getByRole('button', { name: 'Tiếp tục' }))
    await type('Nhập mã PIN mới', '246810')
    await user.click(d.getByRole('button', { name: 'Tiếp tục' }))
    // Nhập lại khác → quay lại bước PIN mới.
    await type('Nhập lại mã PIN mới', '246811')
    await user.click(d.getByRole('button', { name: 'Đổi mã PIN' }))
    expect(d.getByRole('alert').textContent).toMatch(/không khớp/)
    expect(window.api.changePin).not.toHaveBeenCalled()
    await type('Nhập mã PIN mới', '246810')
    await user.click(d.getByRole('button', { name: 'Tiếp tục' }))
    await type('Nhập lại mã PIN mới', '246810')
    await user.click(d.getByRole('button', { name: 'Đổi mã PIN' }))
    expect(window.api.changePin).toHaveBeenCalledWith('111111', '246810')
    expect((await screen.findByRole('status')).textContent).toBe('Đã đổi mã PIN.')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(onStatus).toHaveBeenCalledWith(after)
  })

  it('says when the current PIN is wrong and starts over', async () => {
    window.api = createMockApi({ changePin: vi.fn().mockResolvedValue(false) })
    const { user } = await setup()
    await user.click(screen.getByRole('button', { name: 'Đổi mã PIN' }))
    const dialog = screen.getByRole('dialog', { name: 'Đổi mã PIN' })
    for (const [label, pin, button] of [
      ['Nhập mã PIN hiện tại', '000000', 'Tiếp tục'],
      ['Nhập mã PIN mới', '123456', 'Tiếp tục'],
      ['Nhập lại mã PIN mới', '123456', 'Đổi mã PIN'],
    ] as const) {
      await user.click(boxesIn(dialog, label)[0]!)
      await user.keyboard(pin)
      await user.click(within(dialog).getByRole('button', { name: button }))
    }
    expect((await within(dialog).findByRole('alert')).textContent).toBe(
      'Mã PIN hiện tại không đúng.',
    )
    expect(boxesIn(dialog, 'Nhập mã PIN hiện tại')).toHaveLength(6)
  })

  it('closes the PIN dialog with the X button without changing anything', async () => {
    const { user, onStatus } = await setup()
    await user.click(screen.getByRole('button', { name: 'Đổi mã PIN' }))
    const dialog = screen.getByRole('dialog', { name: 'Đổi mã PIN' })
    await user.click(within(dialog).getByRole('button', { name: 'Đóng' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(onStatus).not.toHaveBeenCalled()
  })

  it('saves auto-lock when leaving the field and the 3-username unlock at once', async () => {
    const off = vaultStatus({ usernameUnlock: false, autoLockMinutes: 5 })
    window.api = createMockApi({
      setAutoLockMinutes: vi.fn().mockResolvedValue({ ...status, autoLockMinutes: 5 }),
      setUsernameUnlock: vi.fn().mockResolvedValue(off),
    })
    const { user, onStatus } = await setup()
    expect(screen.queryByRole('button', { name: 'Lưu' })).toBeNull()
    const input = screen.getByLabelText<HTMLInputElement>(
      'Tự khóa khi máy không dùng (phút, 0 = tắt)',
    )
    expect(input.value).toBe('15')
    await user.clear(input)
    await user.type(input, '2000')
    await user.tab()
    expect(screen.getByText('Nhập số phút từ 0 đến 1440.')).toBeTruthy()
    expect(window.api.setAutoLockMinutes).not.toHaveBeenCalled()
    await user.clear(input)
    await user.type(input, '5{Enter}')
    await user.tab()
    expect(window.api.setAutoLockMinutes).toHaveBeenCalledTimes(1)
    expect(window.api.setUsernameUnlock).not.toHaveBeenCalled()
    const box = screen.getByLabelText<HTMLInputElement>(
      'Cho mở khóa tạm bằng 3 tên đăng nhập đã lưu',
    )
    expect(box.checked).toBe(true)
    expect(screen.getByText(/Tắt nếu máy dùng chung/)).toBeTruthy()
    await user.click(box)
    expect(window.api.setAutoLockMinutes).toHaveBeenCalledWith(5)
    expect(window.api.setUsernameUnlock).toHaveBeenCalledWith(false)
    await waitFor(() => expect(onStatus).toHaveBeenCalledWith(off))
    expect(await screen.findByText('Đã lưu.')).toBeTruthy()
  })

  it('puts the 3-username box back when saving fails', async () => {
    window.api = createMockApi({ setUsernameUnlock: vi.fn().mockRejectedValue(new Error('x')) })
    const { user, onStatus } = await setup()
    const box = screen.getByRole<HTMLInputElement>('checkbox', { name: /3 tên đăng nhập/ })
    await user.click(box)
    expect(await screen.findByRole('alert')).toBeTruthy()
    expect(box.checked).toBe(true)
    expect(onStatus).not.toHaveBeenCalled()
  })

  it('turns the PIN off in a dialog with the right PIN', async () => {
    const off = vaultStatus({ pinEnabled: false })
    window.api = createMockApi({
      disablePin: vi.fn().mockResolvedValue({ ok: true, status: off }),
    })
    const { user, onStatus } = await setup()
    await user.click(screen.getByRole('button', { name: 'Tắt mã PIN' }))
    const dialog = screen.getByRole('dialog', { name: 'Tắt mã PIN' })
    expect(within(dialog).getByText(/Tắt mã PIN thì app mở thẳng/)).toBeTruthy()
    await user.click(boxesIn(dialog, 'Nhập mã PIN hiện tại để tắt')[0]!)
    await user.keyboard('123456')
    await user.click(within(dialog).getByRole('button', { name: 'Tắt mã PIN' }))
    expect(window.api.disablePin).toHaveBeenCalledWith('123456')
    expect(onStatus).toHaveBeenCalledWith(off)
    expect((await screen.findByRole('status')).textContent).toBe('Đã tắt mã PIN.')
  })

  it('says when the PIN to turn it off is wrong', async () => {
    window.api = createMockApi({
      disablePin: vi.fn().mockResolvedValue({ ok: false, status: vaultStatus() }),
    })
    const { user } = await setup()
    await user.click(screen.getByRole('button', { name: 'Tắt mã PIN' }))
    const dialog = screen.getByRole('dialog', { name: 'Tắt mã PIN' })
    await user.click(boxesIn(dialog, 'Nhập mã PIN hiện tại để tắt')[0]!)
    await user.keyboard('000000')
    await user.click(within(dialog).getByRole('button', { name: 'Tắt mã PIN' }))
    expect((await within(dialog).findByRole('alert')).textContent).toBe('Mã PIN không đúng.')
  })

  it('without a PIN shows only "Bật mã PIN", and turns it on in a dialog', async () => {
    const on = vaultStatus()
    window.api = createMockApi({ enablePin: vi.fn().mockResolvedValue(on) })
    const { user, onStatus } = await setup(vaultStatus({ pinEnabled: false }))
    expect(screen.queryByRole('button', { name: 'Đổi mã PIN' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Tắt mã PIN' })).toBeNull()
    expect(screen.queryByLabelText(/Tự khóa/)).toBeNull()
    expect(screen.queryByRole('checkbox', { name: /3 tên đăng nhập/ })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Lưu' })).toBeNull()
    expect(screen.getByText('Đang không dùng mã PIN.')).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Bật mã PIN' }))
    const dialog = screen.getByRole('dialog', { name: 'Bật mã PIN' })
    await user.click(boxesIn(dialog, 'Nhập mã PIN mới')[0]!)
    await user.keyboard('246810')
    await user.click(within(dialog).getByRole('button', { name: 'Tiếp tục' }))
    await user.click(boxesIn(dialog, 'Nhập lại mã PIN mới')[0]!)
    await user.keyboard('246810')
    await user.click(within(dialog).getByRole('button', { name: 'Bật mã PIN' }))
    expect(window.api.enablePin).toHaveBeenCalledWith('246810')
    expect(onStatus).toHaveBeenCalledWith(on)
  })

  it('cannot turn the PIN off when Windows cannot keep the key', async () => {
    await setup(vaultStatus({ canDisablePin: false }))
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Tắt mã PIN' }).disabled).toBe(
      true,
    )
    expect(screen.getByText(/không cho Windows giữ khóa/)).toBeTruthy()
  })

  it('Escape puts the saved auto-lock minutes back', async () => {
    const { user } = await setup()
    const input = screen.getByLabelText<HTMLInputElement>(/^Tự khóa/)
    await user.clear(input)
    await user.type(input, '2000{Enter}')
    expect(screen.getByRole('alert')).toBeTruthy()
    await user.keyboard('{Escape}')
    expect(input.value).toBe('15')
    expect(screen.queryByRole('alert')).toBeNull()
    await user.tab()
    expect(window.api.setAutoLockMinutes).not.toHaveBeenCalled()
  })
})
