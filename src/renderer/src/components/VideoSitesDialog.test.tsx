import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { VideoSite } from '../../../shared/videos'
import { useVideoDraft } from '../hooks/useVideoDraft'
import { initI18n } from '../i18n'
import { createMockApi } from '../test-api'
import { VideoForm } from './VideoForm'

const site = (name: string, patch: Partial<VideoSite> = {}): VideoSite => ({
  name,
  tested: false,
  broken: false,
  ...patch,
})
const SITES = [
  site('YouTube', { tested: true }),
  site('TikTok', { tested: true, broken: true }),
  site('FPT Play'),
  site('Truyền Hình Đà Nẵng'),
  site('Trang ví dụ', { broken: true }),
]

function Host() {
  return <VideoForm draft={useVideoDraft()} />
}

async function open(getVideoSites = vi.fn().mockResolvedValue(SITES)) {
  const i18n = await initI18n()
  window.api = createMockApi({ getVideoSites })
  render(
    <I18nextProvider i18n={i18n}>
      <Host />
    </I18nextProvider>,
  )
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Trang hỗ trợ' }))
  return { user }
}

const search = () => screen.getByRole('searchbox', { name: 'Tìm trang' })
const row = (name: string) => screen.getByText(name).closest('li')!.textContent

describe('VideoSitesDialog', () => {
  it('lists the tested sites first and marks the broken ones', async () => {
    await open()
    expect(screen.getByRole('dialog', { name: 'Trang hỗ trợ tải video' })).toBeTruthy()
    await screen.findByText('YouTube')
    expect(screen.getByRole('heading', { name: 'Tabby đã tải thử thật' })).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Trang khác theo yt-dlp' })).toBeTruthy()
    expect(row('YouTube')).toContain('Đã thử')
    expect(row('TikTok')).toContain('Đang hỏng')
    expect(row('Trang ví dụ')).toContain('Đang hỏng')
    expect(row('FPT Play')).toBe('FPT Play')
    expect(screen.getByText(/không bảo đảm tải được/)).toBeTruthy()
  })

  it('searches without minding case, accents, spaces or punctuation', async () => {
    const { user } = await open()
    await screen.findByText('YouTube')
    await user.type(search(), 'fptplay')
    expect(screen.getByText('FPT Play')).toBeTruthy()
    expect(screen.queryByText('YouTube')).toBeNull()
    expect(screen.queryByRole('heading', { name: 'Tabby đã tải thử thật' })).toBeNull()
    await user.clear(search())
    await user.type(search(), 'da-NANG')
    expect(screen.getByText('Truyền Hình Đà Nẵng')).toBeTruthy()
    await user.clear(search())
    await user.type(search(), 'zzz')
    expect(screen.getByText('Không có trang nào khớp.')).toBeTruthy()
    expect(screen.getByText(/không bảo đảm tải được/)).toBeTruthy()
  })

  it('can try again when the list does not load, and closes', async () => {
    const get = vi.fn().mockRejectedValueOnce(new Error('no')).mockResolvedValue(SITES)
    const { user } = await open(get)
    expect((await screen.findByRole('alert')).textContent).toContain('Chưa lấy được danh sách')
    await user.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(await screen.findByText('YouTube')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Đóng' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
})
