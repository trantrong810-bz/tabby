import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { VaultStatus } from '../../../shared/types'
import { initI18n } from '../i18n'
import { vaultStatus } from '../test-api'
import { LockScreen } from './LockScreen'

const status = (state: VaultStatus['state'], retryAfterMs = 0): VaultStatus =>
  vaultStatus({ state, retryAfterMs })

const pinStatus = (patch: Partial<VaultStatus> = {}): VaultStatus =>
  vaultStatus({ state: 'pin', usernameUnlockAvailable: true, ...patch })

async function setup(
  s: VaultStatus,
  onUnlock = vi.fn(),
  onSetup = vi.fn(),
  onUnlockUsernames = vi.fn(),
) {
  const i18n = await initI18n()
  const view = (st: VaultStatus) => (
    <I18nextProvider i18n={i18n}>
      <LockScreen
        status={st}
        onSetup={onSetup}
        onUnlock={onUnlock}
        onUnlockUsernames={onUnlockUsernames}
      />
    </I18nextProvider>
  )
  const { rerender } = render(view(s))
  return { onUnlock, onSetup, onUnlockUsernames, rerender: (st: VaultStatus) => rerender(view(st)) }
}

/** Gõ PIN vào 6 ô (ô đầu đang được focus). */
async function typePin(user: ReturnType<typeof userEvent.setup>, pin: string) {
  await user.click(screen.getAllByLabelText(/^Mã PIN \d\/6$/)[0]!)
  await user.keyboard(pin)
}

const boxes = () => screen.getAllByLabelText<HTMLInputElement>(/^Mã PIN \d\/6$/)
/** Nút "Mở ứng dụng": chỉ còn ở bước 2 khi đặt PIN và khi mở bằng 3 tên đăng nhập. */
const submit = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Mở ứng dụng' })

describe('LockScreen', () => {
  afterEach(() => vi.useRealTimers())

  it('shows the shared PIN dialog: lock icon, title, 6-digit hint, 6 boxes, no button at all', async () => {
    await setup(status('locked'))
    expect(screen.getByRole('heading', { name: 'Nhập mã PIN' })).toBeTruthy()
    expect(screen.getByText('Mã PIN gồm đúng 6 chữ số')).toBeTruthy()
    expect(document.querySelector('.pin-dialog-icon svg')).toBeTruthy()
    expect(boxes()).toHaveLength(6)
    for (const b of boxes()) expect(b.getAttribute('type')).toBe('password')
    // Đủ 6 số là tự mở: không còn nút "Mở ứng dụng", cũng không có nút Hủy.
    expect(screen.queryAllByRole('button')).toHaveLength(0)
    expect(screen.queryByRole('button', { name: /Hủy/ })).toBeNull()
    expect(screen.queryByText(/mật khẩu chính/i)).toBeNull()
  })

  it('first run: sets the PIN after entering it twice', async () => {
    const user = userEvent.setup()
    const { onSetup } = await setup(
      status('setup'),
      vi.fn(),
      vi.fn().mockResolvedValue(status('unlocked')),
    )
    expect(screen.getByRole('heading', { name: 'Đặt mã PIN' })).toBeTruthy()
    expect(screen.getByText(/không lấy lại được/)).toBeTruthy()
    const next = screen.getByRole<HTMLButtonElement>('button', { name: 'Tiếp tục' })
    expect(next.disabled).toBe(true)
    await typePin(user, '123456')
    await user.click(next)
    expect(screen.getByRole('heading', { name: 'Nhập lại mã PIN' })).toBeTruthy()
    expect(onSetup).not.toHaveBeenCalled()

    // Lần hai khác lần một → báo lỗi, quay về bước đầu.
    await typePin(user, '654321')
    await user.click(submit())
    expect(screen.getByRole('alert').textContent).toMatch(/không khớp/)
    expect(screen.getByRole('heading', { name: 'Đặt mã PIN' })).toBeTruthy()
    expect(onSetup).not.toHaveBeenCalled()

    await typePin(user, '123456')
    await user.click(screen.getByRole('button', { name: 'Tiếp tục' }))
    await typePin(user, '123456')
    await user.click(submit())
    expect(onSetup).toHaveBeenCalledWith('123456')
  })

  it('unlock: tries as soon as the 6th digit is typed, not before', async () => {
    const user = userEvent.setup()
    const { onUnlock } = await setup(
      status('locked'),
      vi.fn().mockResolvedValue(status('unlocked')),
    )
    await typePin(user, '12345')
    expect(onUnlock).not.toHaveBeenCalled()
    await user.keyboard('6')
    expect(onUnlock).toHaveBeenCalledOnce()
    expect(onUnlock).toHaveBeenCalledWith('123456')
  })

  it('unlock: a wrong PIN shows an error and clears the boxes', async () => {
    const user = userEvent.setup()
    const { onUnlock } = await setup(status('locked'), vi.fn().mockResolvedValue(status('locked')))
    await typePin(user, '000000')
    expect(onUnlock).toHaveBeenCalledWith('000000')
    expect(screen.getByRole('alert').textContent).toBe('Mã PIN không đúng.')
    expect(boxes().every((b) => b.value === '')).toBe(true)
  })

  it('pasting 6 digits unlocks at once', async () => {
    const user = userEvent.setup()
    const { onUnlock } = await setup(
      status('locked'),
      vi.fn().mockResolvedValue(status('unlocked')),
    )
    await user.click(boxes()[0]!)
    await user.paste('246813')
    expect(onUnlock).toHaveBeenCalledOnce()
    expect(onUnlock).toHaveBeenCalledWith('246813')
  })

  it('tries only once while a try is running, and disables the boxes meanwhile', async () => {
    const user = userEvent.setup()
    let resolve: (s: VaultStatus) => void = () => undefined
    const onUnlock = vi.fn(() => new Promise<VaultStatus>((r) => (resolve = r)))
    await setup(status('locked'), onUnlock)
    await user.click(boxes()[0]!)
    await user.paste('246813')
    expect(boxes().every((b) => b.disabled)).toBe(true)
    await user.paste('246813')
    expect(onUnlock).toHaveBeenCalledOnce()
    await act(async () => {
      resolve(status('locked'))
      await Promise.resolve()
    })
    expect(screen.getByRole('alert').textContent).toBe('Mã PIN không đúng.')
  })

  it('backspace on an empty box goes back one box', async () => {
    const user = userEvent.setup()
    await setup(status('locked'))
    await typePin(user, '12')
    await user.keyboard('{Backspace}')
    expect(
      boxes()
        .map((b) => b.value)
        .join(''),
    ).toBe('1')
  })

  it('after too many tries, waits and counts down before allowing another try', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    await setup(status('locked'), vi.fn().mockResolvedValue(status('locked', 60_000)))
    await typePin(user, '000000')
    expect(screen.getByRole('alert').textContent).toMatch(/60 giây/)
    expect(boxes().every((b) => b.disabled)).toBe(true)
    await act(async () => {
      await vi.advanceTimersByTimeAsync(60_000)
    })
    expect(screen.queryByRole('alert')).toBeNull()
  })

  it('starts in the waiting state when the status already has a delay', async () => {
    await setup(status('locked', 3_000))
    expect(screen.getByRole('alert').textContent).toMatch(/3 giây/)
    expect(boxes().every((b) => b.disabled)).toBe(true)
  })

  it('draws the blurred backdrop behind the dialog when given one', async () => {
    const i18n = await initI18n()
    render(
      <I18nextProvider i18n={i18n}>
        <LockScreen
          status={pinStatus()}
          onSetup={vi.fn()}
          onUnlock={vi.fn()}
          onUnlockUsernames={vi.fn()}
          backdrop={<div data-testid="backdrop" />}
        />
      </I18nextProvider>,
    )
    const main = screen.getByRole('main')
    expect(main.classList.contains('lock-screen')).toBe(true)
    expect(main.classList.contains('has-backdrop')).toBe(true)
    expect(main.firstElementChild?.getAttribute('data-testid')).toBe('backdrop')
  })

  it('keeps the plain background without a backdrop', async () => {
    await setup(status('locked'))
    expect(screen.getByRole('main').classList.contains('has-backdrop')).toBe(false)
  })

  describe('temporary lock', () => {
    it('says tabs keep running and unlocks with the PIN', async () => {
      const user = userEvent.setup()
      const { onUnlock } = await setup(pinStatus(), vi.fn().mockResolvedValue(status('unlocked')))
      expect(screen.getByText(/các tab vẫn chạy/)).toBeTruthy()
      expect(screen.queryByRole('button', { name: 'Mở ứng dụng' })).toBeNull()
      await typePin(user, '123456')
      expect(onUnlock).toHaveBeenCalledWith('123456')
    })

    it('unlocks with 3 usernames when available, and can go back to the PIN', async () => {
      const user = userEvent.setup()
      const onNames = vi.fn().mockResolvedValue(pinStatus())
      await setup(pinStatus(), vi.fn(), vi.fn(), onNames)
      await user.click(screen.getByRole('button', { name: 'Mở bằng 3 tên đăng nhập' }))
      await user.type(screen.getByLabelText('Tên đăng nhập 1'), 'a@x.vn')
      await user.type(screen.getByLabelText('Tên đăng nhập 2'), 'b@x.vn')
      await user.type(screen.getByLabelText('Tên đăng nhập 3'), 'c@x.vn')
      await user.click(submit())
      expect(onNames).toHaveBeenCalledWith(['a@x.vn', 'b@x.vn', 'c@x.vn'])
      expect(screen.getByRole('alert').textContent).toBe('Tên đăng nhập không đúng.')
      await user.click(screen.getByRole('button', { name: 'Mở bằng mã PIN' }))
      expect(boxes()).toHaveLength(6)
    })

    it('hides the 3-username option when it is off or not possible', async () => {
      await setup(pinStatus({ usernameUnlockAvailable: false }))
      expect(screen.queryByRole('button', { name: 'Mở bằng 3 tên đăng nhập' })).toBeNull()
    })
  })
})
