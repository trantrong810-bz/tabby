import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type {
  VideoInfo,
  VideoJob,
  VideoKitState,
  VideoState,
  VideoUpdate,
} from '../../../shared/videos'
import { useVideoDraft } from '../hooks/useVideoDraft'
import { initI18n } from '../i18n'
import { createMockApi } from '../test-api'
import { VideoUtility } from './VideoUtility'

const LINK = 'https://www.youtube.com/watch?v=abc'
const info = (patch: Partial<VideoInfo> = {}): VideoInfo => ({
  url: LINK,
  title: 'Cách gói bánh chưng',
  site: 'YouTube',
  uploader: 'Bếp Nhà Mình',
  seconds: 504,
  thumbnail: null,
  playlistOnly: false,
  options: [
    { quality: 480, bytes: 42 * 1024 * 1024 },
    { quality: 720, bytes: 96 * 1024 * 1024 },
  ],
  audioBytes: 8 * 1024 * 1024,
  playlist: null,
  ...patch,
})
const job = (patch: Partial<VideoJob> = {}): VideoJob => ({
  id: 7,
  title: 'Canh măng',
  site: 'Facebook',
  format: 'mp4',
  quality: 480,
  state: 'done',
  finishing: false,
  receivedBytes: 61 * 1024 * 1024,
  totalBytes: 61 * 1024 * 1024,
  speed: null,
  etaSeconds: null,
  error: null,
  path: 'P',
  missing: false,
  createdAt: '',
  cookieSite: '',
  ...patch,
})
const READY: VideoState = { kit: { status: 'ready' }, jobs: [] }

function Host({ onClose }: { onClose: () => void }) {
  return <VideoUtility draft={useVideoDraft()} onClose={onClose} />
}

async function setup(state: VideoState = READY, video: VideoInfo | null = info()) {
  const i18n = await initI18n()
  let push: (update: VideoUpdate) => void = () => undefined
  window.api = createMockApi({
    getVideoState: vi.fn().mockResolvedValue(state),
    onVideoState: vi.fn((listener: (update: VideoUpdate) => void) => {
      push = listener
      return () => undefined
    }),
    getVideoInfo: vi
      .fn()
      .mockResolvedValue(video ? { ok: true, info: video } : { ok: false, error: 'drm' }),
  })
  const onClose = vi.fn()
  render(
    <I18nextProvider i18n={i18n}>
      <Host onClose={onClose} />
    </I18nextProvider>,
  )
  const user = userEvent.setup()
  const paste = async (link = LINK): Promise<void> => {
    await user.click(await screen.findByLabelText('Link video'))
    await user.paste(link)
  }
  return {
    user,
    onClose,
    paste,
    push: (kit: VideoKitState) => act(() => push({ kit, jobs: { rows: [], gone: [] } })),
  }
}

describe('VideoUtility, first time', () => {
  const missing: VideoState = { kit: { status: 'missing', totalBytes: 163e6 }, jobs: [] }

  it('downloads its tools at once and shows how far it is', async () => {
    const { push } = await setup(missing)
    await waitFor(() => expect(window.api.installVideoKit).toHaveBeenCalledTimes(1))
    push({ status: 'installing', receivedBytes: 50, totalBytes: 100, etaSeconds: 25 })
    expect(screen.getByText('Đang tải tiện ích…')).toBeTruthy()
    expect(screen.getByRole('progressbar').getAttribute('value')).toBe('50')
    expect(screen.getByText(/^50% · .*còn 25 giây/)).toBeTruthy()
    push({ status: 'ready' })
    expect(screen.getByLabelText('Link video')).toBeTruthy()
  })

  it('cancel stops the download and closes the tab', async () => {
    const { user, onClose } = await setup(missing)
    await user.click(await screen.findByRole('button', { name: 'Hủy' }))
    expect(window.api.cancelVideoKit).toHaveBeenCalled()
    expect(onClose).toHaveBeenCalled()
    expect(window.api.installVideoKit).toHaveBeenCalledTimes(1)
  })

  it('says why it failed and can try again', async () => {
    const { user } = await setup({
      kit: { status: 'failed', totalBytes: 1, error: 'network' },
      jobs: [],
    })
    expect(await screen.findByText(/Lỗi mạng/)).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(window.api.installVideoKit).toHaveBeenCalled()
  })
})

describe('VideoUtility, a new link', () => {
  it('shows the video and starts a 480p MP4 by default, then is ready for the next link', async () => {
    const { user, paste } = await setup()
    await paste()
    expect(await screen.findByText('Cách gói bánh chưng')).toBeTruthy()
    expect(screen.getByText('8:24')).toBeTruthy()
    const quality = screen.getByLabelText<HTMLSelectElement>('Chất lượng')
    expect(quality.selectedOptions[0]!.textContent).toBe('480p, 42 MB')
    expect(screen.getByRole('option', { name: '4K, không có' })).toHaveProperty('disabled', true)
    await user.click(screen.getByRole('button', { name: 'Tải video' }))
    expect(window.api.startVideo).toHaveBeenCalledWith({
      url: LINK,
      format: 'mp4',
      quality: 480,
      subtitles: [],
      videos: null,
      cookies: false,
    })
    await waitFor(() =>
      expect(screen.getByLabelText<HTMLInputElement>('Link video').value).toBe(''),
    )
  })

  it('sends the quality and subtitles picked', async () => {
    const { user, paste } = await setup()
    await paste()
    await user.selectOptions(await screen.findByLabelText('Chất lượng'), '720p, 96 MB')
    await user.click(screen.getByRole('checkbox', { name: 'Tiếng Việt' }))
    await user.click(screen.getByRole('button', { name: 'Tải video' }))
    expect(window.api.startVideo).toHaveBeenCalledWith(
      expect.objectContaining({ quality: 720, subtitles: ['vi'] }),
    )
  })

  it('has no quality or subtitles for sound only', async () => {
    const { user, paste } = await setup()
    await paste()
    await user.selectOptions(await screen.findByLabelText('Định dạng'), 'Chỉ âm thanh MP3')
    expect(screen.queryByLabelText('Chất lượng')).toBeNull()
    expect(screen.queryByRole('checkbox')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Tải MP3' }))
    expect(window.api.startVideo).toHaveBeenCalledWith(expect.objectContaining({ format: 'mp3' }))
  })

  const videos = ['a', 'b', 'c'].map((id) => ({ id, title: `Tập ${id}`, seconds: 504 }))
  const list = (current: string | null, patch: Partial<VideoInfo> = {}): VideoInfo =>
    info({ playlist: { title: 'Món Tết', videos, current, cut: false }, ...patch })
  const tick = (name: string) => screen.getByRole<HTMLInputElement>('checkbox', { name })

  it('a link inside a playlist picks only its own video, others can be added', async () => {
    const { user, paste } = await setup(READY, list('b'))
    await paste()
    await screen.findByRole('group', { name: 'Playlist “Món Tết”, 3 video' })
    expect(tick('Tập b').checked).toBe(true)
    expect(tick('Tập a').checked).toBe(false)
    expect(screen.getByRole('button', { name: 'Tải video' })).toBeTruthy()
    await user.click(tick('Tập c'))
    await user.click(screen.getByRole('button', { name: 'Tải 2 video' }))
    expect(window.api.startVideo).toHaveBeenCalledWith(
      expect.objectContaining({ videos: ['b', 'c'] }),
    )
  })

  it('a playlist link starts with every video picked, and needs at least one', async () => {
    const { user, paste } = await setup(READY, list(null, { playlistOnly: true }))
    await paste()
    expect(await screen.findByRole('button', { name: 'Tải 3 video' })).toBeTruthy()
    await user.click(tick('Chọn tất cả'))
    expect(screen.getByText('Chọn ít nhất một video.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Tải 0 video' })).toHaveProperty('disabled', true)
    await user.click(tick('Tập a'))
    await user.click(screen.getByRole('button', { name: 'Tải 1 video' }))
    expect(window.api.startVideo).toHaveBeenCalledWith(expect.objectContaining({ videos: ['a'] }))
  })

  it('still downloads the video of the link when the playlist does not show it', async () => {
    const { user, paste } = await setup(READY, list(null))
    await paste()
    await user.click(await screen.findByRole('button', { name: 'Tải video này' }))
    expect(window.api.startVideo).toHaveBeenCalledWith(expect.objectContaining({ videos: null }))
  })

  it('explains under the link why a video cannot be downloaded', async () => {
    const { paste } = await setup(READY, null)
    await paste()
    expect((await screen.findByRole('alert')).textContent).toContain('DRM')
    expect(screen.getByLabelText('Link video').getAttribute('aria-invalid')).toBe('true')
    expect(screen.queryByRole('button', { name: 'Tải video' })).toBeNull()
  })

  it('does not show the old error while looking at the same link again', async () => {
    const { user, paste } = await setup(READY, null)
    await paste()
    await screen.findByRole('alert')
    await user.click(screen.getByRole('button', { name: 'Xóa' }))
    vi.mocked(window.api.getVideoInfo).mockResolvedValue({ ok: true, info: info() })
    await paste()
    expect(screen.queryByRole('alert')).toBeNull()
    expect(await screen.findByText('Cách gói bánh chưng')).toBeTruthy()
  })

  it('the paste button fills in the copied link', async () => {
    const { user } = await setup()
    vi.mocked(window.api.pasteVideoLink).mockResolvedValue(LINK)
    await user.click(await screen.findByRole('button', { name: 'Dán' }))
    expect(screen.getByLabelText<HTMLInputElement>('Link video').value).toBe(LINK)
  })

  it('ignores the answer for a link that was cleared', async () => {
    const { user, paste } = await setup()
    let answer: (result: unknown) => void = () => undefined
    vi.mocked(window.api.getVideoInfo).mockReturnValue(
      new Promise((resolve) => (answer = resolve as never)),
    )
    await paste()
    await waitFor(() => expect(window.api.getVideoInfo).toHaveBeenCalled())
    await user.click(screen.getByRole('button', { name: 'Xóa' }))
    await act(async () => {
      answer({ ok: true, info: info() })
      await Promise.resolve()
    })
    expect(screen.queryByText('Cách gói bánh chưng')).toBeNull()
  })
})

describe('VideoUtility, the list', () => {
  const row = (title: string): HTMLElement => screen.getByText(title).closest('tr')!
  const withJobs = (...jobs: VideoJob[]): VideoState => ({ ...READY, jobs })

  it('shows progress, and cancels', async () => {
    const { user } = await setup(
      withJobs(
        job({
          state: 'running',
          receivedBytes: 26 * 1024 * 1024,
          totalBytes: 42 * 1024 * 1024,
          speed: 3.2 * 1024 * 1024,
          etaSeconds: 5,
        }),
      ),
    )
    await screen.findByText('Canh măng')
    expect(row('Canh măng').textContent).toContain('còn 5 giây · 26 MB / 42 MB · 3,2 MB/giây')
    expect(screen.getByRole('progressbar', { name: 'Canh măng' })).toBeTruthy()
    await user.click(within(row('Canh măng')).getByRole('button', { name: 'Hủy tải' }))
    expect(window.api.cancelVideo).toHaveBeenCalledWith(7)
  })

  it('opens a finished file, and clears finished ones', async () => {
    const { user } = await setup(withJobs(job()))
    await screen.findByText('Canh măng')
    await user.dblClick(screen.getByText('Canh măng'))
    expect(window.api.openVideo).toHaveBeenCalledWith(7)
    await user.click(screen.getByRole('button', { name: 'Bỏ các mục đã xong' }))
    expect(window.api.clearVideos).toHaveBeenCalled()
  })

  it('says why a video failed, and tries again', async () => {
    const { user } = await setup(withJobs(job({ state: 'failed', error: 'login', path: '' })))
    await screen.findByText('Canh măng')
    expect(row('Canh măng').textContent).toContain('Video này cần đăng nhập mới xem được.')
    await user.click(screen.getByRole('button', { name: 'Thử lại' }))
    expect(window.api.retryVideo).toHaveBeenCalledWith(7)
  })

  it('a missing file cannot be opened', async () => {
    const { user } = await setup(withJobs(job({ missing: true })))
    await user.dblClick(await screen.findByText('Canh măng'))
    expect(window.api.openVideo).not.toHaveBeenCalled()
    expect(row('Canh măng').textContent).toContain('File đã bị xóa')
  })

  it('tells what to do when nothing was downloaded yet', async () => {
    await setup()
    expect(await screen.findByText('Chưa tải video nào')).toBeTruthy()
  })
})
