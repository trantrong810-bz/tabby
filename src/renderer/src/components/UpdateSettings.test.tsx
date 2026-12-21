import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { UpdateState } from '../../../shared/types'
import { initI18n } from '../i18n'
import { UpdateSettings, type UpdateSettingsProps } from './UpdateSettings'

async function renderUpdates(props: Partial<UpdateSettingsProps> = {}) {
  const i18n = await initI18n()
  const all: UpdateSettingsProps = {
    version: '0.15.0',
    state: { status: 'idle' },
    onCheck: vi.fn().mockResolvedValue({ status: 'idle' }),
    onDownload: vi.fn(),
    onInstall: vi.fn(),
    ...props,
  }
  render(
    <I18nextProvider i18n={i18n}>
      <UpdateSettings {...all} />
    </I18nextProvider>,
  )
  return all
}

describe('UpdateSettings', () => {
  it('styles its action buttons like every other primary button', async () => {
    await renderUpdates({ state: { status: 'downloaded', version: '0.16.0' } })
    const restart = screen.getByRole('button', { name: 'Khởi động lại ngay' })
    expect(restart.className.split(' ')).toEqual(expect.arrayContaining(['btn', 'btn-primary']))
  })

  it('shows the running version under a "Cập nhật" heading', async () => {
    await renderUpdates()
    expect(screen.getByRole('heading', { level: 2, name: 'Cập nhật' })).toBeTruthy()
    expect(screen.getByText('Phiên bản hiện tại: 0.15.0')).toBeTruthy()
  })

  it('checks by itself when opened, shows progress, then says it is up to date', async () => {
    let resolve: (s: UpdateState) => void = () => undefined
    const onCheck = vi.fn(() => new Promise<UpdateState>((r) => (resolve = r)))
    await renderUpdates({ onCheck })
    expect(onCheck).toHaveBeenCalledOnce()
    expect(screen.queryByRole('button', { name: 'Kiểm tra cập nhật' })).toBeNull()
    expect(screen.getByRole('status').textContent).toContain('Đang kiểm tra…')
    resolve({ status: 'idle' })
    expect(await screen.findByText('Bạn đang dùng bản mới nhất.')).toBeTruthy()
    expect(screen.queryByText('Đang kiểm tra…')).toBeNull()
  })

  it('does not claim "up to date" while the check is running', async () => {
    await renderUpdates({ onCheck: vi.fn(() => new Promise<UpdateState>(() => undefined)) })
    expect(screen.queryByText('Bạn đang dùng bản mới nhất.')).toBeNull()
  })

  it('offers a new version with its notes and downloads it', async () => {
    const user = userEvent.setup()
    const all = await renderUpdates({
      state: { status: 'available', version: '0.16.0', notes: ['Mới a', 'Mới b'] },
    })
    expect(screen.getByText('Có bản cập nhật 0.16.0')).toBeTruthy()
    expect(screen.getByText('Mới a')).toBeTruthy()
    expect(screen.getByText('Mới b')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Cập nhật' }))
    expect(all.onDownload).toHaveBeenCalledOnce()
  })

  it('labels the button "Tải bản MSI mới" for MSI installs', async () => {
    await renderUpdates({
      state: { status: 'available', version: '0.16.0', notes: [], manual: true },
    })
    expect(screen.getByRole('button', { name: 'Tải bản MSI mới' })).toBeTruthy()
  })

  it('shows download progress and hides the update button while downloading', async () => {
    await renderUpdates({
      state: { status: 'downloading', version: '0.16.0', notes: [], percent: 42 },
    })
    expect(screen.getByText('Đang tải bản 0.16.0: 42%')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Cập nhật' })).toBeNull()
  })

  it('does not check again by itself while downloading or once downloaded', async () => {
    const onCheck = vi.fn().mockResolvedValue({ status: 'idle' })
    await renderUpdates({
      onCheck,
      state: { status: 'downloading', version: '0.16.0', notes: [], percent: 42 },
    })
    expect(onCheck).not.toHaveBeenCalled()
  })

  it('restarts to install once downloaded', async () => {
    const user = userEvent.setup()
    const all = await renderUpdates({ state: { status: 'downloaded', version: '0.16.0' } })
    await user.click(screen.getByRole('button', { name: 'Khởi động lại ngay' }))
    expect(all.onInstall).toHaveBeenCalledOnce()
  })

  it('shows an error and lets the user try again', async () => {
    const user = userEvent.setup()
    const all = await renderUpdates({
      state: { status: 'error', version: '0.16.0', notes: [], message: 'mạng lỗi' },
    })
    expect(screen.getByRole('alert').textContent).toBe('Không tải được bản cập nhật: mạng lỗi')
    await user.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(all.onDownload).toHaveBeenCalledOnce()
  })

  it('shows an error when the check itself fails, and lets the user check again', async () => {
    const user = userEvent.setup()
    const onCheck = vi.fn().mockRejectedValueOnce(new Error('offline')).mockResolvedValue({
      status: 'idle',
    })
    await renderUpdates({ onCheck })
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Không kiểm tra được bản mới. Thử lại sau.',
    )
    await user.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(onCheck).toHaveBeenCalledTimes(2)
    expect(await screen.findByText('Bạn đang dùng bản mới nhất.')).toBeTruthy()
  })

  it('shows "…" while the version is not loaded yet', async () => {
    await renderUpdates({ version: null })
    expect(screen.getByText('Phiên bản hiện tại: …')).toBeTruthy()
  })
})
