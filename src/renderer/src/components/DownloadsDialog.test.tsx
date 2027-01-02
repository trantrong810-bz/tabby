import { render, screen, within } from '@testing-library/react'
import userEvent, { type UserEvent } from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { DownloadEntry } from '../../../shared/types'
import { initI18n } from '../i18n'
import { createMockApi } from '../test-api'
import { DownloadsDialog } from './DownloadsDialog'

const entry = (over: Partial<DownloadEntry>): DownloadEntry => ({
  id: 1,
  accountId: 12,
  accountLabel: '12 (Shop) - a@x.vn',
  fileName: '12_hoadon.pdf',
  path: 'C:\\Users\\u\\Downloads\\Tabby\\12_hoadon.pdf',
  host: 'cdn.example.com',
  state: 'completed',
  receivedBytes: 2048,
  totalBytes: 2048,
  startedAt: '2026-12-19T03:00:00.000Z',
  endedAt: '2026-12-19T03:00:05.000Z',
  dangerous: false,
  canResume: false,
  missing: false,
  ...over,
})

async function setup(downloads: DownloadEntry[]) {
  const i18n = await initI18n()
  window.api = createMockApi()
  const onClose = vi.fn()
  render(
    <I18nextProvider i18n={i18n}>
      <DownloadsDialog downloads={downloads} onClose={onClose} />
    </I18nextProvider>,
  )
  return { onClose, user: userEvent.setup() }
}

const row = (name: string): HTMLElement => screen.getByText(name).closest('tr')!

const choose = async (user: UserEvent, name: string, item: string | RegExp): Promise<void> => {
  await user.pointer({ keys: '[MouseRight]', target: screen.getByText(name) })
  await user.click(screen.getByRole('menuitem', { name: item }))
}

describe('DownloadsDialog', () => {
  it('has no pause button for a download that cannot pause', async () => {
    await setup([entry({ state: 'progressing', fileName: 'phim.mp4', canPause: false })])
    const buttons = within(row('phim.mp4')).getAllByRole('button')
    expect(buttons.map((b) => b.getAttribute('aria-label'))).toEqual(['Hủy tải'])
  })

  it('explains where files go when the list is empty', async () => {
    await setup([])
    expect(screen.getByText('Chưa tải file nào')).toBeTruthy()
    expect(screen.getByText(/Downloads\\Tabby/, { selector: 'p' })).toBeTruthy()
  })

  it('shows one shared list with the account, site, size and status of each file', async () => {
    await setup([
      entry({ id: 2, fileName: '7_anh.png', accountLabel: '7 (Muse)', host: 'muse.ai' }),
      entry({}),
    ])
    expect(screen.getAllByRole('columnheader').map((th) => th.getAttribute('aria-label'))).toEqual([
      'Tên file',
      'Tài khoản',
      'Trang',
      'Dung lượng',
      'Ngày',
      'Trạng thái',
    ])
    const cells = within(row('12_hoadon.pdf')).getAllByRole('gridcell')
    const texts = cells.map((cell) => cell.textContent)
    expect(texts.slice(0, 4)).toEqual([
      '12_hoadon.pdf',
      '12 (Shop) - a@x.vn',
      'cdn.example.com',
      '2 KB',
    ])
    expect(texts[4]).toMatch(/2026/)
    expect(texts[5]).toBe('Xong')
    expect(within(row('7_anh.png')).getByText('7 (Muse)')).toBeTruthy()
  })

  it('pauses, resumes and cancels running downloads', async () => {
    const { user } = await setup([
      entry({
        id: 3,
        fileName: 'a.zip',
        state: 'progressing',
        receivedBytes: 1024,
        totalBytes: 4096,
      }),
      entry({ id: 4, fileName: 'b.zip', state: 'paused', canResume: true }),
    ])
    expect(within(row('a.zip')).getByText(/1 KB \/ 4 KB · Đang tải/)).toBeTruthy()
    expect(within(row('a.zip')).getByRole('progressbar').getAttribute('max')).toBe('4096')
    await user.click(within(row('a.zip')).getByRole('button', { name: 'Tạm dừng' }))
    expect(window.api.pauseDownload).toHaveBeenCalledWith(3)
    await user.click(within(row('b.zip')).getByRole('button', { name: 'Tiếp tục' }))
    expect(window.api.resumeDownload).toHaveBeenCalledWith(4)
    await user.click(within(row('b.zip')).getByRole('button', { name: 'Hủy tải' }))
    expect(window.api.cancelDownload).toHaveBeenCalledWith(4)
  })

  it('opens finished files and their folder, and removes entries', async () => {
    const { user } = await setup([entry({})])
    await user.dblClick(screen.getByText('12_hoadon.pdf'))
    expect(window.api.openDownload).toHaveBeenCalledWith(1)
    await choose(user, '12_hoadon.pdf', 'Mở thư mục chứa file')
    expect(window.api.showDownloadInFolder).toHaveBeenCalledWith(1)
    await choose(user, '12_hoadon.pdf', /Bỏ khỏi danh sách/)
    expect(window.api.removeDownloads).toHaveBeenCalledWith([1])
    await user.click(screen.getByRole('button', { name: 'Bỏ các mục đã xong' }))
    expect(window.api.clearDownloads).toHaveBeenCalled()
  })

  it('removes several at once, and never a running one', async () => {
    const { user } = await setup([
      entry({ id: 9, fileName: 'a.zip', state: 'progressing' }),
      entry({ id: 8, fileName: 'b.zip' }),
      entry({ id: 7, fileName: 'c.zip' }),
    ])
    await user.click(screen.getByText('a.zip'))
    await user.keyboard('{Control>}a{/Control}')
    await choose(user, 'a.zip', /Bỏ 2 mục khỏi danh sách/)
    expect(window.api.removeDownloads).toHaveBeenCalledWith([8, 7])
    expect(window.api.cancelDownload).not.toHaveBeenCalled()
  })

  it('asks before opening an executable file', async () => {
    const { user } = await setup([entry({ fileName: '12_setup.exe', dangerous: true })])
    expect(within(row('12_setup.exe')).getByText('File chạy được')).toBeTruthy()
    await user.dblClick(screen.getByText('12_setup.exe'))
    expect(window.api.openDownload).not.toHaveBeenCalled()
    expect(screen.getByText(/“12_setup.exe” là chương trình/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Vẫn mở' }))
    expect(window.api.openDownload).toHaveBeenCalledWith(1, true)
  })

  it('marks missing files and reports open errors', async () => {
    const { user } = await setup([entry({ missing: true }), entry({ id: 5, fileName: 'x.pdf' })])
    expect(within(row('12_hoadon.pdf')).getByText(/File đã bị xóa hoặc chuyển đi/)).toBeTruthy()
    await user.dblClick(screen.getByText('12_hoadon.pdf'))
    expect(window.api.openDownload).not.toHaveBeenCalled()
    vi.mocked(window.api.openDownload).mockRejectedValueOnce(new Error('no app'))
    await user.dblClick(screen.getByText('x.pdf'))
    expect((await screen.findByRole('alert')).textContent).toContain('Không mở được file')
  })

  it('closes with the close button', async () => {
    const { user, onClose } = await setup([])
    await user.click(screen.getByRole('button', { name: 'Đóng danh sách tải' }))
    expect(onClose).toHaveBeenCalled()
  })
})
