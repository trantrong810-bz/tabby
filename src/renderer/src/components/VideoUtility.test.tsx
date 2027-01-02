import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { I18nextProvider } from 'react-i18next'
import { describe, expect, it, vi } from 'vitest'
import type { VideoInfo, VideoJob, VideoState } from '../../../shared/videos'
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
  errorText: '',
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
  let push: (state: VideoState) => void = () => undefined
  window.api = createMockApi({
    getVideoState: vi.fn().mockResolvedValue(state),
    onVideoState: vi.fn((listener: (s: VideoState) => void) => {
      push = listener
      return () => undefined
    }),
    getVideoInfo: vi
      .fn()
      .mockResolvedValue(video ? { ok: true, info: video } : { ok: false, error: 'drm', text: '' }),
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
  return { user, onClose, paste, push: (s: VideoState) => act(() => push(s)) }
}

describe('VideoUtility, first time', () => {
  const missing: VideoState = { kit: { status: 'missing', totalBytes: 163e6 }, jobs: [] }

  it('downloads its tools at once and shows how far it is', async () => {
    const { push } = await setup(missing)
    await waitFor(() => expect(window.api.installVideoKit).toHaveBeenCalledTimes(1))
    push({
      kit: { status: 'installing', receivedBytes: 50, totalBytes: 100, etaSeconds: 25 },
      jobs: [],
    })
    expect(screen.getByText('Đang tải tiện ích…')).toBeTruthy()
    expect(screen.getByRole('progressbar').getAttribute('value')).toBe('50')
    expect(screen.getByText(/^50% · .*còn 25 giây/)).toBeTruthy()
    push(READY)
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
    expect(screen.getByRole('radio', { name: /480p/ }).getAttribute('aria-checked')).toBe('true')
    expect(screen.getByRole('radio', { name: /4K/ })).toHaveProperty('disabled', true)
    await user.click(screen.getByRole('button', { name: 'Tải video' }))
    expect(window.api.startVideo).toHaveBeenCalledWith({
      url: LINK,
      format: 'mp4',
      quality: 480,
      subtitles: [],
      playlist: false,
      cookies: false,
    })
    await waitFor(() =>
      expect(screen.getByLabelText<HTMLInputElement>('Link video').value).toBe(''),
    )
  })

  it('sends the quality and subtitles picked', async () => {
    const { user, paste } = await setup()
    await paste()
    await user.click(await screen.findByRole('radio', { name: /720p/ }))
    await user.click(screen.getByRole('checkbox', { name: 'Tiếng Việt' }))
    await user.click(screen.getByRole('button', { name: 'Tải video' }))
    expect(window.api.startVideo).toHaveBeenCalledWith(
      expect.objectContaining({ quality: 720, subtitles: ['vi'] }),
    )
  })

  it('has no quality or subtitles for sound only', async () => {
    const { user, paste } = await setup()
    await paste()
    await user.click(await screen.findByRole('radio', { name: 'Chỉ âm thanh MP3' }))
    expect(screen.queryByRole('radio', { name: /480p/ })).toBeNull()
    expect(screen.queryByRole('checkbox')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Tải MP3' }))
    expect(window.api.startVideo).toHaveBeenCalledWith(expect.objectContaining({ format: 'mp3' }))
  })

  it('asks before a whole playlist, and says how many videos it has', async () => {
    const { user, paste } = await setup(
      READY,
      info({ playlist: { title: 'Món Tết', count: 30, seconds: 504 * 30, cut: false } }),
    )
    await paste()
    expect(await screen.findByText(/“Món Tết” có 30 video/)).toBeTruthy()
    expect(screen.getByRole<HTMLInputElement>('radio', { name: 'Chỉ tải video này' }).checked).toBe(
      true,
    )
    await user.click(screen.getByRole('radio', { name: /Tải cả 30 video, khoảng 1,2 GB/ }))
    await user.click(screen.getByRole('button', { name: 'Tải 30 video' }))
    expect(window.api.startVideo).toHaveBeenCalledWith(expect.objectContaining({ playlist: true }))
  })

  it('says when a playlist is too long to download all of it', async () => {
    const { paste } = await setup(
      READY,
      info({ playlist: { title: 'Kênh', count: 500, seconds: null, cut: true } }),
    )
    await paste()
    expect(await screen.findByText(/chỉ tải được 500 video đầu/)).toBeTruthy()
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
  const row = (title: string): HTMLElement => screen.getByText(title).closest('li')!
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
    expect(row('Canh măng').textContent).toContain('26 MB / 42 MB · 3,2 MB/giây · còn 5 giây')
    expect(screen.getByRole('progressbar', { name: 'Canh măng' })).toBeTruthy()
    await user.click(within(row('Canh măng')).getByRole('button', { name: 'Hủy tải' }))
    expect(window.api.cancelVideo).toHaveBeenCalledWith(7)
  })

  it('opens a finished file, and clears finished ones', async () => {
    const { user } = await setup(withJobs(job()))
    await screen.findByText('Canh măng')
    await user.click(screen.getByRole('button', { name: 'Mở file' }))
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
    await setup(withJobs(job({ missing: true })))
    await screen.findByText('Canh măng')
    expect(screen.queryByRole('button', { name: 'Mở file' })).toBeNull()
    expect(row('Canh măng').textContent).toContain('File đã bị xóa')
  })

  it('tells what to do when nothing was downloaded yet', async () => {
    await setup()
    expect(await screen.findByText('Chưa tải video nào')).toBeTruthy()
  })
})
