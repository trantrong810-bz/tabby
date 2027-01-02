import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import { siteId } from '../../../shared/video-sites'
import type { VideoSite } from '../../../shared/videos'
import { useVideoDraft } from '../hooks/useVideoDraft'
import { initI18n } from '../i18n'
import { createMockApi } from '../test-api'
import { VideoForm } from './VideoForm'

const site = (name: string, patch: Partial<VideoSite> = {}): VideoSite => ({
  id: siteId(name),
  name,
  popular: false,
  broken: false,
  ...patch,
})
const SITES = [
  site('YouTube', { popular: true }),
  site('TikTok', { popular: true, broken: true }),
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
const all = () => within(screen.getByRole('list', { name: 'Tất cả 5 trang' }))
const row = (name: string) => all().getByText(name).closest('li')!

describe('VideoSitesDialog', () => {
  it('shows the famous sites without a heading, then how many sites there are', async () => {
    await open()
    expect(screen.getByRole('dialog', { name: 'Trang hỗ trợ tải video' })).toBeTruthy()
    const famous = within(await screen.findByRole('list', { name: 'Các trang nhiều người dùng' }))
    expect(famous.getAllByRole('listitem').map((li) => li.textContent)).toEqual([
      'YouTube',
      'TikTok',
    ])
    expect(screen.getAllByRole('heading').map((h) => h.textContent)).toEqual([
      'Trang hỗ trợ tải video',
      'Tất cả 5 trang',
    ])
    expect(search().getAttribute('placeholder')).toBe('Tìm trong 5 trang, ví dụ: vimeo')
  })

  it('lists every site with an icon and marks the broken ones', async () => {
    await open()
    await screen.findByRole('list', { name: 'Tất cả 5 trang' })
    expect(all().getAllByRole('listitem')).toHaveLength(5)
    for (const li of all().getAllByRole('listitem'))
      expect(li.querySelector('.site-icon')).toBeTruthy()
    expect(row('TikTok').textContent).toContain('Tạm chưa tải được')
    expect(row('Trang ví dụ').textContent).toContain('Tạm chưa tải được')
    expect(screen.getByText(/không bảo đảm tải được/)).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/yt-?dlp/i)
  })

  it('searches without minding case, accents, spaces or punctuation', async () => {
    const { user } = await open()
    await screen.findByRole('list', { name: 'Tất cả 5 trang' })
    await user.type(search(), 'fptplay')
    expect(screen.getByText('FPT Play')).toBeTruthy()
    expect(screen.queryByText('YouTube')).toBeNull()
    expect(screen.queryByRole('list', { name: 'Các trang nhiều người dùng' })).toBeNull()
    expect(screen.getByRole('heading', { name: '1 trang khớp' })).toBeTruthy()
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
    expect(await screen.findByRole('list', { name: 'Tất cả 5 trang' })).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Đóng' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
  })
})
