import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { UpdateState } from '../../shared/types'
import App from './App'
import { initI18n } from './i18n'
import { createMockApi } from './test-api'

let push: (state: UpdateState) => void = () => undefined

async function renderApp() {
  const i18n = await initI18n()
  render(
    <I18nextProvider i18n={i18n}>
      <App />
    </I18nextProvider>,
  )
  // Màn chính chỉ hiện sau khi nạp xong trạng thái khóa.
  await screen.findByRole('button', { name: 'Cài đặt' })
  // Effect đăng ký onUpdateState có thể chạy sau khi DOM đã hiện; chờ nó để `push` không phải
  // listener cũ của test trước (nguyên nhân test thỉnh thoảng đỏ trên CI).
  await waitFor(() => expect(window.api.onUpdateState).toHaveBeenCalled())
}

describe('App updates and what is new', () => {
  beforeEach(() => {
    window.api = createMockApi({
      onUpdateState: vi.fn((listener: (s: UpdateState) => void) => {
        push = listener
        return () => undefined
      }),
    })
  })

  it('shows "Có gì mới" once and records it when closed', async () => {
    vi.mocked(window.api.getWhatsNew).mockResolvedValue({
      version: '0.3.0',
      notes: ['Mới a', '<b>không phải HTML</b>'],
    })
    const user = userEvent.setup()
    await renderApp()
    const dialog = await screen.findByRole('dialog', { name: 'Có gì mới ở bản 0.3.0' })
    expect(dialog.textContent).toContain('Mới a')
    expect(dialog.textContent).toContain('<b>không phải HTML</b>')
    expect(dialog.querySelector('b')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Đã hiểu' }))
    expect(window.api.dismissWhatsNew).toHaveBeenCalledOnce()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('offers an update, downloads on request, then offers a restart', async () => {
    const user = userEvent.setup()
    await renderApp()
    expect(screen.queryByRole('dialog')).toBeNull()
    act(() => push({ status: 'available', version: '0.4.0', notes: ['Mới b'] }))
    expect(screen.getByRole('dialog', { name: 'Có bản cập nhật 0.4.0' }).textContent).toContain(
      'Mới b',
    )
    await user.click(screen.getByRole('button', { name: 'Cập nhật' }))
    expect(window.api.downloadUpdate).toHaveBeenCalledOnce()
    act(() => push({ status: 'downloading', version: '0.4.0', notes: ['Mới b'], percent: 37 }))
    expect(screen.getByRole('status').textContent).toContain('37%')
    expect(screen.queryByRole('button', { name: 'Cập nhật' })).toBeNull()
    act(() => push({ status: 'downloaded', version: '0.4.0' }))
    await user.click(screen.getByRole('button', { name: 'Khởi động lại ngay' }))
    expect(window.api.installUpdate).toHaveBeenCalledOnce()
  })

  it('MSI install: explains the manual update and opens the .msi download', async () => {
    const user = userEvent.setup()
    await renderApp()
    act(() => push({ status: 'available', version: '0.9.0', notes: ['Mới c'], manual: true }))
    const dialog = screen.getByRole('dialog', { name: 'Có bản cập nhật 0.9.0' })
    expect(dialog.textContent).toContain('Bản cài MSI không tự cập nhật được')
    expect(screen.queryByRole('button', { name: 'Cập nhật' })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Tải bản MSI mới' }))
    expect(window.api.downloadUpdate).toHaveBeenCalledOnce()
  })

  it('"Để sau" hides the offer until something changes', async () => {
    const user = userEvent.setup()
    await renderApp()
    act(() => push({ status: 'available', version: '0.4.0', notes: [] }))
    expect(screen.getByText('Bản này không có ghi chú thay đổi.')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Để sau' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    act(() => push({ status: 'available', version: '0.4.0', notes: [] }))
    expect(screen.queryByRole('dialog')).toBeNull()
    act(() => push({ status: 'downloaded', version: '0.4.0' }))
    expect(screen.getByRole('dialog', { name: 'Đã tải xong bản 0.4.0' })).toBeTruthy()
  })

  it('shows a download error with a retry', async () => {
    const user = userEvent.setup()
    await renderApp()
    act(() => push({ status: 'error', version: '0.4.0', notes: [], message: 'net' }))
    expect((await screen.findByRole('alert')).textContent).toContain('net')
    await user.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(window.api.downloadUpdate).toHaveBeenCalledOnce()
  })
  it('has a "Cập nhật" section in Settings that shows the version and checks on demand', async () => {
    const user = userEvent.setup()
    vi.mocked(window.api.getAppVersion).mockResolvedValue('0.15.0')
    await renderApp()
    await user.click(screen.getByRole('button', { name: 'Cài đặt' }))
    const settings = await screen.findByRole('dialog', { name: 'Cài đặt' })
    await user.click(within(settings).getByRole('button', { name: 'Cập nhật' }))
    expect(within(settings).getByRole('heading', { level: 2, name: 'Cập nhật' })).toBeTruthy()
    expect(await within(settings).findByText('Phiên bản hiện tại: 0.15.0')).toBeTruthy()
    await user.click(within(settings).getByRole('button', { name: 'Kiểm tra cập nhật' }))
    expect(window.api.checkForUpdates).toHaveBeenCalledOnce()
    expect(await within(settings).findByText('Bạn đang dùng bản mới nhất.')).toBeTruthy()
  })
})
